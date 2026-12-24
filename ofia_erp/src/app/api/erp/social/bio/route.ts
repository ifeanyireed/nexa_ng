import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_link_in_bio");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_link_in_bio")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const pageRows = await sql`
    SELECT *
    FROM social_bio_pages
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;

  const page = pageRows?.[0] || {
    id: `bio_${tenantSlug}`,
    slug: tenantSlug,
    headline: tenantSlug.toUpperCase(),
    bio_text: "Shop our catalog, book services, or message our team.",
    theme_config: { primaryColor: "#E11D48", backgroundColor: "#0F172A" },
    auto_sync_shop: true,
    auto_sync_deals: true,
    auto_sync_careers: false,
    crm_lead_form_enabled: true,
    is_published: true,
  };

  const links = await sql`
    SELECT *
    FROM social_bio_links
    WHERE LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY sort_order ASC, created_at ASC;
  `;

  return NextResponse.json({
    success: true,
    tenantSlug,
    page: {
      id: String(page.id),
      slug: String(page.slug || tenantSlug),
      headline: String(page.headline || ""),
      bioText: String(page.bio_text || ""),
      themeConfig: page.theme_config || { primaryColor: "#E11D48", backgroundColor: "#0F172A" },
      autoSyncShop: Boolean(page.auto_sync_shop),
      autoSyncDeals: Boolean(page.auto_sync_deals),
      autoSyncCareers: Boolean(page.auto_sync_careers),
      crmLeadFormEnabled: Boolean(page.crm_lead_form_enabled),
      isPublished: Boolean(page.is_published),
    },
    links: (links || []).map((l: any) => ({
      id: String(l.id),
      blockType: String(l.block_type || "custom_link"),
      title: String(l.title || ""),
      targetUrl: String(l.target_url || ""),
      referenceId: String(l.reference_id || ""),
      utmSource: String(l.utm_source || "social"),
      utmMedium: String(l.utm_medium || "bio"),
      utmCampaign: String(l.utm_campaign || ""),
      sortOrder: Number(l.sort_order ?? 0),
      clickCount: Number(l.click_count ?? 0),
      isActive: Boolean(l.is_active),
    })),
  });
}

export async function PUT(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_link_in_bio");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_link_in_bio")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const pageId = `bio_${tenantSlug}`;
  const p = body.page || body;
  const themeConfig = p.themeConfig && typeof p.themeConfig === "object"
    ? p.themeConfig
    : { primaryColor: "#E11D48", backgroundColor: "#0F172A" };

  await sql`
    INSERT INTO social_bio_pages (
      id, tenant_slug, slug, headline, bio_text, theme_config,
      auto_sync_shop, auto_sync_deals, auto_sync_careers, crm_lead_form_enabled, is_published
    ) VALUES (
      ${pageId}, ${tenantSlug}, ${tenantSlug},
      ${String(p.headline || tenantSlug)}, ${String(p.bioText || "")},
      ${JSON.stringify(themeConfig)}::jsonb,
      ${p.autoSyncShop !== false}, ${p.autoSyncDeals !== false},
      ${Boolean(p.autoSyncCareers)}, ${p.crmLeadFormEnabled !== false},
      ${p.isPublished !== false}
    )
    ON CONFLICT (LOWER(tenant_slug), slug) DO UPDATE SET
      headline = EXCLUDED.headline,
      bio_text = EXCLUDED.bio_text,
      theme_config = EXCLUDED.theme_config,
      auto_sync_shop = EXCLUDED.auto_sync_shop,
      auto_sync_deals = EXCLUDED.auto_sync_deals,
      auto_sync_careers = EXCLUDED.auto_sync_careers,
      crm_lead_form_enabled = EXCLUDED.crm_lead_form_enabled,
      is_published = EXCLUDED.is_published,
      updated_at = NOW();
  `;

  if (Array.isArray(body.links)) {
    await sql`
      DELETE FROM social_bio_links
      WHERE bio_page_id = ${pageId}
        AND LOWER(tenant_slug) = ${tenantSlug};
    `;

    for (let i = 0; i < body.links.length; i++) {
      const l = body.links[i];
      if (!l?.title || !l?.targetUrl) continue;
      const linkId = String(l.id || `bio_lnk_${randomUUID()}`);
      await sql`
        INSERT INTO social_bio_links (
          id, tenant_slug, bio_page_id, block_type, title, target_url,
          reference_id, utm_source, utm_medium, utm_campaign, sort_order, click_count, is_active
        ) VALUES (
          ${linkId}, ${tenantSlug}, ${pageId}, ${String(l.blockType || "custom_link")},
          ${String(l.title)}, ${String(l.targetUrl)}, ${String(l.referenceId || "")},
          ${String(l.utmSource || "social")}, ${String(l.utmMedium || "bio")},
          ${String(l.utmCampaign || "")}, ${i}, ${Number(l.clickCount || 0)}, ${l.isActive !== false}
        );
      `;
    }
  }

  return NextResponse.json({ success: true, tenantSlug });
}
