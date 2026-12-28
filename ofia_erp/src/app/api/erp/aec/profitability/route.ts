import { NextResponse } from "next/server";
import { resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_utilization");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const projects = await sql`
    SELECT id, code, title, client_name, discipline, contract_value, status
    FROM aec_projects
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND status <> 'archived'
    ORDER BY created_at DESC;
  `;

  const [fees, labor, expenses, subBills] = await Promise.all([
    sql`
      SELECT project_id, COALESCE(SUM(amount) FILTER (WHERE status IN ('invoiced', 'paid')), 0)::numeric AS invoiced_revenue
      FROM aec_fee_milestones WHERE LOWER(tenant_slug) = ${tenantSlug} GROUP BY project_id;
    `,
    sql`
      SELECT project_id,
             COALESCE(SUM(hours), 0)::numeric AS total_hours,
             COALESCE(SUM(hours * cost_rate), 0)::numeric AS labor_cost
      FROM aec_timesheets WHERE LOWER(tenant_slug) = ${tenantSlug} GROUP BY project_id;
    `,
    sql`
      SELECT project_id, COALESCE(SUM(amount), 0)::numeric AS expenses_cost
      FROM aec_project_expenses WHERE LOWER(tenant_slug) = ${tenantSlug} GROUP BY project_id;
    `,
    sql`
      SELECT project_id, COALESCE(SUM(amount), 0)::numeric AS subconsultant_cost
      FROM aec_subconsultant_bills WHERE LOWER(tenant_slug) = ${tenantSlug} GROUP BY project_id;
    `,
  ]);

  const feeMap = new Map<string, number>((fees || []).map((r: any) => [String(r.project_id), Number(r.invoiced_revenue || 0)]));
  const laborMap = new Map<string, { hours: number; cost: number }>(
    (labor || []).map((r: any) => [
      String(r.project_id),
      { hours: Number(r.total_hours || 0), cost: Number(r.labor_cost || 0) },
    ])
  );
  const expMap = new Map<string, number>((expenses || []).map((r: any) => [String(r.project_id), Number(r.expenses_cost || 0)]));
  const subMap = new Map<string, number>((subBills || []).map((r: any) => [String(r.project_id), Number(r.subconsultant_cost || 0)]));

  const rows = (projects || []).map((p: any) => {
    const invoicedRevenue = feeMap.get(p.id) || 0;
    const lab = laborMap.get(p.id) || { hours: 0, cost: 0 };
    const expensesCost = expMap.get(p.id) || 0;
    const subconsultantCost = subMap.get(p.id) || 0;
    const totalCost = lab.cost + expensesCost + subconsultantCost;
    const netMargin = invoicedRevenue - totalCost;
    const marginPct = invoicedRevenue > 0 ? Math.round((netMargin / invoicedRevenue) * 100) : 0;

    return {
      projectId: p.id,
      code: p.code,
      title: p.title,
      clientName: p.client_name,
      discipline: p.discipline,
      status: p.status,
      contractValue: Number(p.contract_value || 0),
      invoicedRevenue,
      loggedHours: lab.hours,
      laborCost: lab.cost,
      expensesCost,
      subconsultantCost,
      totalCost,
      netMargin,
      marginPct,
    };
  });

  return NextResponse.json({ success: true, rows });
}
