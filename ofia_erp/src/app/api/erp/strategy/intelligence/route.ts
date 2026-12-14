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
    const [
      missions,
      businessLines,
      monthlyTargets,
      milestones,
      deptMissions,
      deliverables,
      dependencies,
      checkpoints,
      agents,
      visits,
      activations,
      claims,
    ] = await Promise.all([
      sql`SELECT * FROM strategy_annual_missions WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY fiscal_year DESC LIMIT 5;`,
      sql`SELECT * FROM strategy_business_lines WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY annual_target DESC;`,
      sql`SELECT * FROM strategy_monthly_targets WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY fiscal_year DESC, month ASC;`,
      sql`SELECT * FROM strategy_milestones WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY due_date ASC;`,
      sql`SELECT * FROM strategy_department_missions WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_deliverables WHERE LOWER(tenant_slug) = ${tenantSlug} AND status <> 'cancelled';`,
      sql`SELECT * FROM strategy_deliverable_dependencies WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_monthly_checkpoints WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_field_agents WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_field_visits WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_field_activations WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_commission_claims WHERE LOWER(tenant_slug) = ${tenantSlug};`,
    ]);

    const accounting = await fetchAccountingRevenueSummary(sql, tenantSlug, businessLines);

    const activeMission = missions.find((m: any) => m.status === "active") || missions[0] || null;
    const annualTarget = Number(activeMission?.financial_target || 0);
    const completionPct = annualTarget > 0
      ? Math.min(100, Math.round((accounting.collectedRevenue / annualTarget) * 10000) / 100)
      : Number(activeMission?.computed_progress_pct || 0);

    const now = Date.now();
    const in30Days = now + 30 * 86400_000;

    const enrichedBusinessLines = businessLines.map((bl: any) => {
      const rev = accounting.byBusinessLine[String(bl.id)] || { collected: 0, receivables: 0 };
      const target = Number(bl.annual_target || 0);
      const deptCount = deptMissions.filter((dm: any) => dm.business_line_id === bl.id).length;
      return {
        ...bl,
        collectedRevenue: rev.collected,
        receivablesBalance: rev.receivables,
        progressPct: target > 0 ? Math.min(100, Math.round((rev.collected / target) * 10000) / 100) : 0,
        departmentCount: deptCount,
      };
    });

    const enrichedMonthlyTargets = monthlyTargets.map((mt: any) => {
      const ym = `${mt.fiscal_year}-${String(mt.month).padStart(2, "0")}`;
      const actualRevenue = accounting.byMonth[ym] || 0;
      return {
        ...mt,
        periodKey: ym,
        actualRevenue,
      };
    });

    const overdueDeliverables = deliverables.filter(
      (d: any) => d.status === "overdue" || (d.status !== "approved" && new Date(d.due_date).getTime() < now)
    );
    const blockedDeliverables = deliverables.filter((d: any) => d.status === "blocked");
    const awaitingApproval = deliverables.filter((d: any) => d.status === "submitted_for_review");

    // Department scorecards
    const deptStats = new Map<string, any>();
    for (const dm of deptMissions) {
      deptStats.set(dm.department_code, {
        departmentCode: dm.department_code,
        departmentName: dm.department_name,
        businessLineId: dm.business_line_id || "",
        total: 0,
        approved: 0,
        overdue: 0,
        blocked: 0,
        executionScore: 0,
        completionRate: 0,
        membersCount: 0,
      });
    }
    for (const d of deliverables) {
      const s = deptStats.get(d.department_code) || {
        departmentCode: d.department_code,
        departmentName: d.department_code,
        businessLineId: "",
        total: 0,
        approved: 0,
        overdue: 0,
        blocked: 0,
        executionScore: 0,
        completionRate: 0,
        membersCount: 0,
      };
      s.total += 1;
      if (d.status === "approved") s.approved += 1;
      if (d.status === "blocked") s.blocked += 1;
      if (d.status === "overdue" || (d.status !== "approved" && new Date(d.due_date).getTime() < now)) s.overdue += 1;
      deptStats.set(d.department_code, s);
    }
    for (const s of deptStats.values()) {
      const deptChks = checkpoints.filter((c: any) => c.department_code === s.departmentCode);
      const deptOwners = new Set(
        deliverables.filter((d: any) => d.department_code === s.departmentCode).map((d: any) => d.accountable_owner_id)
      );
      s.membersCount = deptOwners.size;
      s.completionRate = s.total > 0 ? Math.round((s.approved / s.total) * 100) : 0;
      if (deptChks.length > 0) {
        s.executionScore = Math.round((deptChks.reduce((acc: number, c: any) => acc + Number(c.final_execution_score || 0), 0) / deptChks.length) * 10) / 10;
      } else {
        s.executionScore = s.completionRate;
      }
    }

    const atRiskDepartments = Array.from(deptStats.values()).filter(
      (d) => d.overdue > 0 || d.blocked > 0 || (d.total > 0 && d.executionScore < 70)
    );

    // Employee execution rollup (supports Company -> BL -> Dept -> Employee -> Assignment drill-down)
    const empMap = new Map<string, any>();
    for (const d of deliverables) {
      const key = String(d.accountable_owner_id);
      const e = empMap.get(key) || {
        ownerId: key,
        ownerName: d.accountable_owner_name || key,
        departmentCode: d.department_code,
        total: 0,
        approved: 0,
        overdue: 0,
        blocked: 0,
        qualitySum: 0,
        qualityCount: 0,
        avgQuality: 0,
        latestCheckpointScore: null as number | null,
        deliverables: [] as any[],
      };
      e.total += 1;
      if (d.status === "approved") e.approved += 1;
      if (d.status === "blocked") e.blocked += 1;
      if (d.status === "overdue" || (d.status !== "approved" && new Date(d.due_date).getTime() < now)) e.overdue += 1;
      if (Number(d.quality_rating || 0) > 0) {
        e.qualitySum += Number(d.quality_rating);
        e.qualityCount += 1;
      }
      e.deliverables.push({
        id: d.id,
        title: d.title,
        status: d.status,
        priority: d.priority,
        weight: Number(d.weight || 0),
        due_date: d.due_date,
        department_code: d.department_code,
      });
      empMap.set(key, e);
    }
    for (const e of empMap.values()) {
      e.avgQuality = e.qualityCount > 0 ? Math.round((e.qualitySum / e.qualityCount) * 10) / 10 : 0;
      const empChks = checkpoints
        .filter((c: any) => c.employee_id === e.ownerId)
        .sort((a: any, b: any) => (b.period_year * 100 + b.period_month) - (a.period_year * 100 + a.period_month));
      if (empChks.length > 0) {
        e.latestCheckpointScore = Number(empChks[0].final_execution_score || 0);
      }
    }

    // Bottlenecks
    const depCountMap = new Map<string, number>();
    for (const dep of dependencies) {
      depCountMap.set(dep.depends_on_deliverable_id, (depCountMap.get(dep.depends_on_deliverable_id) || 0) + 1);
    }
    const bottlenecks = [...overdueDeliverables, ...blockedDeliverables]
      .filter((d, idx, arr) => arr.findIndex((x) => x.id === d.id) === idx)
      .map((d: any) => {
        const dueMs = new Date(d.due_date).getTime();
        const daysOverdue = !isNaN(dueMs) && dueMs < now ? Math.ceil((now - dueMs) / 86400_000) : 0;
        return {
          id: d.id,
          title: d.title,
          departmentCode: d.department_code,
          ownerName: d.accountable_owner_name || d.accountable_owner_id,
          status: d.status,
          daysOverdue,
          dependencyCount: depCountMap.get(d.id) || 0,
          blockerReason: d.blocker_reason || "",
          escalatedToGm: Boolean(d.escalated_to_gm),
        };
      });

    // Upcoming milestones (next 30 days)
    const upcomingMilestones = milestones.filter((m: any) => {
      if (m.status === "completed") return false;
      const ms = new Date(m.due_date).getTime();
      return !isNaN(ms) && ms >= now - 86400_000 && ms <= in30Days;
    });

    // Pending approvals summary
    const pendingApprovals = {
      missionsPendingMd: missions.filter((m: any) => m.status === "pending_md_approval").length,
      deptMissionsSubmitted: deptMissions.filter((m: any) => m.proposal_status === "submitted" || m.proposal_status === "gm_reviewed").length,
      deliverablesAwaitingReview: awaitingApproval.length,
      claimsPendingGm: claims.filter((c: any) => c.status === "supervisor_approved").length,
    };

    // Field Agent Summary
    const fieldAgentSummary = {
      totalAgents: agents.length,
      nyscSchoolAgents: agents.filter((a: any) => a.agent_type === "nysc_school").length,
      storefrontAgents: agents.filter((a: any) => a.agent_type === "ofia_storefront").length,
      totalVisits: visits.length,
      verifiedActivations: activations.filter((a: any) => a.activation_verified && a.payment_verified).length,
      totalClaimsAmount: claims.reduce((s: number, c: any) => s + Number(c.claim_amount || 0), 0),
      approvedClaimsAmount: claims
        .filter((c: any) => ["gm_approved", "accounting_queued", "paid"].includes(c.status))
        .reduce((s: number, c: any) => s + Number(c.claim_amount || 0), 0),
    };

    // Historical Trends by YYYY-MM
    const trendMonths = new Set<string>(Object.keys(accounting.byMonth || {}));
    for (const c of checkpoints) {
      trendMonths.add(`${c.period_year}-${String(c.period_month).padStart(2, "0")}`);
    }
    for (const d of deliverables) {
      if (d.approved_at) trendMonths.add(String(d.approved_at).slice(0, 7));
    }
    const historicalTrends = Array.from(trendMonths)
      .filter((m) => /^\d{4}-\d{2}$/.test(m))
      .sort()
      .map((ym) => {
        const [y, m] = ym.split("-").map(Number);
        const chks = checkpoints.filter((c: any) => Number(c.period_year) === y && Number(c.period_month) === m);
        const avgScore = chks.length > 0
          ? Math.round((chks.reduce((s: number, c: any) => s + Number(c.final_execution_score || 0), 0) / chks.length) * 10) / 10
          : null;
        const approvedCount = deliverables.filter(
          (d: any) => d.status === "approved" && String(d.approved_at || "").slice(0, 7) === ym
        ).length;
        return {
          period: ym,
          avgCheckpointScore: avgScore,
          approvedDeliverables: approvedCount,
          collectedRevenue: accounting.byMonth[ym] || 0,
        };
      });

    return NextResponse.json({
      success: true,
      missionControl: {
        activeMission,
        annualTarget,
        collectedRevenue: accounting.collectedRevenue,
        receivablesBalance: accounting.receivablesBalance,
        completionPct,
        businessLines: enrichedBusinessLines,
        monthlyTargets: enrichedMonthlyTargets,
        upcomingMilestones,
        pendingApprovals,
        activeDeliverablesCount: deliverables.filter((d: any) => d.status !== "approved").length,
        awaitingApprovalCount: awaitingApproval.length,
        overdueCount: overdueDeliverables.length,
        blockedCount: blockedDeliverables.length,
        departmentScorecards: Array.from(deptStats.values()),
        atRiskDepartments,
        employeeExecution: Array.from(empMap.values()),
        bottlenecks,
        fieldAgentSummary,
        historicalTrends,
        verifiedActivationsCount: fieldAgentSummary.verifiedActivations,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load intelligence" },
      { status: 500 }
    );
  }
}
