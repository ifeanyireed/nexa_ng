import { NextResponse } from "next/server";
import { newAecId, nextAecSequence, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();

  const rows = await sql`
    SELECT s.*, p.code AS project_code, p.title AS project_title
    FROM aec_snags s
    LEFT JOIN aec_projects p ON p.id = s.project_id AND LOWER(p.tenant_slug) = LOWER(s.tenant_slug)
    WHERE LOWER(s.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR s.project_id = ${projectId})
    ORDER BY s.created_at DESC;
  `;
  return NextResponse.json({ success: true, snags: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const projectId = String(body.projectId || "").trim();
  const location = String(body.location || "").trim();
  if (!projectId || !location) {
    return NextResponse.json({ success: false, error: "projectId and location are required" }, { status: 400 });
  }

  const snagNo = String(body.snagNo || (await nextAecSequence(sql, tenantSlug, projectId, "snag", "SNG")));

  const [created] = await sql`
    INSERT INTO aec_snags (
      id, tenant_slug, tenant_id, project_id, snag_no, location, discipline,
      severity, description, photo_before_url, contractor_name, due_date, status
    ) VALUES (
      ${newAecId("aec_sng")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${snagNo},
      ${location}, ${String(body.discipline || "architecture")},
      ${String(body.severity || "minor")}, ${String(body.description || "")},
      ${String(body.photoBeforeUrl || "")}, ${String(body.contractorName || "")},
      ${body.dueDate || null}, 'open'
    )
    RETURNING *;
  `;
  return NextResponse.json({ success: true, snag: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const id = String(body.id || "").trim();
  const status = String(body.status || "").trim();
  if (!id || !status) return NextResponse.json({ success: false, error: "id and status are required" }, { status: 400 });

  const [updated] = await sql`
    UPDATE aec_snags
    SET status = ${status},
        photo_after_url = COALESCE(${body.photoAfterUrl ?? null}, photo_after_url),
        verified_by = CASE WHEN ${status === "verified_closed"} THEN ${actor.name} ELSE verified_by END,
        verified_at = CASE WHEN ${status === "verified_closed"} THEN NOW() ELSE verified_at END,
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "Snag not found" }, { status: 404 });
  return NextResponse.json({ success: true, snag: updated });
}
