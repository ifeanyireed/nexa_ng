import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { canPerformAecRole, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";
import { ensureAccountingTables } from "@/lib/accounting-db";
import { getRedisClient } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_fees");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { id } = await context.params;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "accountant", "accounts_receivable"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions to push invoice" }, { status: 403 });
  }

  const redis = getRedisClient();
  const lockKey = `ofia:aec:${tenantSlug}:invoice-lock:${id}`;
  if (redis) {
    try {
      const acquired = await redis.set(lockKey, "1", { nx: true, ex: 30 });
      if (!acquired) {
        return NextResponse.json({ success: false, error: "Invoice sync already in progress" }, { status: 409 });
      }
    } catch {}
  }

  try {
    const rows = await sql`
      SELECT m.*, p.code AS project_code, p.title AS project_title, p.client_name, p.accounting_company_id
      FROM aec_fee_milestones m
      LEFT JOIN aec_projects p ON p.id = m.project_id AND LOWER(p.tenant_slug) = LOWER(m.tenant_slug)
      WHERE LOWER(m.tenant_slug) = ${tenantSlug} AND m.id = ${id}
      LIMIT 1;
    `;

    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Fee milestone not found" }, { status: 404 });
    }

    const milestone = rows[0];
    if (milestone.accounting_invoice_id) {
      return NextResponse.json(
        {
          success: false,
          error: "Fee milestone has already been synced to Accounting AR.",
          accountingInvoiceId: milestone.accounting_invoice_id,
        },
        { status: 409 }
      );
    }

    await ensureAccountingTables(sql, tenantSlug);

    const invoiceId = `inv_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
    const invoiceNumber = `AEC-${Date.now().toString().slice(-6)}`;
    const dueDate = String(
      body.dueDate || new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10)
    );
    const grossBilled = Number(milestone.amount || 0) + Number(milestone.vat_amount || 0);
    const companyId = String(milestone.accounting_company_id || "default");

    await sql`
      INSERT INTO accounting_invoices (
        id, tenant_slug, tenant_id, company_id, invoice_number, customer_name, customer_email,
        amount, due_date, status, description, metadata
      ) VALUES (
        ${invoiceId}, ${tenantSlug}, ${tenantSlug}, ${companyId}, ${invoiceNumber},
        ${String(milestone.client_name || "Project Client")}, ${String(body.customerEmail || "")},
        ${grossBilled}, ${dueDate}, 'Unpaid',
        ${`${milestone.project_code || "AEC"} — ${milestone.label}`},
        ${JSON.stringify({
          source: "aec_fee_milestone",
          milestoneId: milestone.id,
          projectId: milestone.project_id,
          projectCode: milestone.project_code,
          baseFee: Number(milestone.amount || 0),
          vatRate: Number(milestone.vat_rate || 7.5),
          vatAmount: Number(milestone.vat_amount || 0),
          whtRate: Number(milestone.wht_rate || 5),
          whtAmount: Number(milestone.wht_amount || 0),
          retentionAmount: Number(milestone.retention_amount || 0),
          netReceivable: Number(milestone.net_receivable || 0),
        })}::jsonb
      );
    `;

    const [updated] = await sql`
      UPDATE aec_fee_milestones
      SET status = 'invoiced',
          accounting_invoice_id = ${invoiceId},
          invoiced_at = NOW(),
          updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
      RETURNING *;
    `;

    return NextResponse.json({
      success: true,
      milestone: updated,
      invoice: { id: invoiceId, invoiceNumber, amount: grossBilled, dueDate },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to sync invoice" }, { status: 500 });
  } finally {
    if (redis) {
      await redis.del(lockKey).catch(() => null);
    }
  }
}
