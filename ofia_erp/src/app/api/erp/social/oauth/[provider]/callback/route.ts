import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "crypto";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { ensureSocialTables } from "@/lib/social-db";
import { getSocialAdapter, type SocialProviderKey } from "@/lib/social-adapters";
import { encryptSocialToken } from "@/lib/social-vault";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";
import { buildTenantKey, redisGet, redisDel } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider: rawProvider } = await params;
  const provider = (rawProvider || "").toLowerCase().trim() as SocialProviderKey;

  const url = new URL(request.url);
  const configuredAppUrl = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  const origin = configuredAppUrl || url.origin;

  const redirectWithError = (msg: string) => {
    const dest = new URL("/erp/admin/social/accounts", origin);
    dest.searchParams.set("error", msg);
    const resp = NextResponse.redirect(dest);
    resp.cookies.set("ofia_social_oauth_state", "", { path: "/", maxAge: 0 });
    return resp;
  };

  const oauthError = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (oauthError) {
    return redirectWithError(`OAuth authorization cancelled or failed: ${oauthError}`);
  }

  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (!code || !state) {
    return redirectWithError("Missing OAuth authorization code or state.");
  }

  // Resolve state from signed cookie first to know tenantSlug, then verify against Redis
  let statePayload: any = null;
  const cookieRaw = request.cookies.get("ofia_social_oauth_state")?.value;
  if (cookieRaw) {
    try {
      const parsed = JSON.parse(cookieRaw);
      if (parsed && parsed.state === state && parsed.provider === provider) {
        statePayload = parsed;
      }
    } catch {}
  }

  if (statePayload?.tenantSlug) {
    const redisKey = buildTenantKey("social", statePayload.tenantSlug, "oauth", state);
    const redisData = await redisGet<any>(redisKey);
    if (redisData && redisData.tenantSlug === statePayload.tenantSlug) {
      statePayload = redisData;
      await redisDel(redisKey);
    }
  }

  if (!statePayload || !statePayload.tenantSlug || statePayload.provider !== provider) {
    return redirectWithError("Invalid or expired OAuth state. Please try connecting again.");
  }

  const tenantSlug = String(statePayload.tenantSlug).toLowerCase().trim();
  const adapter = getSocialAdapter(provider);
  if (!adapter) {
    return redirectWithError(`Unsupported OAuth provider '${provider}'.`);
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureSocialTables(sql, tenantSlug);

    const tokenBundle = await adapter.exchangeCode(
      code,
      statePayload.redirectUri,
      statePayload.codeVerifier || undefined
    );
    const profile = await adapter.fetchProfile(tokenBundle.accessToken);

    const subState = await getTenantSubscriptionState(tenantSlug);
    const maxSocialAccounts = subState.plan.quotas.socialQuotas?.maxSocialAccounts ?? 5;

    const existingRows = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM social_accounts
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND NOT (platform = ${provider} AND external_account_id = ${profile.externalAccountId});
    `;
    const otherCount = Number(existingRows?.[0]?.cnt || 0);
    if (otherCount >= maxSocialAccounts) {
      return redirectWithError(
        `Social account quota reached (${otherCount}/${maxSocialAccounts}) for your ${subState.plan.name} plan.`
      );
    }

    const accessTokenEnc = encryptSocialToken(tokenBundle.accessToken);
    const refreshTokenEnc = tokenBundle.refreshToken
      ? encryptSocialToken(tokenBundle.refreshToken)
      : "";
    const tokenExpiresAt = tokenBundle.expiresInSeconds
      ? new Date(Date.now() + tokenBundle.expiresInSeconds * 1000).toISOString()
      : null;

    const id = `soc_acc_${randomUUID()}`;
    const brandId = String(statePayload.brandId || "").trim();
    await sql`
      INSERT INTO social_accounts (
        id, tenant_slug, tenant_id, brand_id, platform, external_account_id, account_handle, display_name,
        avatar_url, access_token_enc, refresh_token_enc, token_expires_at, scopes, status, last_synced_at, metadata
      ) VALUES (
        ${id}, ${tenantSlug}, ${subState.tenantId || ""}, ${brandId}, ${provider}, ${profile.externalAccountId},
        ${profile.accountHandle}, ${profile.displayName}, ${profile.avatarUrl || ""},
        ${accessTokenEnc}, ${refreshTokenEnc}, ${tokenExpiresAt},
        ${JSON.stringify(tokenBundle.scopes || [])}::jsonb, 'connected', NOW(),
        ${JSON.stringify(profile.metadata || {})}::jsonb
      )
      ON CONFLICT (LOWER(tenant_slug), platform, external_account_id)
      DO UPDATE SET
        brand_id = CASE WHEN EXCLUDED.brand_id <> '' THEN EXCLUDED.brand_id ELSE social_accounts.brand_id END,
        account_handle = EXCLUDED.account_handle,
        display_name = EXCLUDED.display_name,
        avatar_url = CASE WHEN EXCLUDED.avatar_url <> '' THEN EXCLUDED.avatar_url ELSE social_accounts.avatar_url END,
        access_token_enc = EXCLUDED.access_token_enc,
        refresh_token_enc = CASE WHEN EXCLUDED.refresh_token_enc <> '' THEN EXCLUDED.refresh_token_enc ELSE social_accounts.refresh_token_enc END,
        token_expires_at = EXCLUDED.token_expires_at,
        scopes = EXCLUDED.scopes,
        status = 'connected',
        last_error = '',
        last_synced_at = NOW(),
        updated_at = NOW();
    `;

    const destPath =
      statePayload.returnTo === "wizard"
        ? "/erp/admin/social/wizard"
        : "/erp/admin/social/accounts";
    const dest = new URL(destPath, origin);
    if (statePayload.returnTo === "wizard") {
      dest.searchParams.set("step", "2");
      if (brandId) dest.searchParams.set("brandId", brandId);
    }
    dest.searchParams.set("connected", provider);
    dest.searchParams.set("tenant", tenantSlug);
    const resp = NextResponse.redirect(dest);
    resp.cookies.set("ofia_social_oauth_state", "", { path: "/", maxAge: 0 });
    return resp;
  } catch (err: any) {
    return redirectWithError(err?.message || "Failed to complete OAuth connection.");
  }
}
