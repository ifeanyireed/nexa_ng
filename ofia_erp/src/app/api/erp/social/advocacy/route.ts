import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

function mapKitRow(r: any) {
  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    title: String(r.title || ""),
    captionTemplate: String(r.caption_template || ""),
    mediaUrl: String(r.media_url || ""),
    targetUrl: String(r.target_url || ""),
    utmCampaign: String(r.utm_campaign || ""),
    eligibleAudience: String(r.eligible_audience || "all_staff"),
    hrQuestId: String(r.hr_quest_id || ""),
    expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

function mapShareRow(r: any) {
  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    kitId: String(r.kit_id || ""),
    userId: String(r.user_id || ""),
    userRole: String(r.user_role || ""),
    trackingCode: String(r.tracking_code || ""),
    channel: String(r.channel || "whatsapp_status"),
    clicksCount: Number(r.clicks_count || 0),
    conversionsCount: Number(r.conversions_count || 0),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_advocacy");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_advocacy")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const isStaffOnly = actor.role === "employee";
  const kitRows = isStaffOnly
    ? await sql`
        SELECT *
        FROM social_advocacy_kits
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND is_active = TRUE
          AND (expires_at IS NULL OR expires_at > NOW())
        ORDER BY created_at DESC;
      `
    : await sql`
        SELECT *
        FROM social_advocacy_kits
        WHERE LOWER(tenant_slug) = ${tenantSlug}
        ORDER BY created_at DESC;
      `;

  const myShareRows = await sql`
    SELECT *
    FROM social_advocacy_shares
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND user_id = ${actor.id}
    ORDER BY created_at DESC;
  `;

  const lbRows = await sql`
    SELECT
      user_id,
      MAX(user_role) AS user_role,
      COUNT(*)::int AS shares_count,
      COALESCE(SUM(clicks_count), 0)::int AS total_clicks,
      COALESCE(SUM(conversions_count), 0)::int AS total_conversions
    FROM social_advocacy_shares
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    GROUP BY user_id
    ORDER BY total_clicks DESC, shares_count DESC
    LIMIT 20;
  `;

  const userNameMap = new Map<string, string>();
  try {
    const userRows = await sql`
      SELECT id, name
      FROM "User"
      WHERE LOWER("tenantSlug") = ${tenantSlug};
    `;
    for (const u of userRows || []) {
      userNameMap.set(String(u.id), String(u.name || "Team Member"));
    }
  } catch {}

  const leaderboard = (lbRows || []).map((r: any) => {
    const uid = String(r.user_id || "");
    return {
      userId: uid,
      userName: userNameMap.get(uid) || (uid === actor.id ? actor.name : uid || "Team Member"),
      userRole: String(r.user_role || "employee"),
      sharesCount: Number(r.shares_count || 0),
      totalClicks: Number(r.total_clicks || 0),
      totalConversions: Number(r.total_conversions || 0),
    };
  });

  return NextResponse.json({
    success: true,
    kits: (kitRows || []).map(mapKitRow),
    myShares: (myShareRows || []).map(mapShareRow),
    leaderboard,
  });
}

export async function POST(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_advocacy");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_advocacy")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (actor.role === "employee") {
    return NextResponse.json(
      { success: false, error: "Only managers or marketing can manage advocacy kits." },
      { status: 403 }
    );
  }

  if (body.action === "toggle" && body.id) {
    const [updated] = await sql`
      UPDATE social_advocacy_kits
      SET is_active = NOT is_active, updated_at = NOW()
      WHERE id = ${String(body.id)}
        AND LOWER(tenant_slug) = ${tenantSlug}
      RETURNING *;
    `;
    if (!updated) {
      return NextResponse.json({ success: false, error: "Kit not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, kit: mapKitRow(updated) });
  }

  if (body.action === "delete" && body.id) {
    await sql`
      DELETE FROM social_advocacy_kits
      WHERE id = ${String(body.id)}
        AND LOWER(tenant_slug) = ${tenantSlug};
    `;
    return NextResponse.json({ success: true });
  }

  const title = String(body.title || "").trim();
  const targetUrl = String(body.targetUrl || "").trim();
  if (!title || !targetUrl) {
    return NextResponse.json(
      { success: false, error: "title and targetUrl are required" },
      { status: 400 }
    );
  }

  const id = `soc_kit_${randomUUID()}`;
  const [created] = await sql`
    INSERT INTO social_advocacy_kits (
      id, tenant_slug, title, caption_template, media_url, target_url,
      utm_campaign, eligible_audience, hr_quest_id, expires_at, is_active
    ) VALUES (
      ${id}, ${tenantSlug}, ${title}, ${String(body.captionTemplate || "")},
      ${String(body.mediaUrl || "")}, ${targetUrl},
      ${String(body.utmCampaign || "").trim()},
      ${String(body.eligibleAudience || "all_staff")},
      ${String(body.hrQuestId || "").trim()},
      ${body.expiresAt || null}, ${body.isActive !== false}
    )
    RETURNING *;
  `;

  return NextResponse.json({ success: true, kit: mapKitRow(created) });
}
