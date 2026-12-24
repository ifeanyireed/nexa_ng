import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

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

  const tenantRes = await resolveSocialTenant(request, body, "social_listening");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_listening")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (body.entity === "mention") {
    const updated = await sql`
      UPDATE social_mentions
      SET
        status = COALESCE(${body.status ?? null}, status),
        sentiment = COALESCE(${body.sentiment ?? null}, sentiment),
        updated_at = NOW()
      WHERE id = ${id}
        AND LOWER(tenant_slug) = ${tenantSlug}
      RETURNING *;
    `;
    if (!updated || updated.length === 0) {
      return NextResponse.json({ success: false, error: "Mention not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, mention: updated[0] });
  }

  const queryTermsJson = Array.isArray(body.queryTerms)
    ? JSON.stringify(body.queryTerms.map((x: any) => String(x || "").trim()).filter(Boolean))
    : null;
  const platformsJson = Array.isArray(body.platforms)
    ? JSON.stringify(body.platforms.map((x: any) => String(x || "").toLowerCase().trim()).filter(Boolean))
    : null;

  const updated = await sql`
    UPDATE social_listening_monitors
    SET
      name = COALESCE(${body.name ?? null}, name),
      query_terms = COALESCE(${queryTermsJson}::jsonb, query_terms),
      platforms = COALESCE(${platformsJson}::jsonb, platforms),
      auto_escalate_negative = COALESCE(${body.autoEscalateNegative ?? null}, auto_escalate_negative),
      escalation_target_role = COALESCE(${body.escalationTargetRole ?? null}, escalation_target_role),
      is_active = COALESCE(${body.isActive ?? null}, is_active),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  if (!updated || updated.length === 0) {
    return NextResponse.json({ success: false, error: "Monitor not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, monitor: updated[0] });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveSocialTenant(request, undefined, "social_listening");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_listening")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  if (url.searchParams.get("entity") === "mention") {
    await sql`
      DELETE FROM social_mentions
      WHERE id = ${id}
        AND LOWER(tenant_slug) = ${tenantSlug};
    `;
    return NextResponse.json({ success: true });
  }

  await sql`
    DELETE FROM social_listening_monitors
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({ success: true });
}
