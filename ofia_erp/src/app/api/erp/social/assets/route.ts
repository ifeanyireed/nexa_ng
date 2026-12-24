import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { buildCloudinaryAspectVariants } from "@/lib/social-media";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_media_kit");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_media_kit")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const includeShop = url.searchParams.get("includeShop") === "true";

  try {
    const assetRows = await sql`
      SELECT id, tenant_slug, title, cloudinary_public_id, media_url, media_type,
             aspect_variants, brand_kit_config, linked_shop_sku, uploaded_by, created_at, updated_at
      FROM social_assets
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND media_type <> 'brand_kit'
      ORDER BY created_at DESC
      LIMIT 100;
    `;

    const brandKitRows = await sql`
      SELECT brand_kit_config, updated_at
      FROM social_assets
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND media_type = 'brand_kit'
      LIMIT 1;
    `;

    let shopPhotos: Array<{ sku: string; productName: string; imageUrl: string; currentStock: number; unitPrice: number }> = [];
    if (includeShop) {
      try {
        const invRows = await sql`
          SELECT sku, product_name, image_url, current_stock, unit_price
          FROM shop_inventory
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND image_url <> ''
          ORDER BY updated_at DESC
          LIMIT 50;
        `;
        shopPhotos = (invRows || []).map((r: any) => ({
          sku: String(r.sku),
          productName: String(r.product_name || r.sku),
          imageUrl: String(r.image_url),
          currentStock: Number(r.current_stock ?? 0),
          unitPrice: Number(r.unit_price ?? 0),
        }));
      } catch {
        // shop_inventory may not be provisioned yet
      }
    }

    return NextResponse.json({
      success: true,
      tenantSlug,
      assets: assetRows.map((a: any) => ({
        id: String(a.id),
        tenantSlug: String(a.tenant_slug),
        title: String(a.title || ""),
        cloudinaryPublicId: String(a.cloudinary_public_id || ""),
        mediaUrl: String(a.media_url),
        mediaType: String(a.media_type || "image"),
        aspectVariants: a.aspect_variants || {},
        linkedShopSku: String(a.linked_shop_sku || ""),
        uploadedBy: String(a.uploaded_by || ""),
        createdAt: a.created_at ? new Date(a.created_at).toISOString() : null,
      })),
      brandKit: brandKitRows?.[0]?.brand_kit_config || {
        primaryColor: "#E11D48",
        secondaryColor: "#111827",
        accentColor: "#F59E0B",
        fontHeading: "Inter",
        watermarkText: "",
        defaultHashtags: "",
      },
      shopPhotos,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load media library" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_media_kit");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_media_kit")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    if (body.action === "save_brand_kit") {
      const kitId = `brand_kit_${tenantSlug}`;
      const config = {
        primaryColor: String(body.primaryColor || "#E11D48"),
        secondaryColor: String(body.secondaryColor || "#111827"),
        accentColor: String(body.accentColor || "#F59E0B"),
        fontHeading: String(body.fontHeading || "Inter"),
        watermarkText: String(body.watermarkText || ""),
        defaultHashtags: String(body.defaultHashtags || ""),
      };

      await sql`
        INSERT INTO social_assets (
          id, tenant_slug, title, media_url, media_type, brand_kit_config, uploaded_by
        ) VALUES (
          ${kitId}, ${tenantSlug}, 'Brand Kit', '', 'brand_kit',
          ${JSON.stringify(config)}::jsonb, ${actor.id}
        )
        ON CONFLICT (id) DO UPDATE SET
          brand_kit_config = EXCLUDED.brand_kit_config,
          uploaded_by = EXCLUDED.uploaded_by,
          updated_at = NOW();
      `;

      return NextResponse.json({ success: true, brandKit: config });
    }

    const mediaUrl = String(body.mediaUrl || body.media_url || "").trim();
    if (!mediaUrl) {
      return NextResponse.json(
        { success: false, error: "mediaUrl is required" },
        { status: 400 }
      );
    }

    const id = `soc_asset_${randomUUID()}`;
    const title = String(body.title || "Social Media Asset").trim();
    const mediaType = String(body.mediaType || body.media_type || "image").trim();
    const cloudinaryPublicId = String(body.cloudinaryPublicId || "").trim();
    const linkedShopSku = String(body.linkedShopSku || body.linked_shop_sku || "").trim();
    const aspectVariants = buildCloudinaryAspectVariants(mediaUrl);

    const [created] = await sql`
      INSERT INTO social_assets (
        id, tenant_slug, title, cloudinary_public_id, media_url, media_type,
        aspect_variants, linked_shop_sku, uploaded_by
      ) VALUES (
        ${id}, ${tenantSlug}, ${title}, ${cloudinaryPublicId}, ${mediaUrl}, ${mediaType},
        ${JSON.stringify(aspectVariants)}::jsonb, ${linkedShopSku}, ${actor.id}
      )
      RETURNING *;
    `;

    return NextResponse.json({
      success: true,
      asset: {
        id: String(created.id),
        tenantSlug: String(created.tenant_slug),
        title: String(created.title || ""),
        cloudinaryPublicId: String(created.cloudinary_public_id || ""),
        mediaUrl: String(created.media_url),
        mediaType: String(created.media_type || "image"),
        aspectVariants: created.aspect_variants || {},
        linkedShopSku: String(created.linked_shop_sku || ""),
        uploadedBy: String(created.uploaded_by || ""),
        createdAt: created.created_at ? new Date(created.created_at).toISOString() : null,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save media asset" },
      { status: 500 }
    );
  }
}
