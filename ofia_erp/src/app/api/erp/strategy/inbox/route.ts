import { NextResponse } from "next/server";
import {
  canManageDepartment,
  resolveStrategyActor,
  resolveStrategyTenant,
} from "@/lib/strategy-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  try {
    const [deliverables, deptMissions, checkpoints, claims] = await Promise.all([
      sql`SELECT * FROM strategy_deliverables WHERE LOWER(tenant_slug) = ${tenantSlug} AND status <> 'cancelled';`,
      sql`SELECT * FROM strategy_department_missions WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_monthly_checkpoints WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_commission_claims WHERE LOWER(tenant_slug) = ${tenantSlug};`,
    ]);

    const now = Date.now();
    const in72h = now + 3 * 86400_000;

    const url = new URL(request.url);
    const scope = (url.searchParams.get("scope") || actor.role || "employee").toLowerCase();

    if (scope === "gm" || scope === "general_manager") {
      const proposals = deptMissions.filter((m: any) => m.proposal_status === "submitted");
      const escalatedBlockers = deliverables.filter((d: any) => d.status === "blocked" || d.escalated_to_gm);
      const slippingCheckpoints = checkpoints.filter((c: any) => c.status === "draft" || c.dispute_status === "disputed");
      const pendingClaims = claims.filter((c: any) => c.status === "supervisor_approved");
      return NextResponse.json({
        success: true,
        scope: "gm",
        totalActions: proposals.length + escalatedBlockers.length + slippingCheckpoints.length + pendingClaims.length,
        buckets: [
          { key: "proposals", label: "Department Mission Proposals", count: proposals.length, items: proposals.slice(0, 10) },
          { key: "blockers", label: "Escalated Cross-Dept Blockers", count: escalatedBlockers.length, items: escalatedBlockers.slice(0, 10) },
          { key: "checkpoints", label: "Checkpoints & Disputes", count: slippingCheckpoints.length, items: slippingCheckpoints.slice(0, 10) },
          { key: "claims", label: "Field Agent Claims", count: pendingClaims.length, items: pendingClaims.slice(0, 10) },
        ],
      });
    }

    if (scope === "manager") {
      const deptDeliv = deliverables.filter((d: any) => canManageDepartment(actor, d.department_code));
      const awaitingReview = deptDeliv.filter((d: any) => d.status === "submitted_for_review");
      const overdue = deptDeliv.filter((d: any) => d.status === "overdue" || (d.status !== "approved" && new Date(d.due_date).getTime() < now));
      const blocked = deptDeliv.filter((d: any) => d.status === "blocked");
      const dueCheckpoints = checkpoints.filter((c: any) => canManageDepartment(actor, c.department_code) && c.status === "draft");
      return NextResponse.json({
        success: true,
        scope: "manager",
        totalActions: awaitingReview.length + overdue.length + blocked.length + dueCheckpoints.length,
        buckets: [
          { key: "awaiting_review", label: "Deliverables awaiting review", count: awaitingReview.length, items: awaitingReview.slice(0, 10) },
          { key: "overdue", label: "Overdue assignments", count: overdue.length, items: overdue.slice(0, 10) },
          { key: "blocked", label: "Blocked assignments", count: blocked.length, items: blocked.slice(0, 10) },
          { key: "checkpoints", label: "Monthly checkpoints due", count: dueCheckpoints.length, items: dueCheckpoints.slice(0, 10) },
        ],
      });
    }

    // Employee scope
    const mine = deliverables.filter((d: any) => d.accountable_owner_id === actor.id);
    const newAssignments = mine.filter((d: any) => d.status === "not_started" || d.status === "scheduled");
    const approaching = mine.filter((d: any) => !["approved", "submitted_for_review"].includes(d.status) && new Date(d.due_date).getTime() <= in72h);
    const changesRequested = mine.filter((d: any) => d.status === "changes_requested");
    const awaitingDecision = mine.filter((d: any) => d.status === "submitted_for_review");

    return NextResponse.json({
      success: true,
      scope: "employee",
      totalActions: newAssignments.length + approaching.length + changesRequested.length + awaitingDecision.length,
      buckets: [
        { key: "new", label: "New assignments", count: newAssignments.length, items: newAssignments.slice(0, 10) },
        { key: "approaching", label: "Approaching deadlines", count: approaching.length, items: approaching.slice(0, 10) },
        { key: "changes", label: "Requested changes", count: changesRequested.length, items: changesRequested.slice(0, 10) },
        { key: "pending_decision", label: "Submissions awaiting decisions", count: awaitingDecision.length, items: awaitingDecision.slice(0, 10) },
      ],
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load operations inbox" },
      { status: 500 }
    );
  }
}
