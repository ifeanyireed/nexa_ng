import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { encryptSocialToken, isSocialVaultConfigured } from "@/lib/social-vault";

export const dynamic = "force-dynamic";

export async function GET(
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

  const rows = await sql`
    SELECT
      id, tenant_slug, platform, external_account_id, account_handle, display_name, avatar_url,
      (access_token_enc <> '') AS has_access_token,
      (refresh_token_enc <> '') AS has_refresh_token,
      token_expires_at, scopes, status, last_synced_at, last_error, metadata, created_at, updated_at
    FROM social_accounts
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Social account not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, account: rows[0] });
}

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

  const rawAccessToken = String(body.accessToken || body.access_token || "").trim();
  const rawRefreshToken = String(body.refreshToken || body.refresh_token || "").trim();

  if ((rawAccessToken || rawRefreshToken) && !isSocialVaultConfigured()) {
    return NextResponse.json(
      { success: false, error: "SOCIAL_VAULT_SECRET is not configured on the server." },
      { status: 503 }
    );
  }

  const accessTokenEnc = rawAccessToken ? encryptSocialToken(rawAccessToken) : null;
  const refreshTokenEnc = rawRefreshToken ? encryptSocialToken(rawRefreshToken) : null;

  const rows = await sql`
    UPDATE social_accounts
    SET
      display_name = COALESCE(${body.displayName ?? null}, display_name),
      account_handle = COALESCE(${body.accountHandle ?? null}, account_handle),
      status = COALESCE(${body.status ?? null}, status),
      access_token_enc = COALESCE(${accessTokenEnc}, access_token_enc),
      refresh_token_enc = COALESCE(${refreshTokenEnc}, refresh_token_enc),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING
      id, tenant_slug, platform, external_account_id, account_handle, display_name, avatar_url,
      (access_token_enc <> '') AS has_access_token,
      (refresh_token_enc <> '') AS has_refresh_token,
      token_expires_at, scopes, status, last_synced_at, last_error, metadata, created_at, updated_at;
  `;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Social account not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, account: rows[0] });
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

  const deleted = await sql`
    DELETE FROM social_accounts
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING id;
  `;

  if (!deleted || deleted.length === 0) {
    return NextResponse.json({ success: false, error: "Social account not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, deletedId: id });
}
