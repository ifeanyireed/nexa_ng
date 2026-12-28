import { NextResponse } from "next/server";
import { newAecId, nextAecSequence, resolveAecActor, resolveAecTenant } from "@/lib/aec-db";
import { sendMassEmailToRecipients } from "@/lib/email-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAecTenant(request, undefined, "aec_drawings");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const url = new URL(request.url);
  const projectId = (url.searchParams.get("projectId") || "").trim();

  const rows = await sql`
    SELECT t.*, p.code AS project_code, p.title AS project_title
    FROM aec_transmittals t
    LEFT JOIN aec_projects p ON p.id = t.project_id AND LOWER(p.tenant_slug) = LOWER(t.tenant_slug)
    WHERE LOWER(t.tenant_slug) = ${tenantSlug}
      AND (${projectId === ""} OR t.project_id = ${projectId})
    ORDER BY t.sent_at DESC;
  `;
  return NextResponse.json({ success: true, transmittals: rows || [] });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_drawings");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const actor = await resolveAecActor(request, sql, tenantSlug);
  const projectId = String(body.projectId || "").trim();
  const recipientName = String(body.recipientName || "").trim();
  const recipientEmail = String(body.recipientEmail || "").trim();
  if (!projectId || !recipientName || !recipientEmail) {
    return NextResponse.json(
      { success: false, error: "projectId, recipientName, and recipientEmail are required" },
      { status: 400 }
    );
  }

  const transmittalNo = String(
    body.transmittalNo || (await nextAecSequence(sql, tenantSlug, projectId, "tr", "TR"))
  );
  const drawingRevisionIds = Array.isArray(body.drawingRevisionIds) ? body.drawingRevisionIds : [];

  const [created] = await sql`
    INSERT INTO aec_transmittals (
      id, tenant_slug, tenant_id, project_id, transmittal_no, recipient_name,
      recipient_email, recipient_role, purpose, drawing_revision_ids, sent_by
    ) VALUES (
      ${newAecId("aec_tr")}, ${tenantSlug}, ${tenantSlug}, ${projectId}, ${transmittalNo},
      ${recipientName}, ${recipientEmail}, ${String(body.recipientRole || "client")},
      ${String(body.purpose || "for_approval")}, ${JSON.stringify(drawingRevisionIds)}::jsonb,
      ${actor.name}
    )
    RETURNING *;
  `;

  try {
    await sendMassEmailToRecipients({
      tenantSlug,
      recipients: [{ email: recipientEmail, name: recipientName }],
      subject: `Drawing Transmittal ${transmittalNo} (${String(body.purpose || "for_approval").replace(/_/g, " ").toUpperCase()})`,
      messageHtml: `<p>Dear ${recipientName},</p><p>Please find Drawing Transmittal <strong>${transmittalNo}</strong> issued by ${actor.name} (${drawingRevisionIds.length} drawing revision(s)).</p>`,
    });
  } catch {}

  return NextResponse.json({ success: true, transmittal: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAecTenant(request, body, "aec_drawings");
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  const id = String(body.id || "").trim();
  if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

  const [updated] = await sql`
    UPDATE aec_transmittals
    SET acknowledged_at = NOW(),
        acknowledged_by = ${String(body.acknowledgedBy || "Recipient")}
    WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id}
    RETURNING *;
  `;
  if (!updated) return NextResponse.json({ success: false, error: "Transmittal not found" }, { status: 404 });
  return NextResponse.json({ success: true, transmittal: updated });
}
