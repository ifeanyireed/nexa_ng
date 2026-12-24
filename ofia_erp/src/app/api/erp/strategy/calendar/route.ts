import { NextResponse } from "next/server";
import {
  canManageDepartment,
  fetchHrSchedulingOverlay,
  isExecutive,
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
    const url = new URL(request.url);
    const year = Number(url.searchParams.get("year") || new Date().getFullYear());
    const [milestones, campaignMilestones, hrOverlay] = await Promise.all([
      sql`
        SELECT * FROM strategy_milestones
        WHERE LOWER(tenant_slug) = ${tenantSlug}
        ORDER BY start_date ASC, due_date ASC;
      `,
      sql`
        SELECT * FROM strategy_campaign_milestones
        WHERE LOWER(tenant_slug) = ${tenantSlug}
        ORDER BY due_date ASC NULLS LAST;
      `,
      fetchHrSchedulingOverlay(sql, tenantSlug, year),
    ]);

    const byId = new Map<string, any>(milestones.map((m: any) => [m.id, m]));
    const dependencyWarnings: any[] = [];
    const conflictAlerts: any[] = [];

    // Detect predecessor dependency warnings
    for (const m of milestones) {
      if (m.predecessor_milestone_id && byId.has(m.predecessor_milestone_id)) {
        const pred = byId.get(m.predecessor_milestone_id);
        if (String(pred.due_date) > String(m.start_date) || pred.status === "overdue" || pred.status === "blocked") {
          dependencyWarnings.push({
            milestoneId: m.id,
            title: m.title,
            predecessorTitle: pred.title,
            reason:
              pred.status === "blocked" || pred.status === "overdue"
                ? `Predecessor "${pred.title}" is ${pred.status}`
                : `Predecessor due date (${String(pred.due_date).slice(0, 10)}) is after start date (${String(m.start_date).slice(0, 10)})`,
          });
        }
      }
    }

    // Detect same-date critical/launch conflicts within same department
    const dateDeptBuckets = new Map<string, any[]>();
    for (const m of milestones) {
      const key = `${String(m.due_date).slice(0, 10)}::${m.department_code || "COMPANY"}`;
      const arr = dateDeptBuckets.get(key) || [];
      arr.push(m);
      dateDeptBuckets.set(key, arr);
    }
    for (const [key, list] of dateDeptBuckets.entries()) {
      if (list.length > 1) {
        const [date, dept] = key.split("::");
        conflictAlerts.push({
          date,
          departmentCode: dept,
          count: list.length,
          titles: list.map((x) => x.title),
        });
      }
    }

    return NextResponse.json({
      success: true,
      milestones,
      campaignMilestones,
      hrOverlay,
      dependencyWarnings,
      conflictAlerts,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load mission calendar" },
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

  const deptCode = String(body.departmentCode || "");
  if (!isExecutive(actor) && !canManageDepartment(actor, deptCode)) {
    return NextResponse.json(
      { success: false, error: "You can only create calendar milestones for your authorized department." },
      { status: 403 }
    );
  }

  try {
    const id = `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await sql`
      INSERT INTO strategy_milestones (
        id, tenant_slug, mission_id, business_line_id, department_code, category,
        title, description, start_date, due_date, predecessor_milestone_id, owner_id, status, subtasks
      ) VALUES (
        ${id}, ${tenantSlug}, ${String(body.missionId || "")}, ${String(body.businessLineId || "")},
        ${deptCode}, ${String(body.category || "quarterly_milestone")},
        ${String(body.title || "").trim()}, ${String(body.description || "")},
        ${String(body.startDate || body.dueDate)}, ${String(body.dueDate)},
        ${String(body.predecessorMilestoneId || "")}, ${String(body.ownerId || actor.id)},
        ${String(body.status || "planned")},
        ${JSON.stringify(Array.isArray(body.subtasks) ? body.subtasks : [])}::jsonb
      );
    `;

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "milestone",
      entityId: id,
      action: "create",
      afterState: body,
    });

    return NextResponse.json({ success: true, id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create milestone" },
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
    const existing = await sql`
      SELECT * FROM strategy_milestones WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
    `;
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Milestone not found" }, { status: 404 });
    }
    const ms = existing[0];
    if (!isExecutive(actor) && !canManageDepartment(actor, ms.department_code)) {
      return NextResponse.json(
        { success: false, error: "Forbidden: cannot edit milestones outside your department." },
        { status: 403 }
      );
    }

    const nextSubtasks = Array.isArray(body.subtasks) ? body.subtasks : (ms.subtasks || []);
    await sql`
      UPDATE strategy_milestones
      SET status = ${String(body.status || ms.status)},
          start_date = ${String(body.startDate || ms.start_date)},
          due_date = ${String(body.dueDate || ms.due_date)},
          title = ${String(body.title || ms.title)},
          subtasks = ${JSON.stringify(nextSubtasks)}::jsonb,
          updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "milestone",
      entityId: id,
      action: body.startDate || body.dueDate ? "reschedule" : "update",
      beforeState: ms,
      afterState: body,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update milestone" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id") || "";
    if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

    const existing = await sql`
      SELECT * FROM strategy_milestones WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
    `;
    if (existing.length === 0) {
      return NextResponse.json({ success: false, error: "Milestone not found" }, { status: 404 });
    }
    if (!isExecutive(actor) && !canManageDepartment(actor, existing[0].department_code)) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    await sql`DELETE FROM strategy_milestones WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Failed to delete milestone" }, { status: 500 });
  }
}
