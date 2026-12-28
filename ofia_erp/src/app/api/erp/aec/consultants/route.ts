import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { canPerformAecRole, newAecId, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";
import { ensureAccountingTables } from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_consultants");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();

  const [subconsultants, bills] = await Promise.all([
    sql`
      SELECT s.*, p.code AS project_code, p.title AS project_title
      FROM aec_subconsultants s
      LEFT JOIN aec_projects p ON p.id = s.project_id AND LOWER(p.tenant_slug) = LOWER(s.tenant_slug)
      WHERE LOWER(s.tenant_slug) = ${tenantSlug}
        AND (${projectId === ""} OR s.project_id = ${projectId})
      ORDER BY s.created_at DESC;
    `,
    sql`
      SELECT b.*, s.firm_name, s.discipline, s.back_to_back, p.code AS project_code
      FROM aec_subconsultant_bills b
      LEFT JOIN aec_subconsultants s ON s.id = b.subconsultant_id AND LOWER(s.tenant_slug) = LOWER(b.tenant_slug)
      LEFT JOIN aec_projects p ON p.id = b.project_id AND LOWER(p.tenant_slug) = LOWER(b.tenant_slug)
      WHERE LOWER(b.tenant_slug) = ${tenantSlug}
        AND (${projectId === ""} OR b.project_id = ${projectId})
      ORDER BY b.created_at DESC;
    `,
  ]);

  return NextResponse.json({ success: true, subconsultants: subconsultants || [], bills: bills || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_consultants");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions" }, { status: 403 });
  }

  if (body.kind === "bill") {
    const projectId = String(body.projectId || "").trim();
    const subconsultantId = String(body.subconsultantId || "").trim();
    const milestoneLabel = String(body.milestoneLabel || "").trim();
    if (!projectId || !subconsultantId || !milestoneLabel) {
      return NextResponse.json(
        { success: false, error: "projectId, subconsultantId, and milestoneLabel are required" },
        { status: 400 }
      );
    }

    const [created] = await sql`
      INSERT INTO aec_subconsultant_bills (
        id, tenant_slug, tenant_id, project_id, subconsultant_id, stage_id, milestone_label,
        amount, invoice_ref, file_url, deliverable_verified, status
      ) VALUES (
        ${newAecId("aec_sb")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${subconsultantId},
        ${String(body.stageId || "")}, ${milestoneLabel}, ${Number(body.amount || 0)},
        ${String(body.invoiceRef || "")}, ${String(body.fileUrl || "")},
        ${Boolean(body.deliverableVerified)}, 'pending'
      )
      RETURNING *;
    `;
    return NextResponse.json({ success: true, bill: created }, { status: 201 });
  }

  const projectId = String(body.projectId || "").trim();
  const firmName = String(body.firmName || "").trim();
  if (!projectId || !firmName) {
    return NextResponse.json({ success: false, error: "projectId and firmName are required" }, { status: 400 });
  }

  const [created] = await sql`
    INSERT INTO aec_subconsultants (
      id, tenant_slug, tenant_id, project_id, vendor_id, firm_name, discipline,
      contact_name, contact_email, fee_basis, agreed_fee, back_to_back, status
    ) VALUES (
      ${newAecId("aec_sc")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${String(body.vendorId || "")},
      ${firmName}, ${String(body.discipline || "structural")},
      ${String(body.contactName || "")}, ${String(body.contactEmail || "")},
      ${String(body.feeBasis || "lump_sum")}, ${Number(body.agreedFee || 0)},
      ${body.backToBack !== false}, 'active'
    )
    RETURNING *;
  `;
  return NextResponse.json({ success: true, subconsultant: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_consultants");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const billId = String(body.billId || body.id || "").trim();
  const action = String(body.action || "").trim();
  if (!billId) return NextResponse.json({ success: false, error: "billId is required" }, { status: 400 });

  if (action === "verify_deliverable") {
    const [updated] = await sql`
      UPDATE aec_subconsultant_bills
      SET deliverable_verified = true, status = 'verified', updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${billId}
      RETURNING *;
    `;
    if (!updated) return NextResponse.json({ success: false, error: "Bill not found" }, { status: 404 });
    return NextResponse.json({ success: true, bill: updated });
  }

  if (action === "sync_ap") {
    if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "accountant", "accounts_payable"])) {
      return NextResponse.json({ success: false, error: "Insufficient permissions for AP sync" }, { status: 403 });
    }
    const rows = await sql`
      SELECT b.*, s.firm_name, s.back_to_back, p.code AS project_code, p.accounting_company_id
      FROM aec_subconsultant_bills b
      LEFT JOIN aec_subconsultants s ON s.id = b.subconsultant_id AND LOWER(s.tenant_slug) = LOWER(b.tenant_slug)
      LEFT JOIN aec_projects p ON p.id = b.project_id AND LOWER(p.tenant_slug) = LOWER(b.tenant_slug)
      WHERE LOWER(b.tenant_slug) = ${tenantSlug} AND b.id = ${billId}
      LIMIT 1;
    `;
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Sub-consultant bill not found" }, { status: 404 });
    }
    const bill = rows[0];
    if (bill.accounting_bill_id) {
      return NextResponse.json({ success: false, error: "Bill already synced to Accounting AP" }, { status: 409 });
    }
    if (bill.back_to_back && !bill.deliverable_verified) {
      return NextResponse.json(
        {
          success: false,
          error: "Deliverable must be verified before pushing back-to-back sub-consultant bill to AP.",
          code: "DELIVERABLE_VERIFICATION_REQUIRED",
        },
        { status: 409 }
      );
    }

    await ensureAccountingTables(sql, tenantSlug);
    const accExpId = `exp_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
    await sql`
      INSERT INTO accounting_expenses (
        id, tenant_slug, tenant_id, company_id, title, category, amount, status, requested_by, approved_by, description
      ) VALUES (
        ${accExpId}, ${tenantSlug}, ${tenantSlug}, ${String(bill.accounting_company_id || "default")},
        ${`${bill.project_code || "AEC"} — ${bill.firm_name || "Sub-Consultant"}: ${bill.milestone_label}`},
        'Sub-Consultant Fee', ${Number(bill.amount || 0)}, 'Approved',
        ${String(bill.firm_name || "Sub-Consultant")}, ${actor.name},
        ${`Invoice Ref: ${bill.invoice_ref || "N/A"}`}
      );
    `;

    const [updated] = await sql`
      UPDATE aec_subconsultant_bills
      SET status = 'synced_ap', accounting_bill_id = ${accExpId}, updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${billId}
      RETURNING *;
    `;
    return NextResponse.json({ success: true, bill: updated, accountingExpenseId: accExpId });
  }

  return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 });
}
