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

    const [budgets, exceptions, revisions] = isConsolidated
      ? await Promise.all([
          sql`SELECT * FROM accounting_budgets WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
          sql`SELECT * FROM accounting_budget_exceptions WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
          sql`SELECT * FROM accounting_budget_revisions WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
        ])
      : await Promise.all([
          sql`SELECT * FROM accounting_budgets WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${companyId} ORDER BY created_at DESC;`,
          sql`SELECT * FROM accounting_budget_exceptions WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${companyId} ORDER BY created_at DESC;`,
          sql`SELECT * FROM accounting_budget_revisions WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${companyId} ORDER BY created_at DESC;`,
        ]);

    return NextResponse.json({
      success: true,
      budgets: budgets.map((b: any) => ({
        id: b.id,
        companyId: b.company_id,
        name: b.name,
        department: b.department,
        fiscalYear: b.fiscal_year,
        category: b.category,
        proposedAmount: Number(b.proposed_amount),
        approvedAmount: Number(b.approved_amount),
        committedAmount: Number(b.committed_amount),
        actualAmount: Number(b.actual_amount),
        status: b.status,
        preparedBy: b.prepared_by,
        approvedBy: b.approved_by,
      })),
      exceptions: exceptions.map((e: any) => ({
        id: e.id,
        title: e.title,
        department: e.department,
        amount: Number(e.amount),
        reason: e.reason,
        status: e.status,
        requestedBy: e.requested_by,
        reviewedBy: e.reviewed_by,
        createdAt: e.created_at,
      })),
      revisions: revisions.map((r: any) => ({
        id: r.id,
        budgetId: r.budget_id,
        budgetName: r.budget_name,
        previousAmount: Number(r.previous_amount),
        newAmount: Number(r.new_amount),
        reason: r.reason,
        status: r.status,
        requestedBy: r.requested_by,
        approvedBy: r.approved_by,
        createdAt: r.created_at,
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load budgets" },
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

    const kind = String(body.kind || "budget");
    const actorName = String(body.actorName || "Accountant");

    if (kind === "exception") {
      const id = `bexc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO accounting_budget_exceptions (
          id, tenant_slug, company_id, title, department, amount, reason, status, requested_by
        ) VALUES (
          ${id}, ${tenantSlug}, ${companyId}, ${String(body.title || "").trim()},
          ${String(body.department || "General")}, ${Number(body.amount || 0)},
          ${String(body.reason || "")}, 'Pending', ${String(body.requestedBy || actorName)}
        );
      `;
      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId,
        actorName,
        action: `Submitted Unbudgeted Exception (${body.title})`,
        section: "Budget",
        entityId: id,
      });
      return NextResponse.json({ success: true, id });
    }

    if (kind === "revision") {
      const id = `brev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO accounting_budget_revisions (
          id, tenant_slug, company_id, budget_id, budget_name, previous_amount, new_amount, reason, status, requested_by
        ) VALUES (
          ${id}, ${tenantSlug}, ${companyId}, ${String(body.budgetId || "")}, ${String(body.budgetName || "")},
          ${Number(body.previousAmount || 0)}, ${Number(body.newAmount || 0)},
          ${String(body.reason || "")}, 'Pending', ${String(body.requestedBy || actorName)}
        );
      `;
      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId,
        actorName,
        action: `Requested Budget Revision (${body.budgetName})`,
        section: "Budget",
        entityId: id,
      });
      return NextResponse.json({ success: true, id });
    }

    const id = `bdg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const proposed = Number(body.proposedAmount ?? body.planned ?? 0);
    await sql`
      INSERT INTO accounting_budgets (
        id, tenant_slug, company_id, name, department, fiscal_year, category,
        proposed_amount, approved_amount, status, prepared_by
      ) VALUES (
        ${id}, ${tenantSlug}, ${companyId}, ${String(body.name || "").trim()},
        ${String(body.department || "General")}, ${String(body.fiscalYear || "2026")},
        ${String(body.category || "Operations")}, ${proposed},
        ${body.status === "Approved" ? proposed : 0},
        ${String(body.status || "Submitted")}, ${String(body.preparedBy || actorName)}
      );
    `;
    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId,
      actorName,
      action: `Created Budget Proposal (${body.name})`,
      section: "Budget",
      entityId: id,
      details: `Proposed: ${proposed}`,
    });
    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save budget record" },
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
    const kind = String(body.kind || "budget");
    const id = String(body.id || "");
    const status = String(body.status || "Approved");
    const actorName = String(body.actorName || "Chief Accountant");

    if (kind === "exception") {
      await sql`
        UPDATE accounting_budget_exceptions
        SET status = ${status}, reviewed_by = ${actorName}
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
    } else if (kind === "revision") {
      await sql`
        UPDATE accounting_budget_revisions
        SET status = ${status}, approved_by = ${actorName}
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
      if (status === "Approved" && body.budgetId && body.newAmount !== undefined) {
        await sql`
          UPDATE accounting_budgets
          SET approved_amount = ${Number(body.newAmount)}, updated_at = NOW()
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${String(body.budgetId)};
        `;
      }
    } else {
      await sql`
        UPDATE accounting_budgets
        SET status = ${status},
            approved_amount = CASE WHEN ${status} = 'Approved' THEN proposed_amount ELSE approved_amount END,
            approved_by = ${actorName},
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
    }

    await recordAccountingAudit(sql, {
      tenantSlug,
      actorName,
      action: `Updated ${kind} (${id}) to ${status}`,
      section: "Budget",
      entityId: id,
    });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update budget" },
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
    await sql`DELETE FROM accounting_budgets WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete budget" },
      { status: 500 }
    );
  }
}
