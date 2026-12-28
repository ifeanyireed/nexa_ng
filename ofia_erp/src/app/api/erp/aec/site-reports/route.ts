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
    FROM aec_site_reports s
    LEFT JOIN aec_projects p ON p.id = s.project_id AND LOWER(p.tenant_slug) = LOWER(s.tenant_slug)
    WHERE LOWER(s.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR s.project_id = ${projectId})
    ORDER BY s.visit_date DESC, s.created_at DESC;
  `;
  return NextResponse.json({ success: true, reports: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const projectId = String(body.projectId || "").trim();
  const summary = String(body.summary || "").trim();
  if (!projectId || !summary) {
    return NextResponse.json({ success: false, error: "projectId and summary are required" }, { status: 400 });
  }

  const reportNo = String(
    body.reportNo || (await nextAecSequence(sql, tenantSlug, projectId, "site", "SR"))
  );

  const [created] = await sql`
    INSERT INTO aec_site_reports (
      id, tenant_slug, tenant_id, project_id, report_no, visit_date, weather,
      workforce_count, summary, observations, photo_urls, ncn_flags, site_lat, site_lng, prepared_by
    ) VALUES (
      ${newAecId("aec_sr")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${reportNo},
      ${String(body.visitDate || new Date().toISOString().slice(0, 10))},
      ${String(body.weather || "Clear")}, ${Number(body.workforceCount || 0)},
      ${summary}, ${String(body.observations || "")},
      ${JSON.stringify(Array.isArray(body.photoUrls) ? body.photoUrls : [])}::jsonb,
      ${JSON.stringify(Array.isArray(body.ncnFlags) ? body.ncnFlags : [])}::jsonb,
      ${body.siteLat !== undefined ? Number(body.siteLat) : null},
      ${body.siteLng !== undefined ? Number(body.siteLng) : null},
      ${actor.name}
    )
    RETURNING *;
  `;
  return NextResponse.json({ success: true, report: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const id = String(body.id || "").trim();
  if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

  const [updated] = await sql`
    UPDATE aec_site_reports
    SET sent_to_client_at = CASE WHEN ${Boolean(body.markSent)} THEN NOW() ELSE sent_to_client_at END,
        observations = COALESCE(${body.observations ?? null}, observations),
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "Site report not found" }, { status: 404 });
  return NextResponse.json({ success: true, report: updated });
}
