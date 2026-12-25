import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveVoiceTenant,
  resolveVoiceActor,
  canAccessVoiceSubModule,
  VOICE_ROLES,
  VOICE_VERTICALS,
} from "@/lib/voice-db";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";

export const dynamic = "force-dynamic";

function parseJsonField<T>(val: unknown, fallback: T): T {
  if (val && typeof val === "object") return val as T;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {}
  }
  return fallback;
}

function applyVerticalGuardrails(vertical: string, rawGuardrails: Record<string, any>) {
  const g = { ...(rawGuardrails || {}) };
  if (vertical === "healthcare") {
    g.allowDiagnosis = false;
    g.allowPrescriptions = false;
    g.escalateUrgentClinical = true;
  } else if (vertical === "hospitality") {
    g.requireLiveAvailabilityCheck = true;
  } else if (vertical === "professional") {
    g.noLegalOrTaxAdvice = true;
  }
  return g;
}

function mapAgentRow(r: any) {
  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    name: String(r.name || ""),
    roleType: String(r.role_type || "receptionist"),
    vertical: String(r.vertical || "retail"),
    templateKey: String(r.template_key || ""),
    voiceId: String(r.voice_id || "en-NG-Standard-A"),
    language: String(r.language || "en-NG"),
    modelName: String(r.model_name || "gemini-2.0-flash"),
    systemPrompt: String(r.system_prompt || ""),
    greetingText: String(r.greeting_text || ""),
    disclosureText: String(r.disclosure_text || ""),
    operatingHours: parseJsonField<Record<string, any>>(r.operating_hours_json, {}),
    escalationPhone: String(r.escalation_phone || ""),
    escalationRole: String(r.escalation_role || "manager"),
    permittedTools: parseJsonField<string[]>(r.permitted_tools_json, []),
    guardrails: parseJsonField<Record<string, any>>(r.guardrails_json, {}),
    providerAgentId: String(r.provider_agent_id || ""),
    assignedDidNumber: String(r.assigned_did_number || ""),
    status: String(r.status || "active"),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

export async function GET(request: Request) {
  const tenantRes = await resolveVoiceTenant(request, undefined, "voice_agents");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug);
  if (!canAccessVoiceSubModule(actor, "voice_agents")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rows = await sql`
    SELECT *
    FROM voice_agents
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY created_at DESC;
  `;

  const subState = await getTenantSubscriptionState(tenantSlug);
  const maxVoiceAgents = subState.plan.quotas.voiceQuotas?.maxVoiceAgents ?? 2;

  return NextResponse.json({
    success: true,
    agents: (rows || []).map(mapAgentRow),
    quota: {
      used: (rows || []).length,
      limit: maxVoiceAgents,
    },
  });
}

export async function POST(request: Request) {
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

  const name = String(body.name || "").trim();
  if (!name) {
    return NextResponse.json({ success: false, error: "Agent name is required" }, { status: 400 });
  }

  const rawRole = String(body.roleType || "receptionist").toLowerCase().trim();
  const roleType = (VOICE_ROLES as readonly string[]).includes(rawRole)
    ? rawRole
    : "receptionist";

  const rawVert = String(body.vertical || "retail").toLowerCase().trim();
  const vertical = (VOICE_VERTICALS as readonly string[]).includes(rawVert)
    ? rawVert
    : "retail";

  const subState = await getTenantSubscriptionState(tenantSlug);
  const maxVoiceAgents = subState.plan.quotas.voiceQuotas?.maxVoiceAgents ?? 2;

  const [countRow] = await sql`
    SELECT COUNT(*)::int AS cnt
    FROM voice_agents
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;
  const usedCount = Number(countRow?.cnt || 0);
  if (usedCount >= maxVoiceAgents) {
    return NextResponse.json(
      {
        success: false,
        code: "QUOTA_EXCEEDED",
        error: `AI Employee limit reached for your ${subState.plan.name} plan (${usedCount}/${maxVoiceAgents}). Upgrade your plan to deploy more AI Employees.`,
      },
      { status: 402 }
    );
  }

  const guardrails = applyVerticalGuardrails(
    vertical,
    body.guardrails && typeof body.guardrails === "object" ? body.guardrails : {}
  );
  const permittedTools = Array.isArray(body.permittedTools) ? body.permittedTools : [];
  const operatingHours =
    body.operatingHours && typeof body.operatingHours === "object"
      ? body.operatingHours
      : { timezone: "Africa/Lagos", start: "08:00", end: "18:00", days: [1, 2, 3, 4, 5, 6] };

  const id = `vagent_${randomUUID()}`;
  const [created] = await sql`
    INSERT INTO voice_agents (
      id, tenant_slug, tenant_id, name, role_type, vertical, template_key,
      voice_id, language, model_name, system_prompt, greeting_text, disclosure_text,
      operating_hours_json, escalation_phone, escalation_role, permitted_tools_json,
      guardrails_json, provider_agent_id, assigned_did_number, status
    ) VALUES (
      ${id}, ${tenantSlug}, ${subState.tenantId || ""}, ${name}, ${roleType}, ${vertical},
      ${String(body.templateKey || `${vertical}_${roleType}`)},
      ${String(body.voiceId || "en-NG-Standard-A")},
      ${String(body.language || "en-NG")},
      ${String(body.modelName || "gemini-2.0-flash")},
      ${String(body.systemPrompt || "")},
      ${String(body.greetingText || `Hello, thank you for calling. I am ${name}, how may I assist you today?`)},
      ${String(body.disclosureText || "Hello, I am an automated AI assistant calling on behalf of this business.")},
      ${JSON.stringify(operatingHours)}::jsonb,
      ${String(body.escalationPhone || "")},
      ${String(body.escalationRole || "manager")},
      ${JSON.stringify(permittedTools)}::jsonb,
      ${JSON.stringify(guardrails)}::jsonb,
      ${String(body.providerAgentId || "")},
      ${String(body.assignedDidNumber || "")},
      ${String(body.status || "active")}
    )
    RETURNING *;
  `;

  return NextResponse.json({
    success: true,
    agent: mapAgentRow(created),
  });
}
