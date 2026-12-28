import { NextResponse } from "next/server";
import { canPerformAecRole, newAecId, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAecTenant(request, undefined, "aec_projects");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { id } = await context.params;

  const rows = await sql`
    SELECT * FROM aec_project_stages
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${id}
    ORDER BY sort_order ASC;
  `;
  return NextResponse.json({ success: true, stages: rows || [] });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_projects");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { id } = await context.params;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions" }, { status: 403 });
  }

  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ success: false, error: "Stage name is required" }, { status: 400 });

  const [created] = await sql`
    INSERT INTO aec_project_stages (
      id, tenant_slug, tenant_id, project_id, template_code, sort_order, name, weight_pct, fee_amount, budgeted_hours, due_date, notes
    ) VALUES (
      ${newAecId("aec_stg")}, ${tenantSlug}, ${tenantSlug}, ${id},
      ${String(body.templateCode || "CUSTOM")}, ${Number(body.sortOrder || 99)},
      ${name}, ${Number(body.weightPct || 0)}, ${Number(body.feeAmount || 0)},
      ${Number(body.budgetedHours || 0)}, ${body.dueDate || null}, ${String(body.notes || "")}
    )
    RETURNING *;
  `;
  return NextResponse.json({ success: true, stage: created }, { status: 201 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_projects");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { id } = await context.params;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const stageId = String(body.stageId || "").trim();
  if (!stageId) return NextResponse.json({ success: false, error: "stageId is required" }, { status: 400 });

  const signoffStatus = body.signoffStatus ? String(body.signoffStatus) : null;
  if (signoffStatus === "approved" && !canPerformAecRole(actor, ["admin", "md", "general_manager", "manager", "client"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions to approve stage" }, { status: 403 });
  }

  const [updated] = await sql`
    UPDATE aec_project_stages
    SET signoff_status = COALESCE(${signoffStatus}, signoff_status),
        signed_by = CASE WHEN ${signoffStatus === "approved"} THEN ${actor.name} ELSE signed_by END,
        signed_at = CASE WHEN ${signoffStatus === "approved"} THEN NOW() ELSE signed_at END,
        budgeted_hours = COALESCE(${body.budgetedHours !== undefined ? Number(body.budgetedHours) : null}, budgeted_hours),
        notes = COALESCE(${body.notes ?? null}, notes),
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${id} AND id = ${stageId}
    RETURNING *;
  `;

  if (!updated) return NextResponse.json({ success: false, error: "Stage not found" }, { status: 404 });

  if (signoffStatus === "approved") {
    await sql`
      UPDATE aec_projects SET current_stage = ${updated.template_code}, updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;
  }

  return NextResponse.json({ success: true, stage: updated });
}
