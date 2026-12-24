import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";
import { evaluateAndTriggerAutomation } from "@/lib/social-automation";

export const dynamic = "force-dynamic";

function mapRuleRow(r: any) {
  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug),
    name: String(r.name),
    accountId: String(r.account_id || ""),
    triggerSurface: String(r.trigger_surface || "both"),
    keywords: Array.isArray(r.keywords) ? r.keywords : [],
    matchMode: String(r.match_mode || "contains"),
    publicReplyTemplate: String(r.public_reply_template || ""),
    dmReplyTemplate: String(r.dm_reply_template || ""),
    linkedShopSku: String(r.linked_shop_sku || ""),
    storefrontCheckoutUrl: String(r.storefront_checkout_url || ""),
    assignToCloserId: String(r.assign_to_closer_id || ""),
    cooldownMinutes: Number(r.cooldown_minutes ?? 60),
    isActive: Boolean(r.is_active),
    triggerCount: Number(r.trigger_count ?? 0),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
  };
}

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_automation");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_automation")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rows = await sql`
    SELECT *
    FROM social_automation_rules
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY created_at DESC;
  `;

  const subState = await getTenantSubscriptionState(tenantSlug);
  const limit = subState.plan.quotas.socialQuotas?.automationRulesLimit ?? 10;

  return NextResponse.json({
    success: true,
    tenantSlug,
    quota: {
      used: rows.length,
      limit,
    },
    rules: (rows || []).map(mapRuleRow),
  });
}

export async function POST(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_automation");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_automation")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (body.action === "simulate") {
    const sim = await evaluateAndTriggerAutomation(sql, tenantSlug, {
      platform: String(body.platform || "instagram"),
      surface: body.surface === "dm" ? "dm" : "comment",
      externalMessageId: `sim_${Date.now()}`,
      senderHandle: String(body.senderHandle || "@shopper"),
      senderName: String(body.senderName || "Shopper"),
      body: String(body.text || ""),
      dryRun: true,
    });
    return NextResponse.json({ success: true, simulation: sim });
  }

  const name = String(body.name || "").trim();
  const keywords: string[] = Array.isArray(body.keywords)
    ? body.keywords.map((k: any) => String(k || "").trim()).filter(Boolean)
    : String(body.keywords || "")
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);

  if (!name || keywords.length === 0) {
    return NextResponse.json(
      { success: false, error: "Rule name and at least one keyword are required." },
      { status: 400 }
    );
  }

  const subState = await getTenantSubscriptionState(tenantSlug);
  const limit = subState.plan.quotas.socialQuotas?.automationRulesLimit ?? 10;
  const [countRow] = await sql`
    SELECT COUNT(*)::int AS cnt
    FROM social_automation_rules
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;
  const used = Number(countRow?.cnt || 0);
  if (used >= limit) {
    return NextResponse.json(
      {
        success: false,
        code: "QUOTA_EXCEEDED",
        error: `Automation rule limit reached (${used}/${limit}) for your ${subState.plan.name} plan.`,
      },
      { status: 402 }
    );
  }

  const id = `soc_rule_${randomUUID()}`;
  const [created] = await sql`
    INSERT INTO social_automation_rules (
      id, tenant_slug, name, account_id, trigger_surface, keywords, match_mode,
      public_reply_template, dm_reply_template, linked_shop_sku,
      storefront_checkout_url, assign_to_closer_id, cooldown_minutes, is_active
    ) VALUES (
      ${id}, ${tenantSlug}, ${name}, ${String(body.accountId || "")},
      ${String(body.triggerSurface || "both")}, ${JSON.stringify(keywords)}::jsonb,
      ${String(body.matchMode || "contains")},
      ${String(body.publicReplyTemplate || "")},
      ${String(body.dmReplyTemplate || "")},
      ${String(body.linkedShopSku || "")},
      ${String(body.storefrontCheckoutUrl || "")},
      ${String(body.assignToCloserId || "")},
      ${Math.max(1, Number(body.cooldownMinutes || 60))},
      ${body.isActive !== false}
    )
    RETURNING *;
  `;

  return NextResponse.json({
    success: true,
    rule: mapRuleRow(created),
  });
}
