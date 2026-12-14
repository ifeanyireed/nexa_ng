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
    for (const b of bands) {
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

export async function GET(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  try {
    const url = new URL(request.url);
    const employeeId = url.searchParams.get("employeeId") || "";

    const [checkpoints, items, eligibility, policies] = await Promise.all([
      sql`SELECT * FROM strategy_monthly_checkpoints WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY period_year DESC, period_month DESC, employee_name ASC;`,
      sql`SELECT * FROM strategy_checkpoint_items WHERE LOWER(tenant_slug) = ${tenantSlug};`,
      sql`SELECT * FROM strategy_payment_eligibility WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY period_year DESC, period_month DESC;`,
      sql`SELECT * FROM strategy_scoring_policies WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY is_default DESC, created_at DESC;`,
    ]);

    const role = actor.role.toLowerCase();
    const visibleCheckpoints = checkpoints.filter((c: any) => {
      if (employeeId && c.employee_id !== employeeId) return false;
      if (isExecutive(actor) || role === "hr" || role === "accountant") return true;
      if (role === "manager") return canManageDepartment(actor, c.department_code);
      return c.employee_id === actor.id;
    });

    return NextResponse.json({
      success: true,
      checkpoints: visibleCheckpoints,
      items,
      eligibility,
      policies,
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

  const deptCode = String(body.departmentCode || actor.department || "");
  if (!isExecutive(actor) && !canManageDepartment(actor, deptCode)) {
    return NextResponse.json(
      { success: false, error: "Only department heads or executives can generate monthly checkpoints." },
      { status: 403 }
    );
  }

  try {
    const employeeId = String(body.employeeId || "").trim();
    const employeeName = String(body.employeeName || employeeId);
    const year = Number(body.periodYear || new Date().getFullYear());
    const month = Number(body.periodMonth || new Date().getMonth() + 1);

    if (!employeeId) {
      return NextResponse.json({ success: false, error: "employeeId is required" }, { status: 400 });
    }

    const [delivs, leaveDays, policies] = await Promise.all([
      sql`
        SELECT * FROM strategy_deliverables
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND accountable_owner_id = ${employeeId}
          AND status <> 'cancelled';
      `,
      fetchApprovedLeaveDays(sql, tenantSlug, employeeId, year, month),
      sql`SELECT * FROM strategy_scoring_policies WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_default = TRUE LIMIT 1;`,
    ]);

    const approved = delivs.filter((d: any) => d.status === "approved");
    const incomplete = delivs.filter((d: any) => d.status !== "approved");
    const total = delivs.length;
    const completionRatio = total > 0 ? approved.length / total : 1;

    const policy = policies[0] || null;
    const weights = policy?.dimension_weights || {
      deliverables: 50,
      quality: 20,
      timeliness: 15,
      reporting: 10,
      collaboration: 5,
    };

    const deliverablesPts = Math.round(completionRatio * Number(weights.deliverables ?? 50) * 100) / 100;
    const avgQuality = approved.length > 0
      ? approved.reduce((s: number, d: any) => s + Number(d.quality_rating || 8), 0) / approved.length
      : 8;
    const qualityPts = Math.round((avgQuality / 10) * Number(weights.quality ?? 20) * 100) / 100;
    const timelinessPts = Number(weights.timeliness ?? 15);
    const reportingPts = Number(weights.reporting ?? 10);
    const collaborationPts = Number(weights.collaboration ?? 5);
    const finalScore = Math.min(100, Math.round((deliverablesPts + qualityPts + timelinessPts + reportingPts + collaborationPts) * 100) / 100);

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
        assigned_count = EXCLUDED.assigned_count,
        approved_count = EXCLUDED.approved_count,
        incomplete_count = EXCLUDED.incomplete_count,
        approved_leave_days = EXCLUDED.approved_leave_days,
        final_execution_score = EXCLUDED.final_execution_score,
        updated_at = NOW()
      WHERE strategy_monthly_checkpoints.status = 'draft';
    `;

    return NextResponse.json({ success: true, id, finalScore }, { status: 201 });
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
    const id = String(body.id || "");
    const action = String(body.action || "");
    const rows = await sql`
      SELECT * FROM strategy_monthly_checkpoints WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
    `;
    if (rows.length === 0) {
      return NextResponse.json({ success: false, error: "Checkpoint not found" }, { status: 404 });
    }
    const chk = rows[0];

    // HR can NEVER edit locked checkpoints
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
      await sql`
        UPDATE strategy_monthly_checkpoints
        SET dispute_status = 'disputed', dispute_reason = ${String(body.reason || "")}, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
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

      // Create/update variable payment eligibility assessment (variable bonus only)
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
