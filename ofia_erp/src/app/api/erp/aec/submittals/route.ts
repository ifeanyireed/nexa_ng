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
    FROM aec_submittals s
    LEFT JOIN aec_projects p ON p.id = s.project_id AND LOWER(p.tenant_slug) = LOWER(s.tenant_slug)
    WHERE LOWER(s.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR s.project_id = ${projectId})
    ORDER BY s.created_at DESC;
  `;
  return NextResponse.json({ success: true, submittals: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const projectId = String(body.projectId || "").trim();
  const title = String(body.title || "").trim();
  if (!projectId || !title) {
    return NextResponse.json({ success: false, error: "projectId and title are required" }, { status: 400 });
  }

  const submittalNo = String(
    body.submittalNo || (await nextAecSequence(sql, tenantSlug, projectId, "sub", "SUB"))
  );

  const [created] = await sql`
    INSERT INTO aec_submittals (
      id, tenant_slug, tenant_id, project_id, submittal_no, discipline, category,
      title, contractor_name, spec_ref, attachment_urls, review_action
    ) VALUES (
      ${newAecId("aec_sub")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${submittalNo},
      ${String(body.discipline || "architecture")}, ${String(body.category || "shop_drawing")},
      ${title}, ${String(body.contractorName || "")}, ${String(body.specRef || "")},
      ${JSON.stringify(Array.isArray(body.attachmentUrls) ? body.attachmentUrls : [])}::jsonb,
      'pending'
    )
    RETURNING *;
  `;
  return NextResponse.json({ success: true, submittal: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const id = String(body.id || "").trim();
  const reviewAction = String(body.reviewAction || "").trim();
  if (!id || !reviewAction) {
    return NextResponse.json({ success: false, error: "id and reviewAction are required" }, { status: 400 });
  }

  const [updated] = await sql`
    UPDATE aec_submittals
    SET review_action = ${reviewAction},
        reviewer_notes = COALESCE(${body.reviewerNotes ?? null}, reviewer_notes),
        reviewed_by = ${actor.name},
        reviewed_at = NOW(),
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "Submittal not found" }, { status: 404 });
  return NextResponse.json({ success: true, submittal: updated });
}
