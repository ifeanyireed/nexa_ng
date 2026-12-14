import { NextResponse } from "next/server";
import {
  fetchAccountingRevenueSummary,
  resolveStrategyTenant,
} from "@/lib/strategy-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const [missions, businessLines, deptMissions, deliverables, checkpoints, activations, accounting] = await Promise.all([
      sql`SELECT * FROM strategy_annual_missions WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY fiscal_year DESC LIMIT 5;`,
      sql`SELECT * FROM strategy_business_lines WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY annual_target DESC;`,
      sql`SELECT * FROM strategy_department_missions WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_deliverables WHERE LOWER(tenant_slug) = ${tenantSlug} AND status <> 'cancelled';`,
      sql`SELECT * FROM strategy_monthly_checkpoints WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_field_activations WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      fetchAccountingRevenueSummary(sql, tenantSlug),
    ]);

    const activeMission = missions.find((m: any) => m.status === "active") || missions[0] || null;
    const annualTarget = Number(activeMission?.financial_target || 0);
    const completionPct = annualTarget > 0
      ? Math.min(100, Math.round((accounting.collectedRevenue / annualTarget) * 10000) / 100)
      : Number(activeMission?.computed_progress_pct || 0);

    const now = Date.now();
    const overdueDeliverables = deliverables.filter((d: any) => d.status === "overdue" || (d.status !== "approved" && new Date(d.due_date).getTime() < now));
    const blockedDeliverables = deliverables.filter((d: any) => d.status === "blocked");
    const awaitingApproval = deliverables.filter((d: any) => d.status === "submitted_for_review");

    // Department scorecards
    const deptStats = new Map<string, any>();
    for (const dm of deptMissions) {
      deptStats.set(dm.department_code, {
        departmentCode: dm.department_code,
        departmentName: dm.department_name,
        total: 0,
        approved: 0,
        overdue: 0,
        blocked: 0,
        executionScore: 0,
      });
    }
    for (const d of deliverables) {
      const s = deptStats.get(d.department_code) || {
        departmentCode: d.department_code,
        departmentName: d.department_code,
        total: 0,
        approved: 0,
        overdue: 0,
        blocked: 0,
        executionScore: 0,
      };
      s.total += 1;
      if (d.status === "approved") s.approved += 1;
      if (d.status === "blocked") s.blocked += 1;
      if (d.status === "overdue" || (d.status !== "approved" && new Date(d.due_date).getTime() < now)) s.overdue += 1;
      deptStats.set(d.department_code, s);
    }
    for (const s of deptStats.values()) {
      const deptChks = checkpoints.filter((c: any) => c.department_code === s.departmentCode);
      if (deptChks.length > 0) {
        s.executionScore = Math.round((deptChks.reduce((acc: number, c: any) => acc + Number(c.final_execution_score || 0), 0) / deptChks.length) * 10) / 10;
      } else {
        s.executionScore = s.total > 0 ? Math.round((s.approved / s.total) * 100) : 0;
      }
    }

    const atRiskDepartments = Array.from(deptStats.values()).filter((d) => d.overdue > 0 || d.blocked > 0 || (d.total > 0 && d.executionScore < 70));

    return NextResponse.json({
      success: true,
      missionControl: {
        activeMission,
        annualTarget,
        collectedRevenue: accounting.collectedRevenue,
        receivablesBalance: accounting.receivablesBalance,
        completionPct,
        businessLines,
        activeDeliverablesCount: deliverables.filter((d: any) => d.status !== "approved").length,
        awaitingApprovalCount: awaitingApproval.length,
        overdueCount: overdueDeliverables.length,
        blockedCount: blockedDeliverables.length,
        departmentScorecards: Array.from(deptStats.values()),
        atRiskDepartments,
        verifiedActivationsCount: activations.filter((a: any) => a.activation_verified).length,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load intelligence" },
      { status: 500 }
    );
  }
}
