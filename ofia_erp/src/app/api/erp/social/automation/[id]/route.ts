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

  const tenantRes = await resolveSocialTenant(request, body, "social_automation");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_automation")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const keywordsJson =
    body.keywords !== undefined
      ? JSON.stringify(
          Array.isArray(body.keywords)
            ? body.keywords
            : String(body.keywords)
                .split(",")
                .map((k: string) => k.trim())
                .filter(Boolean)
        )
      : null;

  const rows = await sql`
    UPDATE social_automation_rules
    SET
      name = COALESCE(${body.name ?? null}, name),
      trigger_surface = COALESCE(${body.triggerSurface ?? null}, trigger_surface),
      keywords = COALESCE(${keywordsJson}::jsonb, keywords),
      match_mode = COALESCE(${body.matchMode ?? null}, match_mode),
      public_reply_template = COALESCE(${body.publicReplyTemplate ?? null}, public_reply_template),
      dm_reply_template = COALESCE(${body.dmReplyTemplate ?? null}, dm_reply_template),
      linked_shop_sku = COALESCE(${body.linkedShopSku ?? null}, linked_shop_sku),
      storefront_checkout_url = COALESCE(${body.storefrontCheckoutUrl ?? null}, storefront_checkout_url),
      cooldown_minutes = COALESCE(${body.cooldownMinutes ?? null}, cooldown_minutes),
      is_active = COALESCE(${typeof body.isActive === "boolean" ? body.isActive : null}, is_active),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Rule not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, rule: rows[0] });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveSocialTenant(request, undefined, "social_automation");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_automation")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const deleted = await sql`
    DELETE FROM social_automation_rules
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING id;
  `;

  if (!deleted || deleted.length === 0) {
    return NextResponse.json({ success: false, error: "Rule not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, deletedId: id });
}
