import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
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

  const rows = await sql`
    UPDATE social_assets
    SET
      title = COALESCE(${body.title ?? null}, title),
      linked_shop_sku = COALESCE(${body.linkedShopSku ?? null}, linked_shop_sku),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
      AND media_type <> 'brand_kit'
    RETURNING *;
  `;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Asset not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, asset: rows[0] });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveSocialTenant(request, undefined, "social_media_kit");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_media_kit")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const deleted = await sql`
    DELETE FROM social_assets
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
      AND media_type <> 'brand_kit'
    RETURNING id;
  `;

  if (!deleted || deleted.length === 0) {
    return NextResponse.json({ success: false, error: "Asset not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, deletedId: id });
}
