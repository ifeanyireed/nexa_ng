import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { MASTER_CONNECTION_STRING, getTenantSql } from "@/lib/tenant-db-resolver";
import { ensureSocialTables } from "@/lib/social-db";
import { getSocialAdapter } from "@/lib/social-adapters";
import { decryptSocialToken, encryptSocialToken, isSocialVaultConfigured } from "@/lib/social-vault";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  if (!cronSecret) {
    return NextResponse.json(
      { success: false, error: "CRON_SECRET is not configured on the server." },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  if (!isSocialVaultConfigured()) {
    return NextResponse.json(
      { success: false, error: "SOCIAL_VAULT_SECRET is not configured." },
      { status: 503 }
    );
  }

  const url = new URL(request.url);
  const targetTenant = (url.searchParams.get("tenant") || "").toLowerCase().trim();

  let tenantSlugs: string[] = [];
  if (targetTenant) {
    tenantSlugs = [targetTenant];
  } else if (MASTER_CONNECTION_STRING) {
    const masterSql = neon(MASTER_CONNECTION_STRING);
    const rows = await masterSql`
      SELECT slug
      FROM platform_tenants
      WHERE (erp_modules->>'social') = 'true';
    `;
    tenantSlugs = rows.map((r: any) => String(r.slug).toLowerCase().trim()).filter(Boolean);
  }

  let refreshed = 0;
  let markedExpired = 0;
  const errors: Array<{ tenantSlug: string; accountId: string; error: string }> = [];

  for (const tenantSlug of tenantSlugs) {
    try {
      const sql = await getTenantSql(tenantSlug);
      await ensureSocialTables(sql, tenantSlug);

      const expiringAccounts = await sql`
        SELECT id, platform, refresh_token_enc
        FROM social_accounts
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND status IN ('connected', 'expiring')
          AND refresh_token_enc <> ''
          AND token_expires_at IS NOT NULL
          AND token_expires_at <= NOW() + INTERVAL '48 hours';
      `;

      for (const acc of expiringAccounts) {
        const adapter = getSocialAdapter(acc.platform);
        if (!adapter) continue;

        try {
          const decryptedRefresh = decryptSocialToken(acc.refresh_token_enc);
          const nextBundle = await adapter.refreshToken(decryptedRefresh);
          const nextAccessEnc = encryptSocialToken(nextBundle.accessToken);
          const nextRefreshEnc = nextBundle.refreshToken
            ? encryptSocialToken(nextBundle.refreshToken)
            : acc.refresh_token_enc;
          const nextExpiresAt = nextBundle.expiresInSeconds
            ? new Date(Date.now() + nextBundle.expiresInSeconds * 1000).toISOString()
            : null;

          await sql`
            UPDATE social_accounts
            SET
              access_token_enc = ${nextAccessEnc},
              refresh_token_enc = ${nextRefreshEnc},
              token_expires_at = COALESCE(${nextExpiresAt}, token_expires_at),
              status = 'connected',
              last_error = '',
              last_synced_at = NOW(),
              updated_at = NOW()
            WHERE id = ${acc.id}
              AND LOWER(tenant_slug) = ${tenantSlug};
          `;
          refreshed++;
        } catch (refreshErr: any) {
          await sql`
            UPDATE social_accounts
            SET
              status = 'expired',
              last_error = ${String(refreshErr?.message || "Token refresh failed")},
              updated_at = NOW()
            WHERE id = ${acc.id}
              AND LOWER(tenant_slug) = ${tenantSlug};
          `;
          markedExpired++;
          errors.push({
            tenantSlug,
            accountId: String(acc.id),
            error: String(refreshErr?.message || "Token refresh failed"),
          });
        }
      }
    } catch (tenantErr: any) {
      errors.push({
        tenantSlug,
        accountId: "*",
        error: String(tenantErr?.message || "Tenant DB error"),
      });
    }
  }

  return NextResponse.json({
    success: true,
    tenantsScanned: tenantSlugs.length,
    refreshed,
    markedExpired,
    errors,
  });
}
