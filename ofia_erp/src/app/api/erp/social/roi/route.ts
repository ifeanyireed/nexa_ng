import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_roi_accounting");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_roi_accounting")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const spendRows = await sql`
    SELECT *
    FROM social_ad_spends
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY created_at DESC;
  `;

  let socialLeadsCount = 0;
  try {
    const [leadRow] = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM crm_leads
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND LOWER(source) LIKE 'social_%';
    `;
    socialLeadsCount = Number(leadRow?.cnt || 0);
  } catch {}

  const spends = [];
  for (const r of spendRows || []) {
    const utm = String(r.utm_campaign || "").toLowerCase().trim();
    let liveOrdersCount = 0;
    let liveRevenue = 0;

    if (utm) {
      try {
        const [shopRow] = await sql`
          SELECT
            COUNT(*)::int AS cnt,
            COALESCE(SUM(raw_amount), 0)::numeric AS rev
          FROM shop_orders
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND UPPER(payment_status) = 'PAID'
            AND (
              LOWER(COALESCE(metadata->>'utm_campaign', '')) = ${utm}
              OR notes ILIKE ${`%${utm}%`}
            );
        `;
        liveOrdersCount += Number(shopRow?.cnt || 0);
        liveRevenue += Number(shopRow?.rev || 0);
      } catch {}

      try {
        const [invRow] = await sql`
          SELECT
            COUNT(*)::int AS cnt,
            COALESCE(SUM(amount), 0)::numeric AS rev
          FROM accounting_invoices
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND LOWER(status) = 'paid'
            AND LOWER(COALESCE(metadata->>'utm_campaign', '')) = ${utm};
        `;
        liveOrdersCount += Number(invRow?.cnt || 0);
        liveRevenue += Number(invRow?.rev || 0);
      } catch {}
    }

    const verifiedOrdersCount = Math.max(Number(r.verified_orders_count || 0), liveOrdersCount);
    const verifiedRevenueAmount = Math.max(Number(r.verified_revenue_amount || 0), liveRevenue);
    const actualSpend = Number(r.actual_spend || 0);
    const roas = actualSpend > 0 ? Number((verifiedRevenueAmount / actualSpend).toFixed(2)) : 0;

    spends.push({
      id: String(r.id),
      tenantSlug: String(r.tenant_slug),
      campaignName: String(r.campaign_name),
      accountId: String(r.account_id || ""),
      postId: String(r.post_id || ""),
      strategyCampaignId: String(r.strategy_campaign_id || ""),
      utmCampaign: String(r.utm_campaign || ""),
      currency: String(r.currency || "NGN"),
      budgetAmount: Number(r.budget_amount || 0),
      actualSpend,
      periodStart: r.period_start ? String(r.period_start).slice(0, 10) : null,
      periodEnd: r.period_end ? String(r.period_end).slice(0, 10) : null,
      accountingBillId: String(r.accounting_bill_id || ""),
      verifiedOrdersCount,
      verifiedRevenueAmount,
      roas,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
    });
  }

  const totalBudget = spends.reduce((acc, s) => acc + s.budgetAmount, 0);
  const totalSpend = spends.reduce((acc, s) => acc + s.actualSpend, 0);
  const totalVerifiedOrders = spends.reduce((acc, s) => acc + s.verifiedOrdersCount, 0);
  const totalVerifiedRevenue = spends.reduce((acc, s) => acc + s.verifiedRevenueAmount, 0);
  const blendedRoas = totalSpend > 0 ? Number((totalVerifiedRevenue / totalSpend).toFixed(2)) : 0;
  const costPerVerifiedOrder =
    totalVerifiedOrders > 0 ? Number((totalSpend / totalVerifiedOrders).toFixed(2)) : 0;

  return NextResponse.json({
    success: true,
    tenantSlug,
    summary: {
      totalBudget,
      totalSpend,
      totalVerifiedOrders,
      totalVerifiedRevenue,
      blendedRoas,
      costPerVerifiedOrder,
      socialLeadsCount,
    },
    spends,
  });
}

export async function POST(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_roi_accounting");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_roi_accounting")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const campaignName = String(body.campaignName || "").trim();
  if (!campaignName) {
    return NextResponse.json({ success: false, error: "campaignName is required" }, { status: 400 });
  }

  const id = `soc_spend_${randomUUID()}`;
  const [created] = await sql`
    INSERT INTO social_ad_spends (
      id, tenant_slug, campaign_name, account_id, post_id, strategy_campaign_id,
      utm_campaign, currency, budget_amount, actual_spend, period_start, period_end
    ) VALUES (
      ${id}, ${tenantSlug}, ${campaignName}, ${String(body.accountId || "")},
      ${String(body.postId || "")}, ${String(body.strategyCampaignId || "")},
      ${String(body.utmCampaign || "").trim()}, ${String(body.currency || "NGN")},
      ${Number(body.budgetAmount || 0)}, ${Number(body.actualSpend || 0)},
      ${body.periodStart || null}, ${body.periodEnd || null}
    )
    RETURNING *;
  `;

  return NextResponse.json({ success: true, spend: created });
}
