import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { MASTER_CONNECTION_STRING, getTenantSql } from "@/lib/tenant-db-resolver";
import { ensureSocialTables } from "@/lib/social-db";
import { buildUtmUrl } from "@/lib/social-automation";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ tenantSlug: string }> }
) {
  const { tenantSlug: rawSlug } = await params;
  const tenantSlug = (rawSlug || "").toLowerCase().trim();
  if (!tenantSlug) {
    return NextResponse.json({ success: false, error: "tenantSlug is required" }, { status: 400 });
  }

  let tenantName = tenantSlug.toUpperCase();
  let tenantLogo = "";

  if (MASTER_CONNECTION_STRING) {
    try {
      const masterSql = neon(MASTER_CONNECTION_STRING);
      const rows = await masterSql`
        SELECT name, logo, erp_modules, social_sub_modules
        FROM platform_tenants
        WHERE LOWER(slug) = ${tenantSlug}
        LIMIT 1;
      `;
      if (rows.length > 0) {
        tenantName = String(rows[0].name || tenantName);
        tenantLogo = String(rows[0].logo || "");
        if (
          rows[0].erp_modules?.social === false ||
          rows[0].social_sub_modules?.social_link_in_bio === false
        ) {
          return NextResponse.json({ success: false, error: "Link-in-Bio is disabled for this tenant." }, { status: 404 });
        }
      }
    } catch {}
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureSocialTables(sql, tenantSlug);

    const pageRows = await sql`
      SELECT *
      FROM social_bio_pages
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    const page = pageRows?.[0];
    if (page && page.is_published === false) {
      return NextResponse.json({ success: false, error: "Bio page is currently unpublished." }, { status: 404 });
    }

    const links = await sql`
      SELECT id, block_type, title, target_url, utm_source, utm_medium, utm_campaign, click_count
      FROM social_bio_links
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND is_active = TRUE
      ORDER BY sort_order ASC, created_at ASC;
    `;

    let shopProducts: any[] = [];
    if (page?.auto_sync_shop !== false) {
      const rawStorefront = (process.env.NEXT_PUBLIC_STOREFRONT_URL || "").replace(/\/+$/, "");
      const storefrontBase = rawStorefront || `https://${tenantSlug}.ofia.shop`;
      try {
        const invRows = await sql`
          SELECT sku, product_name, unit_price, image_url
          FROM shop_inventory
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND current_stock > 0
          ORDER BY updated_at DESC
          LIMIT 8;
        `;
        shopProducts = (invRows || []).map((r: any) => ({
          sku: String(r.sku),
          productName: String(r.product_name || r.sku),
          unitPrice: Number(r.unit_price ?? 0),
          imageUrl: String(r.image_url || ""),
          checkoutUrl: buildUtmUrl(`${storefrontBase}/products/${encodeURIComponent(r.sku)}`, {
            source: "social",
            medium: "bio_storefront",
            campaign: "link_in_bio",
          }),
        }));
      } catch {}
    }

    return NextResponse.json({
      success: true,
      tenantSlug,
      tenantName,
      tenantLogo,
      page: {
        headline: String(page?.headline || tenantName),
        bioText: String(page?.bio_text || "Shop our products, book services, or reach our team."),
        themeConfig: page?.theme_config || { primaryColor: "#E11D48", backgroundColor: "#0F172A" },
        autoSyncShop: page?.auto_sync_shop !== false,
        autoSyncCareers: Boolean(page?.auto_sync_careers),
        crmLeadFormEnabled: page?.crm_lead_form_enabled !== false,
      },
      links: (links || []).map((l: any) => ({
        id: String(l.id),
        blockType: String(l.block_type),
        title: String(l.title),
        targetUrl: buildUtmUrl(String(l.target_url), {
          source: l.utm_source || "social",
          medium: l.utm_medium || "bio",
          campaign: l.utm_campaign || "link_in_bio",
        }),
        clickCount: Number(l.click_count ?? 0),
      })),
      shopProducts,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load bio page" },
      { status: 500 }
    );
  }
}
