import { NextResponse } from "next/server";
import { canPerformAecRole, newAecId, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_utilization");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();
  const mine = url.searchParams.get("mine") === "true";

  const rows = await sql`
    SELECT t.*, p.code AS project_code, p.title AS project_title
    FROM aec_timesheets t
    LEFT JOIN aec_projects p ON p.id = t.project_id AND LOWER(p.tenant_slug) = LOWER(t.tenant_slug)
    WHERE LOWER(t.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR t.project_id = ${projectId})
      AND (${!mine} OR t.employee_id = ${actor.id})
    ORDER BY t.work_date DESC, t.created_at DESC
    LIMIT 200;
  `;

  return NextResponse.json({ success: true, timesheets: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_utilization");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const projectId = String(body.projectId || "").trim();
  const hours = Number(body.hours || 0);
  if (!projectId || hours <= 0) {
    return NextResponse.json({ success: false, error: "projectId and positive hours are required" }, { status: 400 });
  }

  const [created] = await sql`
    INSERT INTO aec_timesheets (
      id, tenant_slug, tenant_id, project_id, stage_id, employee_id, employee_name,
      discipline, work_date, hours, billable, cost_rate, billing_rate, description, status
    ) VALUES (
      ${newAecId("aec_ts")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${String(body.stageId || "")},
      ${String(body.employeeId || actor.id)}, ${String(body.employeeName || actor.name)},
      ${String(body.discipline || "architecture")}, ${String(body.workDate || new Date().toISOString().slice(0, 10))},
      ${hours}, ${body.billable !== false}, ${Number(body.costRate || 8500)},
      ${Number(body.billingRate || 18000)}, ${String(body.description || "")}, 'submitted'
    )
    RETURNING *;
  `;

  return NextResponse.json({ success: true, timesheet: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_utilization");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions to approve timesheets" }, { status: 403 });
  }

  const id = String(body.id || "").trim();
  const status = String(body.status || "").trim();
  if (!id || !status) return NextResponse.json({ success: false, error: "id and status are required" }, { status: 400 });

  const [updated] = await sql`
    UPDATE aec_timesheets
    SET status = ${status},
        approved_by = ${actor.name},
        approved_at = NOW(),
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "Timesheet not found" }, { status: 404 });
  return NextResponse.json({ success: true, timesheet: updated });
}
