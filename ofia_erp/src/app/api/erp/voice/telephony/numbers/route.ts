import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveVoiceTenant,
  resolveVoiceActor,
  canAccessVoiceSubModule,
  formatVoiceE164,
} from "@/lib/voice-db";

export const dynamic = "force-dynamic";

function mapNumberRow(r: any) {
  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    phoneNumber: String(r.phone_number),
    provider: String(r.provider || "VOICEBIP"),
    assignedAgentId: String(r.assigned_agent_id || ""),
    direction: String(r.direction || "both"),
    monthlyCostNgn: Number(r.monthly_cost_ngn || 0),
    status: String(r.status || "active"),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

export async function GET(request: Request) {
  const tenantRes = await resolveVoiceTenant(request, undefined, "voice_telephony");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug);
  if (!canAccessVoiceSubModule(actor, "voice_telephony")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rows = await sql`
    SELECT *
    FROM voice_phone_numbers
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY created_at DESC;
  `;

  return NextResponse.json({
    success: true,
    numbers: (rows || []).map(mapNumberRow),
  });
}

export async function POST(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveVoiceTenant(request, body, "voice_telephony");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug, body);
  if (!canAccessVoiceSubModule(actor, "voice_telephony")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const phoneNumber = formatVoiceE164(String(body.phoneNumber || ""));
  if (!phoneNumber || phoneNumber.length < 10) {
    return NextResponse.json(
      { success: false, error: "Valid E.164 phoneNumber is required (e.g. +234803...)" },
      { status: 400 }
    );
  }

  const assignedAgentId = String(body.assignedAgentId || "").trim();
  const id = `vdid_${randomUUID()}`;

  const [saved] = await sql`
    INSERT INTO voice_phone_numbers (
      id, tenant_slug, phone_number, provider, assigned_agent_id, direction, monthly_cost_ngn, status
    ) VALUES (
      ${id}, ${tenantSlug}, ${phoneNumber},
      'VOICEBIP',
      ${assignedAgentId},
      ${String(body.direction || "both")},
      ${Number(body.monthlyCostNgn || 0)},
      'active'
    )
    ON CONFLICT (LOWER(tenant_slug), phone_number)
    DO UPDATE SET
      provider = EXCLUDED.provider,
      assigned_agent_id = EXCLUDED.assigned_agent_id,
      direction = EXCLUDED.direction,
      monthly_cost_ngn = EXCLUDED.monthly_cost_ngn,
      updated_at = NOW()
    RETURNING *;
  `;

  if (assignedAgentId) {
    await sql`
      UPDATE voice_agents
      SET assigned_did_number = ${phoneNumber}, updated_at = NOW()
      WHERE id = ${assignedAgentId}
        AND LOWER(tenant_slug) = ${tenantSlug};
    `;
  }

  return NextResponse.json({ success: true, number: mapNumberRow(saved) });
}

export async function DELETE(request: Request) {
  const tenantRes = await resolveVoiceTenant(request, undefined, "voice_telephony");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveVoiceActor(request, sql, tenantSlug);
  if (!canAccessVoiceSubModule(actor, "voice_telephony")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const id = (url.searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json({ success: false, error: "id parameter is required" }, { status: 400 });
  }

  await sql`
    DELETE FROM voice_phone_numbers
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({ success: true });
}
