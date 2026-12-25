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

  const tenantRes = await resolveVoiceTenant(request, body, "voice_workflows");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug, body);
  if (!canAccessVoiceSubModule(actor, "voice_workflows")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const configJson =
    body.config && typeof body.config === "object" ? JSON.stringify(body.config) : null;

  const [updated] = await sql`
    UPDATE voice_workflows
    SET
      name = COALESCE(${body.name ?? null}, name),
      trigger_event = COALESCE(${body.triggerEvent ?? null}, trigger_event),
      action_type = COALESCE(${body.actionType ?? null}, action_type),
      config_json = COALESCE(${configJson}::jsonb, config_json),
      is_active = COALESCE(${body.isActive ?? null}, is_active),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  if (!updated) {
    return NextResponse.json({ success: false, error: "Workflow not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, workflow: updated });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveVoiceTenant(request, undefined, "voice_workflows");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug);
  if (!canAccessVoiceSubModule(actor, "voice_workflows")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  await sql`
    DELETE FROM voice_workflows
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({ success: true });
}
