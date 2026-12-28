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
    SELECT r.*, p.code AS project_code, p.title AS project_title
    FROM aec_rfis r
    LEFT JOIN aec_projects p ON p.id = r.project_id AND LOWER(p.tenant_slug) = LOWER(r.tenant_slug)
    WHERE LOWER(r.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR r.project_id = ${projectId})
    ORDER BY r.created_at DESC;
  `;
  return NextResponse.json({ success: true, rfis: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const projectId = String(body.projectId || "").trim();
  const subject = String(body.subject || "").trim();
  const question = String(body.question || "").trim();
  if (!projectId || !subject || !question) {
    return NextResponse.json({ success: false, error: "projectId, subject, and question are required" }, { status: 400 });
  }

  const rfiNo = String(body.rfiNo || (await nextAecSequence(sql, tenantSlug, projectId, "rfi", "RFI")));

  const [created] = await sql`
    INSERT INTO aec_rfis (
      id, tenant_slug, tenant_id, project_id, rfi_no, discipline, subject, question,
      raised_by_name, raised_by_type, assigned_to, due_date, status
    ) VALUES (
      ${newAecId("aec_rfi")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${rfiNo},
      ${String(body.discipline || "architecture")}, ${subject}, ${question},
      ${String(body.raisedByName || actor.name)}, ${String(body.raisedByType || "internal")},
      ${String(body.assignedTo || "")}, ${body.dueDate || null}, 'open'
    )
    RETURNING *;
  `;
  return NextResponse.json({ success: true, rfi: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_site");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const id = String(body.id || "").trim();
  if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

  const status = body.status ? String(body.status) : body.response ? "answered" : null;
  const [updated] = await sql`
    UPDATE aec_rfis
    SET response = COALESCE(${body.response ?? null}, response),
        status = COALESCE(${status}, status),
        closed_at = CASE WHEN ${status === "closed"} THEN NOW() ELSE closed_at END,
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "RFI not found" }, { status: 404 });
  return NextResponse.json({ success: true, rfi: updated });
}
