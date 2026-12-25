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

  const tenantRes = await resolveVoiceTenant(request, body, "voice_agents");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug, body);
  if (!canAccessVoiceSubModule(actor, "voice_agents")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const existing = await sql`
    SELECT vertical
    FROM voice_agents
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;
  if (!existing || existing.length === 0) {
    return NextResponse.json({ success: false, error: "Agent not found" }, { status: 404 });
  }

  let guardrailsJson: string | null = null;
  if (body.guardrails && typeof body.guardrails === "object") {
    const g = { ...body.guardrails };
    if (String(existing[0].vertical) === "healthcare") {
      g.allowDiagnosis = false;
      g.allowPrescriptions = false;
      g.escalateUrgentClinical = true;
    }
    guardrailsJson = JSON.stringify(g);
  }

  const toolsJson = Array.isArray(body.permittedTools) ? JSON.stringify(body.permittedTools) : null;
  const hoursJson =
    body.operatingHours && typeof body.operatingHours === "object"
      ? JSON.stringify(body.operatingHours)
      : null;

  const [updated] = await sql`
    UPDATE voice_agents
    SET
      name = COALESCE(${body.name ?? null}, name),
      voice_id = COALESCE(${body.voiceId ?? null}, voice_id),
      language = COALESCE(${body.language ?? null}, language),
      model_name = COALESCE(${body.modelName ?? null}, model_name),
      system_prompt = COALESCE(${body.systemPrompt ?? null}, system_prompt),
      greeting_text = COALESCE(${body.greetingText ?? null}, greeting_text),
      disclosure_text = COALESCE(${body.disclosureText ?? null}, disclosure_text),
      operating_hours_json = COALESCE(${hoursJson}::jsonb, operating_hours_json),
      escalation_phone = COALESCE(${body.escalationPhone ?? null}, escalation_phone),
      escalation_role = COALESCE(${body.escalationRole ?? null}, escalation_role),
      permitted_tools_json = COALESCE(${toolsJson}::jsonb, permitted_tools_json),
      guardrails_json = COALESCE(${guardrailsJson}::jsonb, guardrails_json),
      provider_agent_id = COALESCE(${body.providerAgentId ?? null}, provider_agent_id),
      assigned_did_number = COALESCE(${body.assignedDidNumber ?? null}, assigned_did_number),
      status = COALESCE(${body.status ?? null}, status),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  return NextResponse.json({ success: true, agent: updated });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveVoiceTenant(request, undefined, "voice_agents");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug);
  if (!canAccessVoiceSubModule(actor, "voice_agents")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  await sql`
    UPDATE voice_phone_numbers
    SET assigned_agent_id = '', updated_at = NOW()
    WHERE assigned_agent_id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  await sql`
    DELETE FROM voice_agents
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({ success: true });
}
