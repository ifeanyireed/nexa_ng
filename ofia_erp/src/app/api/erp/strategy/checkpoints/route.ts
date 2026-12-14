import { NextResponse } from "next/server";
import {
  canManageDepartment,
  fetchApprovedLeaveDays,
  isExecutive,
  isGM,
  isMDOrAdmin,
  recordStrategyAudit,
  resolveStrategyActor,
  resolveStrategyTenant,
} from "@/lib/strategy-db";

export const dynamic = "force-dynamic";

function resolveBandAndPct(score: number, bands: any[]): { band: string; pct: number } {
  if (Array.isArray(bands) && bands.length > 0) {
    const sorted = [...bands].sort((a, b) => Number(b.min ?? 0) - Number(a.min ?? 0));
    for (const b of sorted) {
      if (score >= Number(b.min ?? 0)) {
        return { band: String(b.label || "Policy Band"), pct: Number(b.eligibilityPct ?? 0) };
      }
    }
  }
  if (score >= 90) return { band: "Excellent", pct: 100 };
  if (score >= 80) return { band: "Good", pct: 75 };
  if (score >= 70) return { band: "Satisfactory", pct: 50 };
  if (score >= 60) return { band: "Improvement required", pct: 0 };
  return { band: "Unsatisfactory", pct: 0 };
}

function getMonthBounds(year: number, month: number) {
  const padded = String(month).padStart(2, "0");
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: `${year}-${padded}-01`,
    end: `${year}-${padded}-${String(lastDay).padStart(2, "0")}`,
  };
}

function filterDeliverablesForPeriod(allDelivs: any[], year: number, month: number) {
  const { start, end } = getMonthBounds(year, month);
  return allDelivs.filter((d: any) => {
    const due = String(d.due_date || "").slice(0, 10);
    const approved = String(d.approved_at || "").slice(0, 10);
    if (due >= start && due <= end) return true;
    if (approved >= start && approved <= end) return true;
    if (due && due <= end && d.status !== "approved") return true;
    return false;
  });
}

async function generateMonthlyCheckpointForEmployee(params: {
  sql: any;
  tenantSlug: string;
  employeeId: string;
  employeeName: string;
  deptCode: string;
  year: number;
  month: number;
  policy: any;
  overrides?: {
    qualityPoints?: number;
    timelinessPoints?: number;
    reportingPoints?: number;
    collaborationPoints?: number;
  };
}) {
  const { sql, tenantSlug, employeeId, employeeName, deptCode, year, month, policy, overrides } = params;

  const [allDelivs, leaveDays] = await Promise.all([
    sql`
      SELECT * FROM strategy_deliverables
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND accountable_owner_id = ${employeeId}
        AND status <> 'cancelled';
    `,
    fetchApprovedLeaveDays(sql, tenantSlug, employeeId, year, month),
  ]);

  const delivs = filterDeliverablesForPeriod(allDelivs, year, month);
  const approved = delivs.filter((d: any) => d.status === "approved");
  const incomplete = delivs.filter((d: any) => d.status !== "approved");
  const total = delivs.length;
  const completionRatio = total > 0 ? approved.length / total : 0;

  const weights = policy?.dimension_weights || {
    deliverables: 50,
    quality: 20,
    timeliness: 15,
    reporting: 10,
    collaboration: 5,
  };

  const maxDeliverables = Number(weights.deliverables ?? 50);
  const maxQuality = Number(weights.quality ?? 20);
  const maxTimeliness = Number(weights.timeliness ?? 15);
  const maxReporting = Number(weights.reporting ?? 10);
  const maxCollaboration = Number(weights.collaboration ?? 5);

  const deliverablesPts = Math.round(completionRatio * maxDeliverables * 100) / 100;

  const ratedApproved = approved.filter((d: any) => d.quality_rating !== null && d.quality_rating !== undefined && Number(d.quality_rating) > 0);
  const avgQuality10 = ratedApproved.length > 0
    ? ratedApproved.reduce((s: number, d: any) => s + Number(d.quality_rating), 0) / ratedApproved.length
    : approved.length > 0
      ? 7.5
      : 0;
  const computedQualityPts = Math.round((avgQuality10 / 10) * maxQuality * 100) / 100;

  let onTimeCount = 0;
  for (const d of delivs) {
    const dueMs = new Date(String(d.due_date || "").slice(0, 10) + "T23:59:59Z").getTime();
    const submittedMs = d.submitted_at ? new Date(d.submitted_at).getTime() : NaN;
    const approvedMs = d.approved_at ? new Date(d.approved_at).getTime() : NaN;
    const isExcused = (d.status === "blocked" && d.escalated_to_gm) || leaveDays > 0;
    if (d.status === "approved") {
      if (isExcused || (!isNaN(submittedMs) && submittedMs <= dueMs) || (!isNaN(approvedMs) && approvedMs <= dueMs)) {
        onTimeCount += 1;
      }
    } else if (isExcused) {
      onTimeCount += 1;
    }
  }
  const onTimeRatio = total > 0 ? onTimeCount / total : 0;
  const computedTimelinessPts = Math.round(onTimeRatio * maxTimeliness * 100) / 100;

  const submittedOrApprovedRatio = total > 0
    ? delivs.filter((d: any) => ["approved", "submitted_for_review"].includes(d.status)).length / total
    : 0;
  const computedReportingPts = Math.round(submittedOrApprovedRatio * maxReporting * 100) / 100;
  const computedCollaborationPts = Math.round(completionRatio * maxCollaboration * 100) / 100;

  const qualityPts = overrides?.qualityPoints !== undefined ? Math.min(maxQuality, Math.max(0, Number(overrides.qualityPoints))) : computedQualityPts;
  const timelinessPts = overrides?.timelinessPoints !== undefined ? Math.min(maxTimeliness, Math.max(0, Number(overrides.timelinessPoints))) : computedTimelinessPts;
  const reportingPts = overrides?.reportingPoints !== undefined ? Math.min(maxReporting, Math.max(0, Number(overrides.reportingPoints))) : computedReportingPts;
  const collaborationPts = overrides?.collaborationPoints !== undefined ? Math.min(maxCollaboration, Math.max(0, Number(overrides.collaborationPoints))) : computedCollaborationPts;

  const finalScore = Math.min(
    100,
    Math.round((deliverablesPts + qualityPts + timelinessPts + reportingPts + collaborationPts) * 100) / 100
  );

  const id = `chk-${year}-${month}-${employeeId}`.slice(0, 180);
  await sql`
    INSERT INTO strategy_monthly_checkpoints (
      id, tenant_slug, employee_id, employee_name, department_code, period_year, period_month,
      assigned_count, approved_count, incomplete_count, approved_leave_days,
      deliverables_points, quality_points, timeliness_points, reporting_points, collaboration_points,
      final_execution_score, scoring_policy_id, status
    ) VALUES (
      ${id}, ${tenantSlug}, ${employeeId}, ${employeeName}, ${deptCode}, ${year}, ${month},
      ${total}, ${approved.length}, ${incomplete.length}, ${leaveDays},
      ${deliverablesPts}, ${qualityPts}, ${timelinessPts}, ${reportingPts}, ${collaborationPts},
      ${finalScore}, ${policy?.id || ""}, 'draft'
    )
    ON CONFLICT (tenant_slug, employee_id, period_year, period_month) DO UPDATE SET
      employee_name = EXCLUDED.employee_name,
      department_code = EXCLUDED.department_code,
      assigned_count = EXCLUDED.assigned_count,
      approved_count = EXCLUDED.approved_count,
      incomplete_count = EXCLUDED.incomplete_count,
      approved_leave_days = EXCLUDED.approved_leave_days,
      deliverables_points = EXCLUDED.deliverables_points,
      quality_points = EXCLUDED.quality_points,
      timeliness_points = EXCLUDED.timeliness_points,
      reporting_points = EXCLUDED.reporting_points,
      collaboration_points = EXCLUDED.collaboration_points,
      final_execution_score = EXCLUDED.final_execution_score,
      updated_at = NOW()
    WHERE strategy_monthly_checkpoints.status = 'draft';
  `;

  // Populate strategy_checkpoint_items for draft checkpoints
  const existing = await sql`
    SELECT status FROM strategy_monthly_checkpoints WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
  `;
  if (existing[0]?.status === "draft") {
    await sql`
      DELETE FROM strategy_checkpoint_items WHERE LOWER(tenant_slug) = ${tenantSlug} AND checkpoint_id = ${id};
    `;
    for (const d of delivs) {
      const itemId = `chki-${id}-${d.id}`.slice(0, 180);
      const dueMs = new Date(String(d.due_date || "").slice(0, 10) + "T23:59:59Z").getTime();
      const refMs = d.submitted_at ? new Date(d.submitted_at).getTime() : d.approved_at ? new Date(d.approved_at).getTime() : NaN;
      const timelinessStatus = d.status === "approved"
        ? (!isNaN(refMs) && refMs <= dueMs ? "on_time" : "late")
        : (d.status === "blocked" && d.escalated_to_gm) || leaveDays > 0
          ? "excused"
          : "late";
      const ptsAwarded = d.status === "approved" && total > 0 ? Math.round((deliverablesPts / Math.max(1, approved.length)) * 100) / 100 : 0;
      await sql`
        INSERT INTO strategy_checkpoint_items (
          id, tenant_slug, checkpoint_id, deliverable_id, deliverable_title, status_at_checkpoint,
          quality_score, timeliness_status, exception_approved, points_awarded
        ) VALUES (
          ${itemId}, ${tenantSlug}, ${id}, ${d.id}, ${String(d.title || "").slice(0, 250)},
          ${String(d.status)}, ${Number(d.quality_rating || 0)}, ${timelinessStatus},
          ${Boolean((d.status === "blocked" && d.escalated_to_gm) || leaveDays > 0)}, ${ptsAwarded}
        )
        ON CONFLICT (id) DO NOTHING;
      `;
    }
  }

  return { id, finalScore, total, approved: approved.length };
}

export async function GET(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  try {
    const url = new URL(request.url);
    const employeeId = url.searchParams.get("employeeId") || "";

    const [checkpoints, items, eligibility, policies, quarterlyReviews] = await Promise.all([
      sql`SELECT * FROM strategy_monthly_checkpoints WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY period_year DESC, period_month DESC, employee_name ASC;`,
      sql`SELECT * FROM strategy_checkpoint_items WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_payment_eligibility WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY period_year DESC, period_month DESC;`,
      sql`SELECT * FROM strategy_scoring_policies WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY is_default DESC, created_at DESC;`,
      sql`SELECT * FROM strategy_quarterly_hr_reviews WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY fiscal_year DESC, quarter DESC, employee_name ASC;`,
    ]);

    const role = actor.role.toLowerCase();
    const filterByScope = (rows: any[]) =>
      rows.filter((r: any) => {
        if (employeeId && r.employee_id !== employeeId) return false;
        if (isExecutive(actor) || role === "hr" || role === "accountant") return true;
        if (role === "manager") return canManageDepartment(actor, r.department_code);
        return r.employee_id === actor.id;
      });

    const visibleCheckpoints = filterByScope(checkpoints);
    const visibleIds = new Set(visibleCheckpoints.map((c: any) => c.id));
    const visibleItems = items.filter((i: any) => visibleIds.has(i.checkpoint_id));
    const visibleEligibility = eligibility.filter((e: any) => visibleIds.has(e.checkpoint_id) || isExecutive(actor) || role === "accountant");
    const visibleQuarterly = filterByScope(quarterlyReviews);

    return NextResponse.json({
      success: true,
      checkpoints: visibleCheckpoints,
      items: visibleItems,
      eligibility: visibleEligibility,
      policies,
      quarterlyReviews: visibleQuarterly,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load monthly checkpoints" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveStrategyTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug, body);

  const kind = String(body.kind || "checkpoint");

  try {
    if (kind === "quarterly_review") {
      const role = actor.role.toLowerCase();
      if (!isExecutive(actor) && role !== "hr" && role !== "manager") {
        return NextResponse.json(
          { success: false, error: "Only HR, Department Heads, or Executives can initiate quarterly HR reviews." },
          { status: 403 }
        );
      }

      const employeeId = String(body.employeeId || "").trim();
      const employeeName = String(body.employeeName || employeeId);
      const deptCode = String(body.departmentCode || actor.department || "");
      const fiscalYear = Number(body.fiscalYear || new Date().getFullYear());
      const quarter = Math.min(4, Math.max(1, Number(body.quarter || Math.ceil((new Date().getMonth() + 1) / 3))));

      if (!employeeId) {
        return NextResponse.json({ success: false, error: "employeeId is required" }, { status: 400 });
      }

      const mStart = (quarter - 1) * 3 + 1;
      const mEnd = quarter * 3;
      const [lockedChks, policies] = await Promise.all([
        sql`
          SELECT id, final_execution_score
          FROM strategy_monthly_checkpoints
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND employee_id = ${employeeId}
            AND period_year = ${fiscalYear}
            AND period_month BETWEEN ${mStart} AND ${mEnd}
            AND status IN ('locked', 'gm_reviewed');
        `,
        sql`SELECT quarterly_hr_weights FROM strategy_scoring_policies WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_default = TRUE LIMIT 1;`,
      ]);

      const opDeliveryScore = lockedChks.length > 0
        ? Math.round((lockedChks.reduce((s: number, c: any) => s + Number(c.final_execution_score || 0), 0) / lockedChks.length) * 100) / 100
        : 0;
      const linkedIds = lockedChks.map((c: any) => c.id);

      const qWeights = policies[0]?.quarterly_hr_weights || {
        delivery: 40,
        quality: 20,
        reliability: 15,
        teamwork: 10,
        development: 15,
      };
      const initialFinal = Math.round((opDeliveryScore * (Number(qWeights.delivery ?? 40) / 100)) * 100) / 100;
      const id = `qhr-${fiscalYear}-Q${quarter}-${employeeId}`.slice(0, 180);

      await sql`
        INSERT INTO strategy_quarterly_hr_reviews (
          id, tenant_slug, employee_id, employee_name, department_code, fiscal_year, quarter,
          operational_delivery_score, final_quarterly_score, linked_checkpoint_ids, status
        ) VALUES (
          ${id}, ${tenantSlug}, ${employeeId}, ${employeeName}, ${deptCode}, ${fiscalYear}, ${quarter},
          ${opDeliveryScore}, ${initialFinal}, ${JSON.stringify(linkedIds)}::jsonb, 'draft'
        )
        ON CONFLICT (tenant_slug, employee_id, fiscal_year, quarter) DO UPDATE SET
          operational_delivery_score = EXCLUDED.operational_delivery_score,
          linked_checkpoint_ids = EXCLUDED.linked_checkpoint_ids,
          updated_at = NOW();
      `;

      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "quarterly_hr_review",
        entityId: id,
        action: "generate",
        afterState: { employeeId, fiscalYear, quarter, opDeliveryScore, linkedIds },
      });

      return NextResponse.json({ success: true, id, operationalDeliveryScore: opDeliveryScore }, { status: 201 });
    }

    const deptCode = String(body.departmentCode || actor.department || "");
    if (!isExecutive(actor) && !canManageDepartment(actor, deptCode)) {
      return NextResponse.json(
        { success: false, error: "Only department heads or executives can generate monthly checkpoints." },
        { status: 403 }
      );
    }

    const year = Number(body.periodYear || new Date().getFullYear());
    const month = Number(body.periodMonth || new Date().getMonth() + 1);
    const policies = await sql`
      SELECT * FROM strategy_scoring_policies WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_default = TRUE LIMIT 1;
    `;
    const policy = policies[0] || null;

    if (kind === "bulk_generate") {
      const owners = await sql`
        SELECT DISTINCT accountable_owner_id, accountable_owner_name, department_code
        FROM strategy_deliverables
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND status <> 'cancelled'
          ${deptCode && !isExecutive(actor) ? sql`AND LOWER(department_code) = ${deptCode.toLowerCase()}` : sql``};
      `;
      const results = [];
      for (const o of owners) {
        if (!o.accountable_owner_id) continue;
        const r = await generateMonthlyCheckpointForEmployee({
          sql,
          tenantSlug,
          employeeId: String(o.accountable_owner_id),
          employeeName: String(o.accountable_owner_name || o.accountable_owner_id),
          deptCode: String(o.department_code || deptCode),
          year,
          month,
          policy,
        });
        results.push(r);
      }
      return NextResponse.json({ success: true, generatedCount: results.length, results }, { status: 201 });
    }

    const employeeId = String(body.employeeId || "").trim();
    const employeeName = String(body.employeeName || employeeId);
    if (!employeeId) {
      return NextResponse.json({ success: false, error: "employeeId is required" }, { status: 400 });
    }

    const result = await generateMonthlyCheckpointForEmployee({
      sql,
      tenantSlug,
      employeeId,
      employeeName,
      deptCode,
      year,
      month,
      policy,
      overrides: {
        qualityPoints: body.qualityPoints !== undefined ? Number(body.qualityPoints) : undefined,
        timelinessPoints: body.timelinessPoints !== undefined ? Number(body.timelinessPoints) : undefined,
        reportingPoints: body.reportingPoints !== undefined ? Number(body.reportingPoints) : undefined,
        collaborationPoints: body.collaborationPoints !== undefined ? Number(body.collaborationPoints) : undefined,
      },
    });

    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to generate checkpoint" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveStrategyTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug, body);

  try {
    const kind = String(body.kind || "checkpoint");
    const id = String(body.id || "");
    const action = String(body.action || "");

    // Quarterly HR Review lifecycle
    if (kind === "quarterly_review") {
      const rows = await sql`
        SELECT * FROM strategy_quarterly_hr_reviews WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
      `;
      if (rows.length === 0) {
        return NextResponse.json({ success: false, error: "Quarterly review not found" }, { status: 404 });
      }
      const qhr = rows[0];
      const role = actor.role.toLowerCase();

      if (action === "self_assess") {
        if (qhr.employee_id !== actor.id && !isExecutive(actor)) {
          return NextResponse.json({ success: false, error: "Only the employee can submit self-assessment." }, { status: 403 });
        }
        await sql`
          UPDATE strategy_quarterly_hr_reviews
          SET self_assessment = ${String(body.selfAssessment || "")},
              status = CASE WHEN status = 'draft' THEN 'self_assessed' ELSE status END,
              updated_at = NOW()
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
        `;
      } else if (action === "manager_review") {
        if (!isExecutive(actor) && !canManageDepartment(actor, qhr.department_code)) {
          return NextResponse.json({ success: false, error: "Only department lead or executive can review." }, { status: 403 });
        }
        const policies = await sql`SELECT quarterly_hr_weights FROM strategy_scoring_policies WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_default = TRUE LIMIT 1;`;
        const w = policies[0]?.quarterly_hr_weights || { delivery: 40, quality: 20, reliability: 15, teamwork: 10, development: 15 };

        const qScore = Math.min(100, Math.max(0, Number(body.qualityScore ?? qhr.quality_score ?? 0)));
        const rScore = Math.min(100, Math.max(0, Number(body.reliabilityScore ?? qhr.reliability_score ?? 0)));
        const tScore = Math.min(100, Math.max(0, Number(body.teamworkScore ?? qhr.teamwork_score ?? 0)));
        const dScore = Math.min(100, Math.max(0, Number(body.developmentScore ?? qhr.development_score ?? 0)));
        const opScore = Number(qhr.operational_delivery_score || 0);

        const finalQ = Math.round((
          opScore * (Number(w.delivery ?? 40) / 100) +
          qScore * (Number(w.quality ?? 20) / 100) +
          rScore * (Number(w.reliability ?? 15) / 100) +
          tScore * (Number(w.teamwork ?? 10) / 100) +
          dScore * (Number(w.development ?? 15) / 100)
        ) * 100) / 100;

        await sql`
          UPDATE strategy_quarterly_hr_reviews
          SET quality_score = ${qScore},
              reliability_score = ${rScore},
              teamwork_score = ${tScore},
              development_score = ${dScore},
              final_quarterly_score = ${finalQ},
              manager_feedback = ${String(body.managerFeedback || qhr.manager_feedback || "")},
              reviewed_by_manager = ${actor.id},
              status = 'manager_reviewed',
              updated_at = NOW()
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
        `;
      } else if (action === "md_approve") {
        if (!isMDOrAdmin(actor)) {
          return NextResponse.json({ success: false, error: "Only MD or Admin can approve quarterly review." }, { status: 403 });
        }
        await sql`
          UPDATE strategy_quarterly_hr_reviews
          SET md_notes = ${String(body.mdNotes || "")},
              approved_by_md = ${actor.id},
              status = 'md_approved',
              updated_at = NOW()
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
        `;
      } else if (action === "hr_finalize") {
        if (role !== "hr" && !isMDOrAdmin(actor)) {
          return NextResponse.json({ success: false, error: "Only HR or Admin can finalize quarterly HR records." }, { status: 403 });
        }
        await sql`
          UPDATE strategy_quarterly_hr_reviews
          SET development_plan = ${String(body.developmentPlan || qhr.development_plan || "")},
              pip_required = ${Boolean(body.pipRequired)},
              finalized_by_hr = ${actor.id},
              status = 'hr_finalized',
              updated_at = NOW()
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
        `;
      } else {
        return NextResponse.json({ success: false, error: "Unsupported quarterly review action" }, { status: 400 });
      }

      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "quarterly_hr_review",
        entityId: id,
        action,
        afterState: body,
      });

      return NextResponse.json({ success: true });
    }

    // Monthly Checkpoints
    const rows = await sql`
      SELECT * FROM strategy_monthly_checkpoints WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
    `;
    if (rows.length === 0) {
      return NextResponse.json({ success: false, error: "Checkpoint not found" }, { status: 404 });
    }
    const chk = rows[0];

    // HR can NEVER edit operational monthly checkpoints
    if (actor.role.toLowerCase() === "hr") {
      return NextResponse.json(
        { success: false, error: "HR cannot edit operational monthly checkpoints (read-only handoff)." },
        { status: 403 }
      );
    }

    if (action === "dispute") {
      if (chk.employee_id !== actor.id) {
        return NextResponse.json({ success: false, error: "You can only dispute your own assessment." }, { status: 403 });
      }
      if (!String(body.reason || "").trim()) {
        return NextResponse.json({ success: false, error: "Dispute reason is required." }, { status: 400 });
      }
      await sql`
        UPDATE strategy_monthly_checkpoints
        SET dispute_status = 'disputed', dispute_reason = ${String(body.reason).trim()}, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
    } else if (action === "resolve_dispute") {
      if (!isExecutive(actor)) {
        return NextResponse.json({ success: false, error: "Only GM, MD, or Admin can resolve disputes." }, { status: 403 });
      }
      await sql`
        UPDATE strategy_monthly_checkpoints
        SET dispute_status = 'resolved',
            manager_notes = COALESCE(NULLIF(${String(body.resolutionNote || "")}, ''), manager_notes),
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
    } else if (action === "queue_variable_payout") {
      const role = actor.role.toLowerCase();
      if (!isExecutive(actor) && role !== "accountant") {
        return NextResponse.json({ success: false, error: "Only GM, MD, Admin, or Accountant can queue variable payout." }, { status: 403 });
      }
      const bonusAmount = Number(body.bonusAmount || 0);
      if (bonusAmount <= 0) {
        return NextResponse.json({ success: false, error: "Bonus amount must be greater than zero." }, { status: 400 });
      }
      const expId = `strategy-bonus-${id}`.slice(0, 180);
      try {
        await sql`
          INSERT INTO accounting_expenses (
            id, tenant_slug, title, category, amount, status, requested_by, approved_by, description
          ) VALUES (
            ${expId}, ${tenantSlug},
            ${`Variable Bonus — ${chk.employee_name || chk.employee_id} (${chk.period_year}-${String(chk.period_month).padStart(2, "0")})`},
            'Variable Performance Bonus', ${bonusAmount}, 'Approved', ${actor.name}, ${actor.name},
            ${`Strategy Monthly Checkpoint ${id} (Score: ${chk.final_execution_score}/100)`}
          )
          ON CONFLICT (id) DO NOTHING;
        `;
      } catch {
        // Accounting table may not be initialized yet
      }
      await sql`
        UPDATE strategy_payment_eligibility
        SET eligibility_status = 'queued_to_accounting', accounting_payout_ref = ${expId}, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND checkpoint_id = ${id};
      `;
    } else if (action === "md_unlock_override") {
      if (!isMDOrAdmin(actor)) {
        return NextResponse.json(
          { success: false, error: "Only Managing Director or Admin can unlock a locked checkpoint." },
          { status: 403 }
        );
      }
      if (!String(body.reason || "").trim()) {
        return NextResponse.json({ success: false, error: "Audit reason is required to unlock." }, { status: 400 });
      }
      await sql`
        UPDATE strategy_monthly_checkpoints
        SET status = 'draft', locked_by = '', locked_at = NULL, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
    } else if (chk.status === "locked") {
      return NextResponse.json(
        { success: false, error: "Checkpoint is locked and immutable." },
        { status: 409 }
      );
    } else if (action === "update_scores") {
      if (!isExecutive(actor) && !canManageDepartment(actor, chk.department_code)) {
        return NextResponse.json({ success: false, error: "Forbidden for this department." }, { status: 403 });
      }
      const qPts = Number(body.qualityPoints ?? chk.quality_points ?? 0);
      const tPts = Number(body.timelinessPoints ?? chk.timeliness_points ?? 0);
      const rPts = Number(body.reportingPoints ?? chk.reporting_points ?? 0);
      const cPts = Number(body.collaborationPoints ?? chk.collaboration_points ?? 0);
      const dPts = Number(chk.deliverables_points ?? 0);
      const finalScore = Math.min(100, Math.max(0, Math.round((dPts + qPts + tPts + rPts + cPts) * 100) / 100));

      await sql`
        UPDATE strategy_monthly_checkpoints
        SET quality_points = ${qPts},
            timeliness_points = ${tPts},
            reporting_points = ${rPts},
            collaboration_points = ${cPts},
            final_execution_score = ${finalScore},
            manager_notes = ${String(body.managerNotes ?? chk.manager_notes ?? "")},
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
    } else if (action === "approve_and_lock") {
      if (chk.employee_id === actor.id && !isMDOrAdmin(actor)) {
        return NextResponse.json({ success: false, error: "Cannot self-lock your own checkpoint." }, { status: 403 });
      }
      if (!isExecutive(actor) && !canManageDepartment(actor, chk.department_code)) {
        return NextResponse.json({ success: false, error: "Forbidden for this department." }, { status: 403 });
      }
      await sql`
        UPDATE strategy_monthly_checkpoints
        SET status = 'locked',
            approved_by_dept_head = ${actor.id},
            locked_by = ${actor.id},
            locked_at = NOW(),
            manager_notes = ${String(body.managerNotes || chk.manager_notes || "")},
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;

      const policies = await sql`SELECT eligibility_bands FROM strategy_scoring_policies WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_default = TRUE LIMIT 1;`;
      const { band, pct } = resolveBandAndPct(Number(chk.final_execution_score || 0), policies[0]?.eligibility_bands || []);
      const eligId = `elig-${id}`.slice(0, 180);
      await sql`
        INSERT INTO strategy_payment_eligibility (
          id, tenant_slug, checkpoint_id, employee_id, employee_name, period_year, period_month,
          execution_score, assessment_band, eligibility_pct, eligibility_status
        ) VALUES (
          ${eligId}, ${tenantSlug}, ${id}, ${chk.employee_id}, ${chk.employee_name},
          ${chk.period_year}, ${chk.period_month}, ${chk.final_execution_score}, ${band}, ${pct},
          ${pct > 0 ? "authorized" : "pending"}
        )
        ON CONFLICT (tenant_slug, checkpoint_id) DO UPDATE SET
          execution_score = EXCLUDED.execution_score,
          assessment_band = EXCLUDED.assessment_band,
          eligibility_pct = EXCLUDED.eligibility_pct,
          updated_at = NOW();
      `;
    } else if (action === "gm_escalate") {
      if (!isGM(actor) && !isMDOrAdmin(actor)) {
        return NextResponse.json({ success: false, error: "Only GM or MD can escalate checkpoints." }, { status: 403 });
      }
      await sql`
        UPDATE strategy_monthly_checkpoints
        SET gm_reviewed_by = ${actor.id}, status = 'gm_reviewed', updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
    } else {
      return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 });
    }

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "monthly_checkpoint",
      entityId: id,
      action,
      beforeState: { status: chk.status, score: chk.final_execution_score },
      afterState: body,
      reason: String(body.reason || ""),
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update checkpoint" },
      { status: 500 }
    );
  }
}
