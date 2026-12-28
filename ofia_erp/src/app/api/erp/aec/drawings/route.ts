import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { canPerformAecRole, newAecId, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_drawings");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();
  const discipline = (url.searchParams.get("discipline") || "").trim();
  const status = (url.searchParams.get("status") || "").trim();

  const rows = await sql`
    SELECT d.*, p.code AS project_code, p.title AS project_title,
           r.file_url AS latest_file_url, r.qr_token AS latest_qr_token, r.created_at AS latest_uploaded_at
    FROM aec_drawings d
    LEFT JOIN aec_projects p ON p.id = d.project_id AND LOWER(p.tenant_slug) = LOWER(d.tenant_slug)
    LEFT JOIN aec_drawing_revisions r ON r.drawing_id = d.id AND r.is_latest = true AND LOWER(r.tenant_slug) = LOWER(d.tenant_slug)
    WHERE LOWER(d.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR d.project_id = ${projectId})
      AND (${discipline === ""} OR d.discipline = ${discipline})
      AND (${status === ""} OR d.status = ${status})
    ORDER BY d.updated_at DESC;
  `;

  return NextResponse.json({ success: true, drawings: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_drawings");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const projectId = String(body.projectId || "").trim();
  const drawingNo = String(body.drawingNo || "").trim().toUpperCase();
  const title = String(body.title || "").trim();
  if (!projectId || !drawingNo || !title) {
    return NextResponse.json({ success: false, error: "projectId, drawingNo, and title are required" }, { status: 400 });
  }

  const drawingId = newAecId("aec_dwg");
  const revCode = String(body.revCode || "P01").trim().toUpperCase();

  const [created] = await sql`
    INSERT INTO aec_drawings (
      id, tenant_slug, tenant_id, project_id, stage_id, drawing_no, title,
      discipline, scale, paper_size, current_revision, status
    ) VALUES (
      ${drawingId}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${String(body.stageId || "")},
      ${drawingNo}, ${title}, ${String(body.discipline || "architecture")},
      ${String(body.scale || "1:100")}, ${String(body.paperSize || "A1")},
      ${revCode}, ${String(body.status || "wip")}
    )
    RETURNING *;
  `;

  if (body.fileUrl) {
    const qrToken = randomUUID().replace(/-/g, "");
    await sql`
      INSERT INTO aec_drawing_revisions (
        id, tenant_slug, tenant_id, drawing_id, project_id, rev_code, file_url,
        file_type, uploaded_by, qr_token, is_latest, notes
      ) VALUES (
        ${newAecId("aec_rev")}, ${tenantSlug}, ${tenantSlug}, ${drawingId}, ${projectId},
        ${revCode}, ${String(body.fileUrl)}, ${String(body.fileType || "pdf")},
        ${actor.name}, ${qrToken}, true, ${String(body.notes || "Initial issue")}
      );
    `;
  }

  return NextResponse.json({ success: true, drawing: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_drawings");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const id = String(body.id || "").trim();
  const status = String(body.status || "").trim();
  if (!id || !status) return NextResponse.json({ success: false, error: "id and status are required" }, { status: 400 });

  if ((status === "afc" || status === "as_built") && !canPerformAecRole(actor, ["admin", "md", "general_manager", "manager", "client"])) {
    return NextResponse.json({ success: false, error: "Insufficient permissions to issue AFC/As-Built status" }, { status: 403 });
  }

  const [updated] = await sql`
    UPDATE aec_drawings
    SET status = ${status}, updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "Drawing not found" }, { status: 404 });

  if (status === "afc") {
    await sql`
      UPDATE aec_drawing_revisions
      SET approved_by = ${actor.name}, approved_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND drawing_id = ${id} AND is_latest = true;
    `;
  }

  return NextResponse.json({ success: true, drawing: updated });
}
