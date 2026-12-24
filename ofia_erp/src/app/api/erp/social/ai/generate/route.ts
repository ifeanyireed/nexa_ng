import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";
import { buildTenantKey, getRedisClient } from "@/lib/redis";
import { buildUtmUrl } from "@/lib/social-automation";

export const dynamic = "force-dynamic";

async function tryExternalAiCompletion(prompt: string): Promise<string | null> {
  const openAiKey = (process.env.OPENAI_API_KEY || "").trim();
  if (openAiKey && !openAiKey.toUpperCase().startsWith("AWAITING")) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [
            {
              role: "system",
              content:
                "You are an expert Nigerian & African commercial social media copywriter. Return concise, high-converting JSON only.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.7,
        }),
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      const content = json?.choices?.[0]?.message?.content;
      if (content) return String(content);
    } catch {}
  }
  return null;
}

export async function POST(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_ai_studio");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_ai_studio")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const subState = await getTenantSubscriptionState(tenantSlug);
  const creditLimit = subState.plan.quotas.socialQuotas?.aiSocialCredits ?? 300;
  const ym = new Date().toISOString().slice(0, 7);
  const creditKey = buildTenantKey("social", tenantSlug, "ai_credits", ym);
  const redis = getRedisClient();
  let creditsUsed = 0;

  if (redis) {
    try {
      const current = Number((await redis.get<number>(creditKey)) || 0);
      if (current >= creditLimit) {
        return NextResponse.json(
          {
            success: false,
            code: "QUOTA_EXCEEDED",
            error: `Monthly AI Content Studio credits exhausted (${current}/${creditLimit}).`,
          },
          { status: 402 }
        );
      }
      creditsUsed = await redis.incr(creditKey);
      if (creditsUsed === 1) await redis.expire(creditKey, 60 * 60 * 24 * 35);
    } catch {}
  }

  // Load tenant Brand Kit for default hashtags
  let defaultHashtags = "#OfiaStore #MadeInNigeria #ShopSmart";
  try {
    const kitRows = await sql`
      SELECT brand_kit_config
      FROM social_assets
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND media_type = 'brand_kit'
      LIMIT 1;
    `;
    const kitTags = kitRows?.[0]?.brand_kit_config?.defaultHashtags;
    if (kitTags) defaultHashtags = String(kitTags);
  } catch {}

  const mode = String(body.mode || "generate").toLowerCase().trim();
  const tone = String(body.tone || "Warm & Credible").trim();

  if (mode === "rewrite") {
    const sourceCaption = String(body.sourceCaption || "").trim();
    if (!sourceCaption) {
      return NextResponse.json({ success: false, error: "sourceCaption is required" }, { status: 400 });
    }

    const aiRaw = await tryExternalAiCompletion(
      `Rewrite this caption in a ${tone} tone for instagram, linkedin, x (max 270 chars), and whatsapp. Return JSON { "instagram": string, "linkedin": string, "x": string, "whatsapp": string }. Caption: ${sourceCaption}`
    );
    if (aiRaw) {
      try {
        const parsed = JSON.parse(aiRaw.replace(/```json|```/g, "").trim());
        return NextResponse.json({
          success: true,
          mode,
          result: parsed,
          credits: { used: creditsUsed, limit: creditLimit },
        });
      } catch {}
    }

    const shortX = sourceCaption.length > 260 ? `${sourceCaption.slice(0, 257)}...` : sourceCaption;
    return NextResponse.json({
      success: true,
      mode,
      result: {
        instagram: `${sourceCaption}\n\nTap the link in bio to order today.\n\n${defaultHashtags}`,
        linkedin: `${sourceCaption}\n\nBuilt for reliability and fast fulfillment. Reach out to our team for corporate or bulk orders.`,
        x: shortX,
        whatsapp: `*Update:* ${sourceCaption}\nReply *ORDER* to get your instant checkout link.`,
      },
      credits: { used: creditsUsed, limit: creditLimit },
    });
  }

  if (mode === "repurpose") {
    const sourceType = String(body.sourceType || "custom");
    const sourceId = String(body.sourceId || "").trim();
    let baseText = String(body.sourceText || "").trim();
    let checkoutUrl = "";

    if (sourceType === "shop_product" && sourceId) {
      try {
        const rows = await sql`
          SELECT sku, product_name, unit_price, category
          FROM shop_inventory
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND sku = ${sourceId}
          LIMIT 1;
        `;
        if (rows && rows.length > 0) {
          const p = rows[0];
          const rawStorefront = (process.env.NEXT_PUBLIC_STOREFRONT_URL || "").replace(/\/+$/, "");
          const base = rawStorefront || `https://${tenantSlug}.ofia.shop`;
          checkoutUrl = buildUtmUrl(`${base}/products/${encodeURIComponent(p.sku)}`, {
            source: "social",
            medium: "ai_repurpose",
            campaign: `launch_${String(p.sku).toLowerCase()}`,
          });
          baseText = `${p.product_name} (${p.category}) at ₦${Number(p.unit_price || 0).toLocaleString("en-NG")}`;
        }
      } catch {}
    }

    if (!baseText) {
      return NextResponse.json(
        { success: false, error: "Provide a Shop product or source text to repurpose." },
        { status: 400 }
      );
    }

    const linkLine = checkoutUrl ? `\nOrder now: ${checkoutUrl}` : "";
    return NextResponse.json({
      success: true,
      mode,
      result: {
        posts: [
          {
            angle: "Launch Announcement",
            caption: `Introducing ${baseText}! Now available for immediate dispatch.${linkLine}\n\n${defaultHashtags}`,
          },
          {
            angle: "Value & Reliability",
            caption: `Why customers choose ${baseText}: verified quality, transparent pricing, and fast delivery.${linkLine}`,
          },
          {
            angle: "Urgency & Direct DM CTA",
            caption: `Limited stock moving fast — ${baseText}. Comment "ORDER" or tap below to lock yours in.${linkLine}`,
          },
        ],
      },
      credits: { used: creditsUsed, limit: creditLimit },
    });
  }

  // Default: mode === "generate"
  const topic = String(body.topic || "").trim();
  if (!topic) {
    return NextResponse.json({ success: false, error: "topic is required" }, { status: 400 });
  }
  const cta = String(body.callToAction || "Send us a DM or tap the link in bio to order.").trim();

  const aiRaw = await tryExternalAiCompletion(
    `Write a ${tone} social media post about "${topic}" with CTA "${cta}". Return JSON { "caption": string, "hooks": string[], "hashtags": string }.`
  );
  if (aiRaw) {
    try {
      const parsed = JSON.parse(aiRaw.replace(/```json|```/g, "").trim());
      return NextResponse.json({
        success: true,
        mode,
        result: parsed,
        credits: { used: creditsUsed, limit: creditLimit },
      });
    } catch {}
  }

  return NextResponse.json({
    success: true,
    mode,
    result: {
      caption: `${topic}\n\n${cta}\n\n${defaultHashtags}`,
      hooks: [
        `Stop scrolling if you need ${topic}...`,
        `Here is how ${topic} saves you time and money this week:`,
        `3 reasons our customers love ${topic}:`,
      ],
      hashtags: defaultHashtags,
    },
    credits: { used: creditsUsed, limit: creditLimit },
  });
}
