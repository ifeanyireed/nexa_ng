import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveVoiceTenant,
  resolveVoiceActor,
  canAccessVoiceSubModule,
} from "@/lib/voice-db";

export const dynamic = "force-dynamic";

function mapWorkflowRow(r: any) {
  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    agentId: String(r.agent_id || ""),
    name: String(r.name || ""),
    triggerEvent: String(r.trigger_event || ""),
    actionType: String(r.action_type || ""),
    config: r.config_json && typeof r.config_json === "object" ? r.config_json : {},
    executionCount: Number(r.execution_count || 0),
    isActive: Boolean(r.is_active),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

export async function GET(request: Request) {
  const tenantRes = await resolveVoiceTenant(request, undefined, "voice_workflows");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug);
  if (!canAccessVoiceSubModule(actor, "voice_workflows")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rows = await sql`
    SELECT *
    FROM voice_workflows
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY created_at DESC;
  `;

  return NextResponse.json({
    success: true,
    workflows: (rows || []).map(mapWorkflowRow),
  });
}

export async function POST(request: Request) {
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

  const name = String(body.name || "").trim();
  const triggerEvent = String(body.triggerEvent || "inbound_call").trim();
  const actionType = String(body.actionType || "create_crm_lead").trim();

  if (!name) {
    return NextResponse.json({ success: false, error: "Workflow name is required" }, { status: 400 });
  }

  const id = `vwf_${randomUUID()}`;
  const config = body.config && typeof body.config === "object" ? body.config : {};

  const [created] = await sql`
    INSERT INTO voice_workflows (
      id, tenant_slug, agent_id, name, trigger_event, action_type, config_json, is_active
    ) VALUES (
      ${id}, ${tenantSlug}, ${String(body.agentId || "")}, ${name},
      ${triggerEvent}, ${actionType}, ${JSON.stringify(config)}::jsonb,
      ${body.isActive !== false}
    )
    RETURNING *;
  `;

  return NextResponse.json({ success: true, workflow: mapWorkflowRow(created) });
}
