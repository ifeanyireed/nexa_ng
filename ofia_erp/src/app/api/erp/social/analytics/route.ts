import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_analytics");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_analytics")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const [dailySummary] = await sql`
    SELECT
      COALESCE(SUM(impressions), 0)::int AS impressions,
      COALESCE(SUM(reach), 0)::int AS reach,
      COALESCE(SUM(engagements), 0)::int AS engagements,
      COALESCE(SUM(link_clicks), 0)::int AS link_clicks,
      COALESCE(SUM(crm_leads_count), 0)::int AS daily_leads,
      COALESCE(SUM(verified_orders_count), 0)::int AS daily_orders,
      COALESCE(SUM(verified_revenue), 0)::numeric AS daily_revenue
    FROM social_analytics_daily
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND metric_date >= CURRENT_DATE - INTERVAL '30 days';
  `;

  const [bioRow] = await sql`
    SELECT COALESCE(SUM(click_count), 0)::int AS bio_clicks
    FROM social_bio_links
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  const [advRow] = await sql`
    SELECT COALESCE(SUM(clicks_count), 0)::int AS advocacy_clicks
    FROM social_advocacy_shares
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  const [spendRow] = await sql`
    SELECT
      COALESCE(SUM(actual_spend), 0)::numeric AS total_spend,
      COALESCE(SUM(verified_orders_count), 0)::int AS spend_orders,
      COALESCE(SUM(verified_revenue_amount), 0)::numeric AS spend_revenue
    FROM social_ad_spends
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  const [creatorRow] = await sql`
    SELECT
      COALESCE(SUM(attributed_orders_count), 0)::int AS creator_orders,
      COALESCE(SUM(attributed_revenue), 0)::numeric AS creator_revenue,
      COALESCE(SUM(commission_earned), 0)::numeric AS creator_commissions
    FROM social_creator_campaigns
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  let socialLeads = Number(dailySummary?.daily_leads || 0);
  try {
    const [leadRow] = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM crm_leads
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND LOWER(COALESCE(source, '')) LIKE 'social%';
    `;
    socialLeads = Math.max(socialLeads, Number(leadRow?.cnt || 0));
  } catch {}

  let shopSocialOrders = 0;
  let shopSocialRevenue = 0;
  try {
    const [shopRow] = await sql`
      SELECT
        COUNT(*)::int AS cnt,
        COALESCE(SUM(total_amount), 0)::numeric AS rev
      FROM shop_orders
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND LOWER(payment_status) IN ('paid', 'completed', 'verified')
        AND (
          LOWER(COALESCE(metadata->>'utm_source', '')) IN ('social', 'employee_advocacy', 'instagram', 'facebook', 'x', 'linkedin')
          OR COALESCE(metadata->>'utm_campaign', '') <> ''
          OR COALESCE(metadata->>'referral_code', '') <> ''
        );
    `;
    shopSocialOrders = Number(shopRow?.cnt || 0);
    shopSocialRevenue = Number(shopRow?.rev || 0);
  } catch {}

  const accountRows = await sql`
    SELECT id, platform
    FROM social_accounts
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;

  const postRows = await sql`
    SELECT id, title, caption, status, published_at, utm_campaign, target_account_ids
    FROM social_posts
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY COALESCE(published_at, created_at) DESC
    LIMIT 100;
  `;

  const inboxPlatformRows = await sql`
    SELECT LOWER(platform) AS platform, COUNT(*)::int AS cnt
    FROM social_inbox_messages
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    GROUP BY LOWER(platform);
  `;

  const dailyRows = await sql`
    SELECT
      metric_date::text AS date,
      COALESCE(SUM(impressions), 0)::int AS impressions,
      COALESCE(SUM(engagements), 0)::int AS engagements,
      COALESCE(SUM(link_clicks), 0)::int AS link_clicks,
      COALESCE(SUM(crm_leads_count), 0)::int AS leads,
      COALESCE(SUM(verified_orders_count), 0)::int AS orders,
      COALESCE(SUM(verified_revenue), 0)::numeric AS revenue
    FROM social_analytics_daily
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND metric_date >= CURRENT_DATE - INTERVAL '30 days'
    GROUP BY metric_date
    ORDER BY metric_date ASC;
  `;

  const accountPlatformMap = new Map<string, string>();
  for (const acc of accountRows || []) {
    accountPlatformMap.set(String(acc.id), String(acc.platform || "other").toLowerCase());
  }

  const platformStats = new Map<string, { posts: number; engagements: number; inboxMessages: number }>();
  const ensurePlat = (p: string) => {
    if (!platformStats.has(p)) platformStats.set(p, { posts: 0, engagements: 0, inboxMessages: 0 });
    return platformStats.get(p)!;
  };

  for (const post of postRows || []) {
    const targets: string[] = Array.isArray(post.target_account_ids) ? post.target_account_ids : [];
    if (targets.length === 0) {
      ensurePlat("omnichannel").posts += 1;
    } else {
      for (const accId of targets) {
        const plat = accountPlatformMap.get(String(accId)) || "omnichannel";
        ensurePlat(plat).posts += 1;
      }
    }
  }

  for (const inb of inboxPlatformRows || []) {
    const plat = String(inb.platform || "other").toLowerCase();
    ensurePlat(plat).inboxMessages += Number(inb.cnt || 0);
  }

  const impressions = Number(dailySummary?.impressions || 0);
  const reach = Number(dailySummary?.reach || 0);
  const engagements = Number(dailySummary?.engagements || 0);
  const engagementRatePct =
    impressions > 0 ? Number(((engagements / impressions) * 100).toFixed(2)) : 0;

  const bioClicks = Number(bioRow?.bio_clicks || 0);
  const advocacyClicks = Number(advRow?.advocacy_clicks || 0);
  const totalLinkClicks =
    Number(dailySummary?.link_clicks || 0) + bioClicks + advocacyClicks;

  const verifiedOrders = Math.max(
    Number(dailySummary?.daily_orders || 0),
    shopSocialOrders,
    Number(spendRow?.spend_orders || 0) + Number(creatorRow?.creator_orders || 0)
  );
  const verifiedRevenue = Math.max(
    Number(dailySummary?.daily_revenue || 0),
    shopSocialRevenue,
    Number(spendRow?.spend_revenue || 0) + Number(creatorRow?.creator_revenue || 0)
  );
  const totalAdSpend = Number(spendRow?.total_spend || 0);
  const creatorCommissions = Number(creatorRow?.creator_commissions || 0);
  const totalInvestment = totalAdSpend + creatorCommissions;
  const roas = totalInvestment > 0 ? Number((verifiedRevenue / totalInvestment).toFixed(2)) : 0;

  return NextResponse.json({
    success: true,
    tenantSlug,
    generatedAt: new Date().toISOString(),
    summary: {
      impressions,
      reach,
      engagements,
      engagementRatePct,
      bioClicks,
      advocacyClicks,
      totalLinkClicks,
      socialLeads,
      verifiedOrders,
      verifiedRevenue,
      totalAdSpend,
      creatorCommissions,
      roas,
    },
    byPlatform: Array.from(platformStats.entries()).map(([platform, stats]) => ({
      platform,
      ...stats,
    })),
    topPosts: (postRows || []).slice(0, 10).map((p: any) => ({
      id: String(p.id),
      title: String(p.title || ""),
      caption: String(p.caption || "").slice(0, 120),
      status: String(p.status || "draft"),
      publishedAt: p.published_at ? new Date(p.published_at).toISOString() : null,
      utmCampaign: String(p.utm_campaign || ""),
    })),
    dailySeries: (dailyRows || []).map((d: any) => ({
      date: String(d.date),
      impressions: Number(d.impressions || 0),
      engagements: Number(d.engagements || 0),
      linkClicks: Number(d.link_clicks || 0),
      leads: Number(d.leads || 0),
      orders: Number(d.orders || 0),
      revenue: Number(d.revenue || 0),
    })),
  });
}
