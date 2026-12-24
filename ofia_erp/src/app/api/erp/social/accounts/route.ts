import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";
import { encryptSocialToken, isSocialVaultConfigured } from "@/lib/social-vault";
import { listProviderStatuses, type SocialProviderKey } from "@/lib/social-adapters";

export const dynamic = "force-dynamic";

const ALLOWED_PLATFORMS = new Set<SocialProviderKey>([
  "instagram",
  "facebook",
  "tiktok",
  "x",
  "linkedin",
  "youtube",
  "whatsapp",
]);

function mapSafeAccountRow(row: any) {
  const expiresAt = row.token_expires_at ? new Date(row.token_expires_at) : null;
  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const isExpired = Boolean(expiresAt && expiresAt.getTime() <= now);
  const isExpiringSoon = Boolean(
    expiresAt && expiresAt.getTime() > now && expiresAt.getTime() - now <= sevenDaysMs
  );

  return {
    id: String(row.id),
    tenantSlug: String(row.tenant_slug),
    brandId: String(row.brand_id || ""),
    platform: String(row.platform),
    externalAccountId: String(row.external_account_id),
    accountHandle: String(row.account_handle || ""),
    displayName: String(row.display_name || ""),
    avatarUrl: String(row.avatar_url || ""),
    tokenExpiresAt: expiresAt ? expiresAt.toISOString() : null,
    hasAccessToken: Boolean(row.has_access_token),
    hasRefreshToken: Boolean(row.has_refresh_token),
    scopes: Array.isArray(row.scopes) ? row.scopes : [],
    status: isExpired ? "expired" : isExpiringSoon && row.status === "connected" ? "expiring" : String(row.status || "connected"),
    isExpiringSoon,
    isExpired,
    lastSyncedAt: row.last_synced_at ? new Date(row.last_synced_at).toISOString() : null,
    lastError: String(row.last_error || ""),
    metadata: row.metadata && typeof row.metadata === "object" ? row.metadata : {},
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_accounts");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_accounts")) {
    return NextResponse.json(
      { success: false, error: "Forbidden: insufficient permissions for Social Accounts." },
      { status: 403 }
    );
  }

  try {
    const url = new URL(request.url);
    const brandIdFilter = (url.searchParams.get("brandId") || "").trim();

    const rows = await sql`
      SELECT
        id, tenant_slug, COALESCE(brand_id, '') AS brand_id, platform, external_account_id, account_handle, display_name, avatar_url,
        (access_token_enc <> '') AS has_access_token,
        (refresh_token_enc <> '') AS has_refresh_token,
        token_expires_at, scopes, status, last_synced_at, last_error, metadata, created_at, updated_at
      FROM social_accounts
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND (${brandIdFilter} = '' OR brand_id = ${brandIdFilter})
      ORDER BY created_at DESC;
    `;

    const brandRows = await sql`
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

    const [totalAccountsRow] = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM social_accounts
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;

    const subState = await getTenantSubscriptionState(tenantSlug);
    const maxSocialAccounts = subState.plan.quotas.socialQuotas?.maxSocialAccounts ?? 5;
    const maxBrands = subState.plan.quotas.socialQuotas?.maxBrands ?? 2;

    return NextResponse.json({
      success: true,
      tenantSlug,
      accounts: rows.map(mapSafeAccountRow),
      brands: (brandRows || []).map((b: any) => ({
        id: String(b.id),
        tenantSlug: String(b.tenant_slug),
        name: String(b.name || ""),
        slug: String(b.slug || ""),
        tagline: String(b.tagline || ""),
        industry: String(b.industry || ""),
        logoUrl: String(b.logo_url || ""),
        primaryColor: String(b.primary_color || "#E11D48"),
        secondaryColor: String(b.secondary_color || "#0F172A"),
        toneOfVoice: String(b.tone_of_voice || "professional"),
        defaultHashtags: String(b.default_hashtags || ""),
        websiteUrl: String(b.website_url || ""),
        isDefault: Boolean(b.is_default),
        status: String(b.status || "active"),
        accountsCount: Number(b.accounts_count || 0),
        createdAt: b.created_at ? new Date(b.created_at).toISOString() : null,
      })),
      providers: listProviderStatuses(),
      quota: {
        used: Number(totalAccountsRow?.cnt || rows.length),
        limit: maxSocialAccounts,
      },
      brandQuota: {
        used: (brandRows || []).length,
        limit: maxBrands,
      },
      vaultConfigured: isSocialVaultConfigured(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch social accounts" },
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

  const tenantRes = await resolveSocialTenant(request, body, "social_accounts");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_accounts")) {
    return NextResponse.json(
      { success: false, error: "Forbidden: insufficient permissions to connect social accounts." },
      { status: 403 }
    );
  }

  const platform = String(body.platform || "").toLowerCase().trim() as SocialProviderKey;
  if (!ALLOWED_PLATFORMS.has(platform)) {
    return NextResponse.json(
      { success: false, error: "Unsupported social platform." },
      { status: 400 }
    );
  }

  const externalAccountId = String(body.externalAccountId || body.external_account_id || body.accountHandle || "").trim();
  const accountHandle = String(body.accountHandle || body.account_handle || externalAccountId).trim();
  const displayName = String(body.displayName || body.display_name || accountHandle).trim();

  if (!externalAccountId || !displayName) {
    return NextResponse.json(
      { success: false, error: "externalAccountId (or accountHandle) and displayName are required." },
      { status: 400 }
    );
  }

  try {
    const subState = await getTenantSubscriptionState(tenantSlug);
    const maxSocialAccounts = subState.plan.quotas.socialQuotas?.maxSocialAccounts ?? 5;

    const existingCountRows = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM social_accounts
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND NOT (platform = ${platform} AND external_account_id = ${externalAccountId});
    `;
    const otherAccountsCount = Number(existingCountRows?.[0]?.cnt || 0);
    if (otherAccountsCount >= maxSocialAccounts) {
      return NextResponse.json(
        {
          success: false,
          code: "QUOTA_EXCEEDED",
          error: `Social account limit reached for your ${subState.plan.name} plan (${otherAccountsCount}/${maxSocialAccounts}). Upgrade your plan to connect more channels.`,
        },
        { status: 402 }
      );
    }

    const rawAccessToken = String(body.accessToken || body.access_token || "").trim();
    const rawRefreshToken = String(body.refreshToken || body.refresh_token || "").trim();

    if ((rawAccessToken || rawRefreshToken) && !isSocialVaultConfigured()) {
      return NextResponse.json(
        {
          success: false,
          error: "SOCIAL_VAULT_SECRET is not configured on the server; cannot store encrypted tokens.",
        },
        { status: 503 }
      );
    }

    const accessTokenEnc = rawAccessToken ? encryptSocialToken(rawAccessToken) : "";
    const refreshTokenEnc = rawRefreshToken ? encryptSocialToken(rawRefreshToken) : "";
    const expiresAt = body.tokenExpiresAt ? new Date(body.tokenExpiresAt) : null;
    const scopes = Array.isArray(body.scopes) ? body.scopes : [];
    const id = `soc_acc_${randomUUID()}`;
    const brandId = String(body.brandId || body.brand_id || "").trim();

    const [saved] = await sql`
      INSERT INTO social_accounts (
        id, tenant_slug, tenant_id, brand_id, platform, external_account_id, account_handle, display_name,
        avatar_url, access_token_enc, refresh_token_enc, token_expires_at, scopes, status, last_synced_at, metadata
      ) VALUES (
        ${id}, ${tenantSlug}, ${subState.tenantId || ""}, ${brandId}, ${platform}, ${externalAccountId}, ${accountHandle}, ${displayName},
        ${String(body.avatarUrl || "")}, ${accessTokenEnc}, ${refreshTokenEnc},
        ${expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt.toISOString() : null},
        ${JSON.stringify(scopes)}::jsonb, 'connected', NOW(), ${JSON.stringify(body.metadata || {})}::jsonb
      )
      ON CONFLICT (LOWER(tenant_slug), platform, external_account_id)
      DO UPDATE SET
        brand_id = CASE WHEN EXCLUDED.brand_id <> '' THEN EXCLUDED.brand_id ELSE social_accounts.brand_id END,
        account_handle = EXCLUDED.account_handle,
        display_name = EXCLUDED.display_name,
        avatar_url = CASE WHEN EXCLUDED.avatar_url <> '' THEN EXCLUDED.avatar_url ELSE social_accounts.avatar_url END,
        access_token_enc = CASE WHEN EXCLUDED.access_token_enc <> '' THEN EXCLUDED.access_token_enc ELSE social_accounts.access_token_enc END,
        refresh_token_enc = CASE WHEN EXCLUDED.refresh_token_enc <> '' THEN EXCLUDED.refresh_token_enc ELSE social_accounts.refresh_token_enc END,
        token_expires_at = COALESCE(EXCLUDED.token_expires_at, social_accounts.token_expires_at),
        scopes = EXCLUDED.scopes,
        status = 'connected',
        last_error = '',
        last_synced_at = NOW(),
        updated_at = NOW()
      RETURNING
        id, tenant_slug, COALESCE(brand_id, '') AS brand_id, platform, external_account_id, account_handle, display_name, avatar_url,
        (access_token_enc <> '') AS has_access_token,
        (refresh_token_enc <> '') AS has_refresh_token,
        token_expires_at, scopes, status, last_synced_at, last_error, metadata, created_at, updated_at;
    `;

    return NextResponse.json({
      success: true,
      account: mapSafeAccountRow(saved),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to connect social account" },
      { status: 500 }
    );
  }
}
