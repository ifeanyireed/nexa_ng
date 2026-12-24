import { randomUUID } from "crypto";
import { buildTenantKey, getRedisClient } from "@/lib/redis";

export function buildUtmUrl(
  baseUrl: string,
  params: {
    source?: string;
    medium?: string;
    campaign?: string;
    content?: string;
  }
): string {
  const clean = (baseUrl || "").trim();
  if (!clean) return "";
  try {
    const parsed = new URL(clean);
    if (params.source) parsed.searchParams.set("utm_source", params.source);
    if (params.medium) parsed.searchParams.set("utm_medium", params.medium);
    if (params.campaign) parsed.searchParams.set("utm_campaign", params.campaign);
    if (params.content) parsed.searchParams.set("utm_content", params.content);
    return parsed.toString();
  } catch {
    const sep = clean.includes("?") ? "&" : "?";
    const qs = new URLSearchParams();
    if (params.source) qs.set("utm_source", params.source);
    if (params.medium) qs.set("utm_medium", params.medium);
    if (params.campaign) qs.set("utm_campaign", params.campaign);
    if (params.content) qs.set("utm_content", params.content);
    const query = qs.toString();
    return query ? `${clean}${sep}${query}` : clean;
  }
}

export function matchAutomationRules(
  rules: any[],
  surface: "comment" | "dm",
  text: string
): any | null {
  const normalizedText = (text || "").toLowerCase().trim();
  if (!normalizedText) return null;

  for (const rule of rules || []) {
    if (!rule?.is_active) continue;
    const ruleSurface = String(rule.trigger_surface || "both").toLowerCase();
    if (ruleSurface !== "both" && ruleSurface !== surface) continue;

    const keywords: string[] = Array.isArray(rule.keywords)
      ? rule.keywords.map((k: any) => String(k || "").toLowerCase().trim()).filter(Boolean)
      : [];
    if (keywords.length === 0) continue;

    const matchMode = String(rule.match_mode || "contains").toLowerCase();
    const matched = keywords.some((kw) =>
      matchMode === "exact" ? normalizedText === kw : normalizedText.includes(kw)
    );
    if (matched) return rule;
  }

  return null;
}

function interpolateTemplate(
  template: string,
  vars: Record<string, string>
): string {
  let out = template || "";
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{{${k}}}`, v);
  }
  return out;
}

export interface InboundAutomationEvent {
  platform: string;
  accountId?: string;
  surface: "comment" | "dm";
  externalMessageId: string;
  externalThreadId?: string;
  senderHandle: string;
  senderName?: string;
  body: string;
  dryRun?: boolean;
}

export async function evaluateAndTriggerAutomation(
  sql: any,
  tenantSlug: string,
  event: InboundAutomationEvent
) {
  const cleanSlug = tenantSlug.toLowerCase().trim();

  // Always record inbound message in social_inbox_messages unless dryRun
  if (!event.dryRun && event.externalMessageId) {
    try {
      await sql`
        INSERT INTO social_inbox_messages (
          id, tenant_slug, account_id, platform, message_type, external_thread_id,
          external_message_id, sender_handle, sender_name, body, direction, status
        ) VALUES (
          ${`soc_msg_${randomUUID()}`}, ${cleanSlug}, ${event.accountId || ""},
          ${event.platform}, ${event.surface}, ${event.externalThreadId || ""},
          ${event.externalMessageId}, ${event.senderHandle}, ${event.senderName || event.senderHandle},
          ${event.body}, 'inbound', 'open'
        )
        ON CONFLICT (LOWER(tenant_slug), platform, external_message_id) DO NOTHING;
      `;
    } catch {}
  }

  const rules = await sql`
    SELECT *
    FROM social_automation_rules
    WHERE LOWER(tenant_slug) = ${cleanSlug}
      AND is_active = TRUE
    ORDER BY created_at DESC;
  `;

  const scopedRules = (rules || []).filter(
    (r: any) => !r.account_id || !event.accountId || r.account_id === event.accountId
  );

  const matchedRule = matchAutomationRules(scopedRules, event.surface, event.body);
  if (!matchedRule) {
    return { matched: false };
  }

  // Cooldown check via Upstash Redis
  if (!event.dryRun) {
    const redis = getRedisClient();
    if (redis) {
      try {
        const cooldownKey = buildTenantKey(
          "social",
          cleanSlug,
          "auto",
          `${matchedRule.id}:${event.senderHandle.toLowerCase()}`
        );
        const ttl = Math.max(60, Number(matchedRule.cooldown_minutes || 60) * 60);
        const allowed = await redis.set(cooldownKey, "1", { nx: true, ex: ttl });
        if (!allowed) {
          return {
            matched: true,
            skippedCooldown: true,
            ruleId: String(matchedRule.id),
            ruleName: String(matchedRule.name),
          };
        }
      } catch {}
    }
  }

  // Look up live Shop product if linked_shop_sku is set
  let productTitle = matchedRule.linked_shop_sku || "this item";
  let priceLabel = "";
  let outOfStock = false;

  if (matchedRule.linked_shop_sku) {
    try {
      const invRows = await sql`
        SELECT product_name, unit_price, current_stock
        FROM shop_inventory
        WHERE LOWER(tenant_slug) = ${cleanSlug}
          AND sku = ${matchedRule.linked_shop_sku}
        LIMIT 1;
      `;
      if (invRows && invRows.length > 0) {
        productTitle = String(invRows[0].product_name || productTitle);
        const price = Number(invRows[0].unit_price || 0);
        priceLabel = price > 0 ? `₦${price.toLocaleString("en-NG")}` : "";
        outOfStock = Number(invRows[0].current_stock ?? 0) <= 0;
      }
    } catch {}
  }

  const rawStorefront = (process.env.NEXT_PUBLIC_STOREFRONT_URL || "").replace(/\/+$/, "");
  const fallbackBase = rawStorefront || `https://${cleanSlug}.ofia.shop`;
  const rawCheckoutUrl =
    String(matchedRule.storefront_checkout_url || "").trim() ||
    (matchedRule.linked_shop_sku
      ? `${fallbackBase}/products/${encodeURIComponent(matchedRule.linked_shop_sku)}`
      : fallbackBase);

  const checkoutUrl = buildUtmUrl(rawCheckoutUrl, {
    source: event.platform || "social",
    medium: event.surface === "comment" ? "comment_auto" : "dm_auto",
    campaign: String(matchedRule.name || "auto").toLowerCase().replace(/\s+/g, "_"),
  });

  const vars = {
    name: event.senderName || event.senderHandle || "there",
    product: productTitle,
    price: priceLabel || "available on storefront",
    checkout_url: checkoutUrl,
  };

  const publicReply = interpolateTemplate(
    String(matchedRule.public_reply_template || ""),
    vars
  );
  const dmReply = interpolateTemplate(
    String(matchedRule.dm_reply_template || ""),
    vars
  );

  if (!event.dryRun) {
    await sql`
      UPDATE social_automation_rules
      SET trigger_count = trigger_count + 1, updated_at = NOW()
      WHERE id = ${matchedRule.id}
        AND LOWER(tenant_slug) = ${cleanSlug};
    `;
  }

  return {
    matched: true,
    skippedCooldown: false,
    ruleId: String(matchedRule.id),
    ruleName: String(matchedRule.name),
    publicReply,
    dmReply,
    checkoutUrl,
    outOfStock,
  };
}
