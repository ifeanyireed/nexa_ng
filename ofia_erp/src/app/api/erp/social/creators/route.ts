import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

function parseJsonArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((x) => String(x || "")).filter(Boolean);
  if (typeof val === "string") {
    try {
      const p = JSON.parse(val);
      if (Array.isArray(p)) return p.map((x) => String(x || "")).filter(Boolean);
    } catch {}
  }
  return [];
}

function parseJsonObj(val: unknown): Record<string, any> {
  if (val && typeof val === "object" && !Array.isArray(val)) return val as Record<string, any>;
  if (typeof val === "string") {
    try {
      const p = JSON.parse(val);
      if (p && typeof p === "object") return p;
    } catch {}
  }
  return {};
}

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_creators");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_creators")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const creatorRows = await sql`
    SELECT *
    FROM social_creators
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY created_at DESC;
  `;

  const campaignRows = await sql`
    SELECT
      cc.*,
      c.full_name AS creator_name,
      c.handle AS creator_handle,
      c.referral_code,
      c.commission_rate_pct
    FROM social_creator_campaigns cc
    JOIN social_creators c
      ON c.id = cc.creator_id AND LOWER(c.tenant_slug) = LOWER(cc.tenant_slug)
    WHERE LOWER(cc.tenant_slug) = ${tenantSlug}
    ORDER BY cc.created_at DESC;
  `;

  const creators = (creatorRows || []).map((r: any) => ({
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    fullName: String(r.full_name || ""),
    handle: String(r.handle || ""),
    platform: String(r.platform || ""),
    email: String(r.email || ""),
    phone: String(r.phone || ""),
    referralCode: String(r.referral_code || ""),
    commissionRatePct: Number(r.commission_rate_pct || 0),
    payoutBankDetails: parseJsonObj(r.payout_bank_details),
    status: String(r.status || "active"),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  }));

  const campaigns = [];
  for (const r of campaignRows || []) {
    const refCode = String(r.referral_code || "").trim().toUpperCase();
    let liveOrders = 0;
    let liveRevenue = 0;

    if (refCode) {
      try {
        const [shopRow] = await sql`
          SELECT
            COUNT(*)::int AS cnt,
            COALESCE(SUM(total_amount), 0)::numeric AS rev
          FROM shop_orders
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND LOWER(payment_status) IN ('paid', 'completed', 'verified')
            AND (
              UPPER(COALESCE(metadata->>'referral_code', '')) = ${refCode}
              OR UPPER(COALESCE(metadata->>'coupon_code', '')) = ${refCode}
              OR notes ILIKE ${`%${refCode}%`}
            );
        `;
        liveOrders += Number(shopRow?.cnt || 0);
        liveRevenue += Number(shopRow?.rev || 0);
      } catch {}
    }

    const attributedOrdersCount = Math.max(Number(r.attributed_orders_count || 0), liveOrders);
    const attributedRevenue = Math.max(Number(r.attributed_revenue || 0), liveRevenue);
    const rate = Number(r.commission_rate_pct || 0);
    const calculatedCommission = Number(((attributedRevenue * rate) / 100).toFixed(2));
    const commissionEarned = Math.max(Number(r.commission_earned || 0), calculatedCommission);

    campaigns.push({
      id: String(r.id),
      tenantSlug: String(r.tenant_slug),
      creatorId: String(r.creator_id),
      creatorName: String(r.creator_name || ""),
      creatorHandle: String(r.creator_handle || ""),
      referralCode: refCode,
      commissionRatePct: rate,
      campaignName: String(r.campaign_name || ""),
      brief: String(r.brief || ""),
      deliverableUrls: parseJsonArray(r.deliverable_urls),
      usageRightsGranted: Boolean(r.usage_rights_granted),
      attributedOrdersCount,
      attributedRevenue,
      commissionEarned,
      payoutStatus: String(r.payout_status || "pending"),
      accountingApId: String(r.accounting_ap_id || ""),
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
    });
  }

  return NextResponse.json({
    success: true,
    creators,
    campaigns,
  });
}

export async function POST(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_creators");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_creators")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (body.action === "create_campaign") {
    const creatorId = String(body.creatorId || "").trim();
    const campaignName = String(body.campaignName || "").trim();
    if (!creatorId || !campaignName) {
      return NextResponse.json(
        { success: false, error: "creatorId and campaignName are required" },
        { status: 400 }
      );
    }

    const creatorRows = await sql`
      SELECT id, commission_rate_pct
      FROM social_creators
      WHERE id = ${creatorId}
        AND LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    if (!creatorRows || creatorRows.length === 0) {
      return NextResponse.json({ success: false, error: "Creator not found" }, { status: 404 });
    }

    const rate = Number(creatorRows[0].commission_rate_pct || 0);
    const attributedRevenue = Number(body.attributedRevenue || 0);
    const attributedOrdersCount = Number(body.attributedOrdersCount || 0);
    const commissionEarned =
      body.commissionEarned !== undefined && body.commissionEarned !== ""
        ? Number(body.commissionEarned)
        : Number(((attributedRevenue * rate) / 100).toFixed(2));

    const deliverables = Array.isArray(body.deliverableUrls)
      ? body.deliverableUrls.map((u: any) => String(u || "").trim()).filter(Boolean)
      : String(body.deliverableUrls || "")
          .split(",")
          .map((u) => u.trim())
          .filter(Boolean);

    const id = `soc_cc_${randomUUID()}`;
    const [created] = await sql`
      INSERT INTO social_creator_campaigns (
        id, tenant_slug, creator_id, campaign_name, brief, deliverable_urls,
        usage_rights_granted, attributed_orders_count, attributed_revenue,
        commission_earned, payout_status
      ) VALUES (
        ${id}, ${tenantSlug}, ${creatorId}, ${campaignName}, ${String(body.brief || "")},
        ${JSON.stringify(deliverables)}::jsonb, ${Boolean(body.usageRightsGranted)},
        ${attributedOrdersCount}, ${attributedRevenue}, ${commissionEarned}, 'pending'
      )
      RETURNING *;
    `;

    return NextResponse.json({ success: true, campaign: created });
  }

  const fullName = String(body.fullName || "").trim();
  const handle = String(body.handle || "").trim();
  const platform = String(body.platform || "instagram").toLowerCase().trim();
  if (!fullName || !handle) {
    return NextResponse.json(
      { success: false, error: "fullName and handle are required" },
      { status: 400 }
    );
  }

  const rawCode = String(body.referralCode || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const referralCode = rawCode || `CR-${randomUUID().slice(0, 6).toUpperCase()}`;

  const existing = await sql`
    SELECT id FROM social_creators
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND UPPER(referral_code) = ${referralCode}
    LIMIT 1;
  `;
  if (existing && existing.length > 0) {
    return NextResponse.json(
      { success: false, error: `Referral code '${referralCode}' already exists.` },
      { status: 409 }
    );
  }

  const id = `soc_cr_${randomUUID()}`;
  const bankDetails =
    body.payoutBankDetails && typeof body.payoutBankDetails === "object"
      ? body.payoutBankDetails
      : {};

  const [created] = await sql`
    INSERT INTO social_creators (
      id, tenant_slug, full_name, handle, platform, email, phone,
      referral_code, commission_rate_pct, payout_bank_details, status
    ) VALUES (
      ${id}, ${tenantSlug}, ${fullName}, ${handle}, ${platform},
      ${String(body.email || "")}, ${String(body.phone || "")},
      ${referralCode}, ${Number(body.commissionRatePct || 10)},
      ${JSON.stringify(bankDetails)}::jsonb, 'active'
    )
    RETURNING *;
  `;

  return NextResponse.json({ success: true, creator: created });
}
