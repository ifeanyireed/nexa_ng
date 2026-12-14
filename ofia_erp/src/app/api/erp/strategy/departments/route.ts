import { NextResponse } from "next/server";
import {
  canManageDepartment,
  isExecutive,
  isGM,
  isMDOrAdmin,
  recordStrategyAudit,
  resolveStrategyActor,
  resolveStrategyTenant,
} from "@/lib/strategy-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const [missions, deliverables, checkpoints] = await Promise.all([
      sql`SELECT * FROM strategy_department_missions WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
      sql`SELECT id, department_mission_id, department_code, title, status, weight, accountable_owner_id, accountable_owner_name, due_date, priority FROM strategy_deliverables WHERE LOWER(tenant_slug) = ${tenantSlug} AND status <> 'cancelled' ORDER BY due_date ASC;`,
      sql`SELECT department_code, AVG(final_execution_score) AS avg_score FROM strategy_monthly_checkpoints WHERE LOWER(tenant_slug) = ${tenantSlug} GROUP BY department_code;`,
    ]);

    const scoreMap = new Map<string, number>();
    for (const c of checkpoints) {
      scoreMap.set(String(c.department_code), Math.round(Number(c.avg_score || 0) * 10) / 10);
    }

    const directoryMap = new Map<string, any>();
    for (const m of missions) {
      const code = String(m.department_code);
      if (!directoryMap.has(code)) {
        directoryMap.set(code, {
          departmentCode: code,
          departmentName: m.department_name,
          headName: m.department_head_name || "Department Head",
          proposalStatus: m.proposal_status,
          totalDeliverables: 0,
          approvedDeliverables: 0,
          blockedDeliverables: 0,
          executionScore: scoreMap.get(code) ?? 0,
        });
      }
    }
    for (const d of deliverables) {
      const code = String(d.department_code);
      const entry = directoryMap.get(code) || {
        departmentCode: code,
        departmentName: code,
        headName: "Department Head",
        proposalStatus: "active",
        totalDeliverables: 0,
        approvedDeliverables: 0,
        blockedDeliverables: 0,
        executionScore: scoreMap.get(code) ?? 0,
      };
      entry.totalDeliverables += 1;
      if (d.status === "approved") entry.approvedDeliverables += 1;
      if (d.status === "blocked" || d.status === "overdue") entry.blockedDeliverables += 1;
      directoryMap.set(code, entry);
    }

    return NextResponse.json({
      success: true,
      departmentMissions: missions,
      directory: Array.from(directoryMap.values()),
      deliverables,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load department missions" },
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

  const deptCode = String(body.departmentCode || actor.department || "").trim();
  if (!deptCode) {
    return NextResponse.json({ success: false, error: "departmentCode is required" }, { status: 400 });
  }
  if (!isExecutive(actor) && !canManageDepartment(actor, deptCode)) {
    return NextResponse.json(
      { success: false, error: "Forbidden: you can only create missions for your own department." },
      { status: 403 }
    );
  }

  try {
    const id = `dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await sql`
      INSERT INTO strategy_department_missions (
        id, tenant_slug, mission_id, business_line_id, objective_id, milestone_id,
        department_code, department_name, mission_statement, department_head_id, department_head_name,
        proposal_status, quarterly_targets
      ) VALUES (
        ${id}, ${tenantSlug}, ${String(body.missionId || "")}, ${String(body.businessLineId || "")},
        ${String(body.objectiveId || "")}, ${String(body.milestoneId || "")},
        ${deptCode}, ${String(body.departmentName || deptCode)},
        ${String(body.missionStatement || "").trim()}, ${actor.id}, ${actor.name},
        ${String(body.proposalStatus || "submitted")}, ${JSON.stringify(body.quarterlyTargets || {})}::jsonb
      );
    `;

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "department_mission",
      entityId: id,
      action: "create",
      afterState: body,
    });

    return NextResponse.json({ success: true, id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create department mission" },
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

    if (action === "gm_review") {
      if (!isGM(actor) && !isMDOrAdmin(actor)) {
        return NextResponse.json({ success: false, error: "Only GM or MD can review department missions." }, { status: 403 });
      }
      await sql`
        UPDATE strategy_department_missions
        SET proposal_status = ${body.recommendChanges ? "changes_requested" : "gm_reviewed"},
            gm_reviewed_by = ${actor.id},
            gm_reviewed_at = NOW(),
            gm_review_notes = ${String(body.notes || "")},
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
    } else if (action === "md_approve") {
      if (!isMDOrAdmin(actor)) {
        return NextResponse.json({ success: false, error: "Only MD or Admin can grant final approval." }, { status: 403 });
      }
      await sql`
        UPDATE strategy_department_missions
        SET proposal_status = 'approved', approved_by = ${actor.id}, approved_at = NOW(), updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
    } else if (action === "update") {
      const existing = await sql`
        SELECT department_code FROM strategy_department_missions WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
      `;
      if (existing.length === 0) {
        return NextResponse.json({ success: false, error: "Department mission not found." }, { status: 404 });
      }
      if (!isExecutive(actor) && !canManageDepartment(actor, existing[0].department_code)) {
        return NextResponse.json({ success: false, error: "Forbidden for this department." }, { status: 403 });
      }
      await sql`
        UPDATE strategy_department_missions
        SET mission_statement = COALESCE(NULLIF(${String(body.missionStatement || "")}, ''), mission_statement),
            quarterly_targets = COALESCE(${body.quarterlyTargets ? JSON.stringify(body.quarterlyTargets) : null}::jsonb, quarterly_targets),
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
    } else {
      return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 });
    }

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "department_mission",
      entityId: id,
      action,
      afterState: body,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update department mission" },
      { status: 500 }
    );
  }
}
