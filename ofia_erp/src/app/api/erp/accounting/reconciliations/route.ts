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
          SELECT *
          FROM accounting_reconciliations
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY created_at DESC;
        `
      : await sql`
          SELECT *
          FROM accounting_reconciliations
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND company_id = ${companyId}
          ORDER BY created_at DESC;
        `;
    return NextResponse.json({
      success: true,
      reconciliations: rows.map((r: any) => ({
        id: r.id,
        companyId: r.company_id,
        bankAccountId: r.bank_account_id || "",
        title: r.title,
        type: r.type,
        periodStart: r.period_start,
        periodEnd: r.period_end,
        expectedAmount: Number(r.expected_amount || 0),
        actualAmount: Number(r.actual_amount || 0),
        discrepancy: Number(r.discrepancy || 0),
        status: r.status,
        preparedBy: r.prepared_by,
        notes: r.notes || "",
        createdAt: r.created_at,
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load reconciliations" },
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

    const title = String(body.title || "").trim();
    const expectedAmount = Number(body.expectedAmount || 0);
    const actualAmount = Number(body.actualAmount || 0);
    const discrepancy = Number((actualAmount - expectedAmount).toFixed(2));
    const status = discrepancy === 0 ? "Resolved" : "Flagged";
    const preparedBy = String(body.preparedBy || "Accountant");

    if (!title) {
      return NextResponse.json(
        { success: false, error: "title is required" },
        { status: 400 }
      );
    }

    const id = `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await sql`
      INSERT INTO accounting_reconciliations (
        id, tenant_slug, company_id, bank_account_id, title, type, period_start, period_end,
        expected_amount, actual_amount, discrepancy, status, prepared_by, notes
      ) VALUES (
        ${id}, ${tenantSlug}, ${companyId}, ${String(body.bankAccountId || "")},
        ${title}, ${String(body.type || "Bank Statement")},
        ${String(body.periodStart || "")}, ${String(body.periodEnd || "")},
        ${expectedAmount}, ${actualAmount}, ${discrepancy}, ${status},
        ${preparedBy}, ${String(body.notes || "")}
      );
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId,
      actorName: preparedBy,
      action: `Created Reconciliation (${title})`,
      section: "Reconciliation",
      entityId: id,
      details: `Expected: ${expectedAmount}, Actual: ${actualAmount}, Discrepancy: ${discrepancy}`,
    });

    return NextResponse.json({ success: true, id, status });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create reconciliation" },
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
    const id = String(body.id || "").trim();
    const actorName = String(body.actorName || "Chief Accountant");
    if (!id) {
      return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });
    }

    await sql`
      UPDATE accounting_reconciliations
      SET status = 'Resolved',
          resolved_by = ${actorName},
          resolved_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      actorName,
      action: `Resolved Reconciliation (${id})`,
      section: "Reconciliation",
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to resolve reconciliation" },
      { status: 500 }
    );
  }
}
