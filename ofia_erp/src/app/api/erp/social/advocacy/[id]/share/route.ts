import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_advocacy");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_advocacy")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const kitRows = await sql`
    SELECT *
    FROM social_advocacy_kits
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
      AND is_active = TRUE
    LIMIT 1;
  `;

  if (!kitRows || kitRows.length === 0) {
    return NextResponse.json({ success: false, error: "Active advocacy kit not found" }, { status: 404 });
  }

  const kit = kitRows[0];
  const rawChannel = String(body.channel || "whatsapp_status").toLowerCase().trim();
  const channel = ["whatsapp_status", "linkedin", "x", "facebook"].includes(rawChannel)
    ? rawChannel
    : "whatsapp_status";

  const existing = await sql`
    SELECT *
    FROM social_advocacy_shares
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND kit_id = ${id}
      AND user_id = ${actor.id}
      AND channel = ${channel}
    LIMIT 1;
  `;

  let shareRow = existing?.[0];
  if (!shareRow) {
    const shareId = `soc_sh_${randomUUID()}`;
    const trackingCode = `adv_${randomUUID().slice(0, 8)}`;
    const [inserted] = await sql`
      INSERT INTO social_advocacy_shares (
        id, tenant_slug, kit_id, user_id, user_role, tracking_code, channel
      ) VALUES (
        ${shareId}, ${tenantSlug}, ${id}, ${actor.id}, ${actor.role || "employee"},
        ${trackingCode}, ${channel}
      )
      RETURNING *;
    `;
    shareRow = inserted;
  }

  const origin = new URL(request.url).origin;
  const trackingPath = `/api/advocacy/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(
    String(shareRow.tracking_code)
  )}`;
  const trackingUrl = `${origin}${trackingPath}`;
  const caption = String(kit.caption_template || kit.title || "").trim();
  const shareText = caption ? `${caption}\n\n${trackingUrl}` : trackingUrl;

  return NextResponse.json({
    success: true,
    share: {
      id: String(shareRow.id),
      kitId: String(shareRow.kit_id),
      trackingCode: String(shareRow.tracking_code),
      channel: String(shareRow.channel),
      clicksCount: Number(shareRow.clicks_count || 0),
    },
    trackingPath,
    trackingUrl,
    shareText,
  });
}
