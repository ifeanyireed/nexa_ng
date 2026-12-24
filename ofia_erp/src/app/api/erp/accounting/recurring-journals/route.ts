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

    const rows = isConsolidated
      ? await sql`
          SELECT * FROM accounting_recurring_journals
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY created_at DESC;
        `
      : await sql`
          SELECT * FROM accounting_recurring_journals
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND company_id = ${companyId}
          ORDER BY created_at DESC;
        `;
    return NextResponse.json({
      success: true,
      templates: rows.map((r: any) => ({
        id: r.id,
        companyId: r.company_id,
        profileName: r.profile_name,
        frequency: r.frequency,
        startDate: r.start_date,
        endDate: r.end_date,
        nextRunDate: r.next_run_date,
        debitAccount: r.debit_account,
        creditAccount: r.credit_account,
        amount: Number(r.amount || 0),
        status: r.status,
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load recurring journals" },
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

    const id = `recj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const actorName = String(body.actorName || "Accountant");
    await sql`
      INSERT INTO accounting_recurring_journals (
        id, tenant_slug, company_id, profile_name, frequency, start_date, end_date, next_run_date,
        debit_account, credit_account, amount, status
      ) VALUES (
        ${id}, ${tenantSlug}, ${companyId}, ${String(body.profileName || "").trim()},
        ${String(body.frequency || "Monthly")}, ${String(body.startDate || "")},
        ${String(body.endDate || "")}, ${String(body.nextRunDate || body.startDate || "")},
        ${String(body.debitAccount || "")}, ${String(body.creditAccount || "")},
        ${Number(body.amount || 0)}, 'Active'
      );
    `;
    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId,
      actorName,
      action: `Created Recurring Journal Template (${body.profileName})`,
      section: "Recurring Journals",
      entityId: id,
    });
    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create recurring journal" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const ctx = await resolveAccountingTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const url = new URL(request.url);
    const id = (url.searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });
    }
    await sql`DELETE FROM accounting_recurring_journals WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete template" },
      { status: 500 }
    );
  }
}
