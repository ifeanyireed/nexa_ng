import { NextResponse } from "next/server";
import {
  recordAccountingAudit,
  resolveAccountingCompany,
  resolveAccountingTenant,
} from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAccountingTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const compCtx = await resolveAccountingCompany(request, sql, tenantSlug);
    if (!compCtx.ok) return compCtx.response;
    const { companyId, isConsolidated } = compCtx;

    const [invoices, expenses] = isConsolidated
      ? await Promise.all([
          sql`SELECT * FROM accounting_invoices WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
          sql`SELECT * FROM accounting_expenses WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
        ])
      : await Promise.all([
          sql`SELECT * FROM accounting_invoices WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${companyId} ORDER BY created_at DESC;`,
          sql`SELECT * FROM accounting_expenses WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${companyId} ORDER BY created_at DESC;`,
        ]);

    return NextResponse.json({
      success: true,
      invoices: invoices.map((i: any) => ({
        id: i.id,
        companyId: i.company_id,
        invoiceNumber: i.invoice_number,
        customerName: i.customer_name,
        customerEmail: i.customer_email,
        amount: Number(i.amount),
        dueDate: i.due_date,
        status: i.status,
        description: i.description,
        metadata: i.metadata || {},
        createdAt: i.created_at,
      })),
      expenses: expenses.map((e: any) => ({
        id: e.id,
        companyId: e.company_id,
        title: e.title,
        category: e.category,
        amount: Number(e.amount),
        status: e.status,
        requestedBy: e.requested_by,
        approvedBy: e.approved_by || undefined,
        description: e.description,
        supportingDocs: e.supporting_docs || [],
        paymentReceipt: e.payment_receipt || undefined,
        createdAt: e.created_at,
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load accounting documents" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAccountingTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const compCtx = await resolveAccountingCompany(request, sql, tenantSlug, body, {
      requireSpecificCompany: true,
    });
    if (!compCtx.ok) return compCtx.response;
    const { companyId } = compCtx;

    const kind = String(body.kind || "");
    const actorName = String(body.actorName || body.requestedBy || "Accountant");

    if (kind === "invoice") {
      const id = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const invoiceNumber =
        String(body.invoiceNumber || "").trim() ||
        `INV-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`;
      const metadata =
        body.metadata && typeof body.metadata === "object" ? body.metadata : {};
      await sql`
        ALTER TABLE accounting_invoices
        ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;
      `;
      await sql`
        INSERT INTO accounting_invoices (
          id, tenant_slug, company_id, invoice_number, customer_name, customer_email, amount, due_date, status, description, metadata
        ) VALUES (
          ${id}, ${tenantSlug}, ${companyId}, ${invoiceNumber}, ${String(body.customerName || "").trim()},
          ${String(body.customerEmail || "")}, ${Number(body.amount || 0)},
          ${String(body.dueDate || new Date().toISOString().slice(0, 10))},
          ${String(body.status || "Unpaid")}, ${String(body.description || "")},
          ${JSON.stringify(metadata)}::jsonb
        );
      `;
      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId,
        actorName,
        action: `Created Invoice ${invoiceNumber}`,
        section: "Billing",
        entityId: id,
        details: `${body.customerName} · ${Number(body.amount || 0)}`,
      });
      return NextResponse.json({ success: true, id, invoiceNumber });
    }

    if (kind === "expense") {
      const id = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO accounting_expenses (
          id, tenant_slug, company_id, title, category, amount, status, requested_by, description, supporting_docs
        ) VALUES (
          ${id}, ${tenantSlug}, ${companyId}, ${String(body.title || "").trim()},
          ${String(body.category || "General")}, ${Number(body.amount || 0)},
          'Pending', ${String(body.requestedBy || actorName)},
          ${String(body.description || "")},
          ${JSON.stringify(body.supportingDocs || [])}::jsonb
        );
      `;
      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId,
        actorName,
        action: `Submitted Expense Request (${body.title})`,
        section: "Expense",
        entityId: id,
        details: `${body.category} · ${Number(body.amount || 0)}`,
      });
      return NextResponse.json({ success: true, id });
    }

    return NextResponse.json({ success: false, error: "Unsupported document kind" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save document" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAccountingTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const kind = String(body.kind || "");
    const id = String(body.id || "");
    const status = String(body.status || "");
    const actorName = String(body.actorName || "Chief Accountant");

    if (kind === "invoice") {
      await sql`
        UPDATE accounting_invoices
        SET status = ${status}, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
      await recordAccountingAudit(sql, {
        tenantSlug,
        actorName,
        action: `Updated Invoice (${id}) to ${status}`,
        section: "Billing",
        entityId: id,
      });
      return NextResponse.json({ success: true });
    }

    if (kind === "expense") {
      await sql`
        UPDATE accounting_expenses
        SET status = ${status},
            approved_by = CASE WHEN ${status} = 'Approved' THEN ${actorName} ELSE approved_by END,
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
      await recordAccountingAudit(sql, {
        tenantSlug,
        actorName,
        action: `Updated Expense (${id}) to ${status}`,
        section: "Expense",
        entityId: id,
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, error: "Unsupported document kind" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update document" },
      { status: 500 }
    );
  }
}
