import { NextResponse } from "next/server";
import {
  resolveVoiceTenant,
  resolveVoiceActor,
  canAccessVoiceSubModule,
} from "@/lib/voice-db";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveVoiceTenant(request, body, "voice_knowledge");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug, body);
  if (!canAccessVoiceSubModule(actor, "voice_knowledge")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const [updated] = await sql`
    UPDATE voice_knowledge_sources
    SET
      title = COALESCE(${body.title ?? null}, title),
      content_text = COALESCE(${body.contentText ?? null}, content_text),
      document_url = COALESCE(${body.documentUrl ?? null}, document_url),
      agent_id = COALESCE(${body.agentId ?? null}, agent_id),
      is_active = COALESCE(${body.isActive ?? null}, is_active),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  if (!updated) {
    return NextResponse.json({ success: false, error: "Knowledge source not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, source: updated });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveVoiceTenant(request, undefined, "voice_knowledge");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug);
  if (!canAccessVoiceSubModule(actor, "voice_knowledge")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  await sql`
    DELETE FROM voice_knowledge_sources
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({ success: true });
}
