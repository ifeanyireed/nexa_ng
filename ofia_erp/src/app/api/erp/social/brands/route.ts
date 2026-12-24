import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";

export const dynamic = "force-dynamic";

function mapBrandRow(row: any) {
  return {
    id: String(row.id),
    tenantSlug: String(row.tenant_slug),
    name: String(row.name || ""),
    slug: String(row.slug || ""),
    tagline: String(row.tagline || ""),
    industry: String(row.industry || ""),
    logoUrl: String(row.logo_url || ""),
    primaryColor: String(row.primary_color || "#E11D48"),
    secondaryColor: String(row.secondary_color || "#0F172A"),
    toneOfVoice: String(row.tone_of_voice || "professional"),
    defaultHashtags: String(row.default_hashtags || ""),
    websiteUrl: String(row.website_url || ""),
    isDefault: Boolean(row.is_default),
    status: String(row.status || "active"),
    accountsCount: Number(row.accounts_count || 0),
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
  };
}

function toKebabSlug(input: string): string {
  return (input || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_accounts");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_accounts")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rows = await sql`
    SELECT
      b.*,
      COALESCE((
        SELECT COUNT(*)::int
        FROM social_accounts a
        WHERE LOWER(a.tenant_slug) = LOWER(b.tenant_slug)
          AND a.brand_id = b.id
      ), 0) AS accounts_count
    FROM social_brands b
    WHERE LOWER(b.tenant_slug) = ${tenantSlug}
    ORDER BY b.is_default DESC, b.created_at ASC;
  `;

  const subState = await getTenantSubscriptionState(tenantSlug);
  const maxBrands = subState.plan.quotas.socialQuotas?.maxBrands ?? 2;

  return NextResponse.json({
    success: true,
    tenantSlug,
    planTier: subState.planTier,
    planName: subState.plan.name,
    brands: (rows || []).map(mapBrandRow),
    quota: {
      used: (rows || []).length,
      limit: maxBrands,
    },
  });
}

export async function POST(request: Request) {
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

  const name = String(body.name || "").trim();
  if (!name) {
    return NextResponse.json({ success: false, error: "Brand name is required" }, { status: 400 });
  }

  const slug = toKebabSlug(String(body.slug || name)) || `brand-${randomUUID().slice(0, 6)}`;

  const subState = await getTenantSubscriptionState(tenantSlug);
  const maxBrands = subState.plan.quotas.socialQuotas?.maxBrands ?? 2;

  const [countRow] = await sql`
    SELECT COUNT(*)::int AS cnt
    FROM social_brands
    WHERE LOWER(tenant_slug) = ${tenantSlug};
  `;
  const usedCount = Number(countRow?.cnt || 0);
  if (usedCount >= maxBrands) {
    return NextResponse.json(
      {
        success: false,
        code: "QUOTA_EXCEEDED",
        error: `Brand workspace limit reached for your ${subState.plan.name} plan (${usedCount}/${maxBrands}). Upgrade your plan to add more brands.`,
      },
      { status: 402 }
    );
  }

  const dup = await sql`
    SELECT id FROM social_brands
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND LOWER(slug) = ${slug}
    LIMIT 1;
  `;
  if (dup && dup.length > 0) {
    return NextResponse.json(
      { success: false, error: `A brand with slug '${slug}' already exists.` },
      { status: 409 }
    );
  }

  const id = `soc_brand_${randomUUID()}`;
  const isDefault = usedCount === 0 || Boolean(body.isDefault);

  const [created] = await sql`
    INSERT INTO social_brands (
      id, tenant_slug, tenant_id, name, slug, tagline, industry, logo_url,
      primary_color, secondary_color, tone_of_voice, default_hashtags, website_url, is_default, status
    ) VALUES (
      ${id}, ${tenantSlug}, ${subState.tenantId || ""}, ${name}, ${slug},
      ${String(body.tagline || "")}, ${String(body.industry || "")},
      ${String(body.logoUrl || "")}, ${String(body.primaryColor || "#E11D48")},
      ${String(body.secondaryColor || "#0F172A")}, ${String(body.toneOfVoice || "professional")},
      ${String(body.defaultHashtags || "")}, ${String(body.websiteUrl || "")},
      ${isDefault}, 'active'
    )
    RETURNING *, 0::int AS accounts_count;
  `;

  return NextResponse.json({
    success: true,
    brand: mapBrandRow(created),
  });
}
