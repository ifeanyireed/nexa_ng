import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveVoiceTenant,
  resolveVoiceActor,
  canAccessVoiceSubModule,
  formatVoiceE164,
} from "@/lib/voice-db";

export const dynamic = "force-dynamic";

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
    FROM voice_dnc_optouts
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY created_at DESC;
  `;

  return NextResponse.json({
    success: true,
    optouts: (rows || []).map((r: any) => ({
      id: String(r.id),
      tenantSlug: String(r.tenant_slug),
      phoneNumber: String(r.phone_number),
      reason: String(r.reason || "caller_requested"),
      source: String(r.source || "manual"),
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
    })),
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
      { success: false, error: "Valid phoneNumber is required" },
      { status: 400 }
    );
  }

  const id = `vdnc_${randomUUID()}`;
  const [saved] = await sql`
    INSERT INTO voice_dnc_optouts (
      id, tenant_slug, phone_number, reason, source
    ) VALUES (
      ${id}, ${tenantSlug}, ${phoneNumber},
      ${String(body.reason || "caller_requested")},
      ${String(body.source || "manual")}
    )
    ON CONFLICT (LOWER(tenant_slug), phone_number)
    DO UPDATE SET
      reason = EXCLUDED.reason,
      source = EXCLUDED.source
    RETURNING *;
  `;

  return NextResponse.json({ success: true, optout: saved });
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
    DELETE FROM voice_dnc_optouts
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({ success: true });
}
