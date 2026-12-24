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

  const tenantRes = await resolveSocialTenant(request, body, "social_accounts");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_accounts")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (body.isDefault === true) {
    await sql`
      UPDATE social_brands
      SET is_default = FALSE
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;
  }

  const updated = await sql`
    UPDATE social_brands
    SET
      name = COALESCE(${body.name ?? null}, name),
      tagline = COALESCE(${body.tagline ?? null}, tagline),
      industry = COALESCE(${body.industry ?? null}, industry),
      logo_url = COALESCE(${body.logoUrl ?? null}, logo_url),
      primary_color = COALESCE(${body.primaryColor ?? null}, primary_color),
      secondary_color = COALESCE(${body.secondaryColor ?? null}, secondary_color),
      tone_of_voice = COALESCE(${body.toneOfVoice ?? null}, tone_of_voice),
      default_hashtags = COALESCE(${body.defaultHashtags ?? null}, default_hashtags),
      website_url = COALESCE(${body.websiteUrl ?? null}, website_url),
      is_default = COALESCE(${body.isDefault ?? null}, is_default),
      status = COALESCE(${body.status ?? null}, status),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  if (!updated || updated.length === 0) {
    return NextResponse.json({ success: false, error: "Brand not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, brand: updated[0] });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveSocialTenant(request, undefined, "social_accounts");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_accounts")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  await sql`
    UPDATE social_accounts
    SET brand_id = '', updated_at = NOW()
    WHERE brand_id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  await sql`
    DELETE FROM social_brands
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({ success: true });
}
