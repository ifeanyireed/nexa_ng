import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { buildUtmUrl } from "@/lib/social-automation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_catalog_sync");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_catalog_sync")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rawStorefront = (process.env.NEXT_PUBLIC_STOREFRONT_URL || "").replace(/\/+$/, "");
  const storefrontBaseUrl = rawStorefront || `https://${tenantSlug}.ofia.shop`;

  let products: any[] = [];
  try {
    const rows = await sql`
      SELECT sku, product_name, category, unit_price, current_stock, status, image_url
      FROM shop_inventory
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY updated_at DESC
      LIMIT 80;
    `;
    products = (rows || []).map((r: any) => {
      const sku = String(r.sku || "");
      const baseCheckout = `${storefrontBaseUrl}/products/${encodeURIComponent(sku)}`;
      return {
        sku,
        productName: String(r.product_name || sku),
        category: String(r.category || "General"),
        unitPrice: Number(r.unit_price ?? 0),
        currentStock: Number(r.current_stock ?? 0),
        status: String(r.status || "IN_STOCK"),
        imageUrl: String(r.image_url || ""),
        checkoutUrl: buildUtmUrl(baseCheckout, {
          source: "social",
          medium: "organic_post",
          campaign: `sku_${sku.toLowerCase()}`,
        }),
      };
    });
  } catch {
    // shop_inventory may not be provisioned yet
  }

  return NextResponse.json({
    success: true,
    tenantSlug,
    storefrontBaseUrl,
    products,
  });
}
