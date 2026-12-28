import { NextResponse } from "next/server";
import { resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ qrToken: string }> }
) {
  const ctx = await resolveAecTenant(request, undefined, "aec_drawings");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { qrToken } = await context.params;

  const rows = await sql`
    SELECT r.*, d.drawing_no, d.title AS drawing_title, d.discipline, d.status AS drawing_status,
           d.current_revision, p.code AS project_code, p.title AS project_title
    FROM aec_drawing_revisions r
    INNER JOIN aec_drawings d ON d.id = r.drawing_id AND LOWER(d.tenant_slug) = LOWER(r.tenant_slug)
    INNER JOIN aec_projects p ON p.id = r.project_id AND LOWER(p.tenant_slug) = LOWER(r.tenant_slug)
    WHERE LOWER(r.tenant_slug) = ${tenantSlug} AND r.qr_token = ${qrToken}
    LIMIT 1;
  `;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, valid: false, error: "Drawing QR token not found" }, { status: 404 });
  }

  const row = rows[0];
  const isLatest = Boolean(row.is_latest);
  const drawingStatus = String(row.drawing_status || "wip");
  const isSafeForConstruction =
    isLatest && (drawingStatus === "afc" || drawingStatus === "as_built");

  return NextResponse.json({
    success: true,
    valid: true,
    isLatest,
    drawingStatus,
    isSafeForConstruction,
    drawingNo: row.drawing_no,
    drawingTitle: row.drawing_title,
    discipline: row.discipline,
    revCode: row.rev_code,
    currentRevision: row.current_revision,
    projectCode: row.project_code,
    projectTitle: row.project_title,
    approvedBy: row.approved_by || "",
    approvedAt: row.approved_at,
    issuedAt: row.created_at,
    fileUrl: row.file_url,
  });
}
