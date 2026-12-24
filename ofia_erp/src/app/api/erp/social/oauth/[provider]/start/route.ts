import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import {
  getSocialAdapter,
  isProviderConfigured,
  generatePkcePair,
  type SocialProviderKey,
} from "@/lib/social-adapters";
import { buildTenantKey, redisSet } from "@/lib/redis";
import { isSocialVaultConfigured } from "@/lib/social-vault";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider: rawProvider } = await params;
  const provider = (rawProvider || "").toLowerCase().trim() as SocialProviderKey;

  const tenantRes = await resolveSocialTenant(request, undefined, "social_accounts");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_accounts")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (!isSocialVaultConfigured()) {
    return NextResponse.json(
      {
        success: false,
        error: "SOCIAL_VAULT_SECRET is not configured on the server.",
      },
      { status: 503 }
    );
  }

  const adapter = getSocialAdapter(provider);
  if (!adapter) {
    return NextResponse.json(
      {
        success: false,
        error: `OAuth flow is not supported for '${provider}'. Use manual API token connection instead.`,
      },
      { status: 400 }
    );
  }

  const envCheck = isProviderConfigured(provider);
  if (!envCheck.configured) {
    return NextResponse.json(
      {
        success: false,
        error: `Provider '${provider}' OAuth app credentials are not configured.`,
        missingEnvVars: envCheck.missingEnvVars,
      },
      { status: 503 }
    );
  }

  const reqUrl = new URL(request.url);
  const configuredAppUrl = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  const origin = configuredAppUrl || reqUrl.origin;
  const redirectUri = `${origin}/api/erp/social/oauth/${encodeURIComponent(provider)}/callback`;

  const state = crypto.randomBytes(24).toString("hex");
  const pkce = provider === "x" ? generatePkcePair() : null;
  const brandId = (reqUrl.searchParams.get("brandId") || "").trim();
  const returnTo = reqUrl.searchParams.get("returnTo") === "wizard" ? "wizard" : "accounts";

  const statePayload = {
    tenantSlug,
    provider,
    brandId,
    returnTo,
    actorId: actor.id,
    codeVerifier: pkce?.codeVerifier || "",
    redirectUri,
    createdAt: Date.now(),
  };

  // Store state in Upstash Redis with 10-minute TTL
  const redisKey = buildTenantKey("social", tenantSlug, "oauth", state);
  await redisSet(redisKey, statePayload, 600);

  const authUrl = adapter.getAuthUrl(state, redirectUri, pkce?.codeChallenge);

  const shouldRedirect = reqUrl.searchParams.get("redirect") === "true";
  const response = shouldRedirect
    ? NextResponse.redirect(authUrl)
    : NextResponse.json({ success: true, provider, authUrl, state });

  // Also set HttpOnly fallback cookie for local dev environments without Redis
  response.cookies.set(
    "ofia_social_oauth_state",
    JSON.stringify({ ...statePayload, state }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      path: "/",
      maxAge: 600,
    }
  );

  return response;
}
