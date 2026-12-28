import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { canPerformAecRole, newAecId, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";
import { ensureAccountingTables } from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_utilization");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();

  const rows = await sql`
    SELECT e.*, p.code AS project_code, p.title AS project_title
    FROM aec_project_expenses e
    LEFT JOIN aec_projects p ON p.id = e.project_id AND LOWER(p.tenant_slug) = LOWER(e.tenant_slug)
    WHERE LOWER(e.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR e.project_id = ${projectId})
    ORDER BY e.created_at DESC;
  `;
  return NextResponse.json({ success: true, expenses: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_utilization");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const projectId = String(body.projectId || "").trim();
  const amount = Number(body.amount || 0);
  if (!projectId || amount <= 0) {
    return NextResponse.json({ success: false, error: "projectId and positive amount are required" }, { status: 400 });
  }

  const [created] = await sql`
    INSERT INTO aec_project_expenses (
      id, tenant_slug, tenant_id, project_id, stage_id, category, description, amount,
      reimbursable, receipt_url, status, submitted_by
    ) VALUES (
      ${newAecId("aec_exp")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${String(body.stageId || "")},
      ${String(body.category || "site_travel")}, ${String(body.description || "")}, ${amount},
      ${body.reimbursable !== false}, ${String(body.receiptUrl || "")}, 'submitted', ${actor.name}
    )
    RETURNING *;
  `;
  return NextResponse.json({ success: true, expense: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_utilization");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager", "accountant", "accounts_payable"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions" }, { status: 403 });
  }

  const id = String(body.id || "").trim();
  const action = String(body.action || body.status || "").trim();
  if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

  if (action === "sync_ap") {
    const rows = await sql`
      SELECT e.*, p.code AS project_code, p.accounting_company_id
      FROM aec_project_expenses e
      LEFT JOIN aec_projects p ON p.id = e.project_id AND LOWER(p.tenant_slug) = LOWER(e.tenant_slug)
      WHERE LOWER(e.tenant_slug) = ${tenantSlug} AND e.id = ${id}
      LIMIT 1;
    `;
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Expense not found" }, { status: 404 });
    }
    const exp = rows[0];
    if (exp.accounting_expense_id) {
      return NextResponse.json({ success: false, error: "Expense already synced to Accounting AP" }, { status: 409 });
    }
    await ensureAccountingTables(sql, tenantSlug);
    const accExpId = `exp_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
    await sql`
      INSERT INTO accounting_expenses (
        id, tenant_slug, tenant_id, company_id, title, category, amount, status, requested_by, approved_by, description
      ) VALUES (
        ${accExpId}, ${tenantSlug}, ${tenantSlug}, ${String(exp.accounting_company_id || "default")},
        ${`${exp.project_code || "AEC"} — ${exp.category}`}, 'Project Expense',
        ${Number(exp.amount || 0)}, 'Approved', ${String(exp.submitted_by || actor.name)},
        ${actor.name}, ${String(exp.description || "")}
      );
    `;
    const [updated] = await sql`
      UPDATE aec_project_expenses
      SET status = 'synced_ap', accounting_expense_id = ${accExpId}, approved_by = ${actor.name}, updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
      RETURNING *;
    `;
    return NextResponse.json({ success: true, expense: updated, accountingExpenseId: accExpId });
  }

  const [updated] = await sql`
    UPDATE aec_project_expenses
    SET status = ${action || "approved"}, approved_by = ${actor.name}, updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "Expense not found" }, { status: 404 });
  return NextResponse.json({ success: true, expense: updated });
}
