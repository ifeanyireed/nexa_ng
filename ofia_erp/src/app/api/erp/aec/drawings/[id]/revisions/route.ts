import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { newAecId, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await resolveAecTenant(request, undefined, "aec_drawings");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { id } = await context.params;

  const rows = await sql`
    SELECT * FROM aec_drawing_revisions
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND drawing_id = ${id}
    ORDER BY created_at DESC;
  `;
  return NextResponse.json({ success: true, revisions: rows || [] });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_drawings");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const { id } = await context.params;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const revCode = String(body.revCode || "").trim().toUpperCase();
  const fileUrl = String(body.fileUrl || "").trim();
  if (!revCode || !fileUrl) {
    return NextResponse.json({ success: false, error: "revCode and fileUrl are required" }, { status: 400 });
  }

  const dwgRows = await sql`
    SELECT * FROM aec_drawings WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
  `;
  if (!dwgRows || dwgRows.length === 0) {
    return NextResponse.json({ success: false, error: "Drawing not found" }, { status: 404 });
  }
  const drawing = dwgRows[0];

  await sql`
    UPDATE aec_drawing_revisions
    SET is_latest = false
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND drawing_id = ${id};
  `;

  const qrToken = randomUUID().replace(/-/g, "");
  const [created] = await sql`
    INSERT INTO aec_drawing_revisions (
      id, tenant_slug, tenant_id, drawing_id, project_id, rev_code, file_url,
      file_type, file_size_bytes, uploaded_by, qr_token, is_latest, notes
    ) VALUES (
      ${newAecId("aec_rev")}, ${tenantSlug}, ${tenantSlug}, ${id}, ${drawing.project_id},
      ${revCode}, ${fileUrl}, ${String(body.fileType || "pdf")}, ${Number(body.fileSizeBytes || 0)},
      ${actor.name}, ${qrToken}, true, ${String(body.notes || "")}
    )
    RETURNING *;
  `;

  await sql`
    UPDATE aec_drawings
    SET current_revision = ${revCode},
        status = COALESCE(${body.status ?? null}, status),
        updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
  `;

  return NextResponse.json({ success: true, revision: created }, { status: 201 });
}
