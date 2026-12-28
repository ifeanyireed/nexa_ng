import { NextResponse } from "next/server";
import { canPerformAecRole, newAecId, nextAecSequence, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();

  const rows = await sql`
    SELECT i.*, p.code AS project_code, p.title AS project_title
    FROM aec_instructions i
    LEFT JOIN aec_projects p ON p.id = i.project_id AND LOWER(p.tenant_slug) = LOWER(i.tenant_slug)
    WHERE LOWER(i.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR i.project_id = ${projectId})
    ORDER BY i.created_at DESC;
  `;
  return NextResponse.json({ success: true, instructions: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  if (!canPerformAecRole(actor, ["admin", "md", "general_manager", "manager"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions to issue AI/EI" }, { status: 403 });
  }

  const projectId = String(body.projectId || "").trim();
  const subject = String(body.subject || "").trim();
  if (!projectId || !subject) {
    return NextResponse.json({ success: false, error: "projectId and subject are required" }, { status: 400 });
  }

  const instType = String(body.instructionType || "AI").toUpperCase() === "EI" ? "EI" : "AI";
  const instructionNo = String(
    body.instructionNo || (await nextAecSequence(sql, tenantSlug, projectId, "inst", instType))
  );

  const [created] = await sql`
    INSERT INTO aec_instructions (
      id, tenant_slug, tenant_id, project_id, instruction_no, instruction_type,
      subject, description, cost_impact, time_impact_days, issued_by, issued_at, status
    ) VALUES (
      ${newAecId("aec_inst")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${instructionNo},
      ${instType}, ${subject}, ${String(body.description || "")},
      ${Number(body.costImpact || 0)}, ${Number(body.timeImpactDays || 0)},
      ${actor.name}, NOW(), 'issued'
    )
    RETURNING *;
  `;
  return NextResponse.json({ success: true, instruction: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const id = String(body.id || "").trim();
  if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

  const [updated] = await sql`
    UPDATE aec_instructions
    SET status = COALESCE(${body.status ?? null}, status),
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "Instruction not found" }, { status: 404 });
  return NextResponse.json({ success: true, instruction: updated });
}
