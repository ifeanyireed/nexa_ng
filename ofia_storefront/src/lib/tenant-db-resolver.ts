import { neon } from "@neondatabase/serverless";
import { buildGlobalKey, redisGet, redisSet, redisDel } from "./redis";

export interface TenantDbConfig {
  tenantSlug: string;
  dbMode: "DEDICATED";
  connectionString: string;
  vertical?: string;
  isCustom: boolean;
  resolvedAt: string;
}

export const MASTER_REGISTRY_URL =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.NEON_DATABASE_URL ||
  "";

export const MASTER_CONNECTION_STRING = MASTER_REGISTRY_URL;

const dbConfigCache = new Map<string, { config: TenantDbConfig; expiresAt: number }>();
const clientPool = new Map<string, any>();

function getRegistrySql() {
  if (!clientPool.has(MASTER_REGISTRY_URL)) {
    clientPool.set(MASTER_REGISTRY_URL, neon(MASTER_REGISTRY_URL));
  }
  return clientPool.get(MASTER_REGISTRY_URL);
}

/**
 * Dynamically resolves the DEDICATED database connection configuration for a tenant.
 * Strict Database-Per-Tenant Architecture: Every tenant has an isolated, standalone
 * PostgreSQL database URL configured in ofia_admin under Tenant Management.
 */
export async function getTenantDatabaseConfig(tenantSlug: string): Promise<TenantDbConfig> {
  const cleanSlug = (tenantSlug || "").toLowerCase().trim();

  if (!cleanSlug) {
    throw new Error("[Storefront DB Resolver] Tenant slug is required to resolve dedicated database connection.");
  }

  const cached = dbConfigCache.get(cleanSlug);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.config;
  }

  // Check Redis cache (shared across serverless instances)
  const redisCacheKey = buildGlobalKey("storefront", "tenant_db", cleanSlug);
  try {
    const redisCached = await redisGet<TenantDbConfig>(redisCacheKey);
    if (redisCached && redisCached.connectionString) {
      dbConfigCache.set(cleanSlug, { config: redisCached, expiresAt: now + 60000 });
      return redisCached;
    }
  } catch (err) {
    // Fail-open: proceed to Neon DB lookup
  }

  const registrySql = getRegistrySql();
  const strippedDomain = cleanSlug.replace(/^www\./, "");
  const wwwDomain = `www.${strippedDomain}`;

  try {
    const rows = await registrySql`
      SELECT slug, vertical, db_mode, database_url, is_custom_db
      FROM platform_tenants
      WHERE LOWER(slug) = ${cleanSlug}
         OR REPLACE(LOWER(slug), '-', '') = REPLACE(${cleanSlug}, '-', '')
         OR LOWER(domain) = ${cleanSlug}
         OR LOWER(domain) = ${strippedDomain}
         OR LOWER(domain) = ${wwwDomain}
      LIMIT 1;
    `;

    if (rows && rows.length > 0) {
      const row = rows[0];
      const dedicatedUrl = (row.database_url || "").trim();
      if (!dedicatedUrl) {
        throw new Error(
          `[Storefront DB Resolver] No dedicated database_url configured for tenant '${cleanSlug}' in platform_tenants.`
        );
      }

      const config: TenantDbConfig = {
        tenantSlug: row.slug || cleanSlug,
        dbMode: "DEDICATED",
        connectionString: dedicatedUrl,
        vertical: row.vertical || undefined,
        isCustom: true,
        resolvedAt: new Date().toISOString(),
      };

      dbConfigCache.set(cleanSlug, { config, expiresAt: now + 60000 });
      // Cache in Redis with 60-second TTL for fast credential rotation propagation
      await redisSet(redisCacheKey, config, 60);
      return config;
    }
  } catch (err) {
    console.error(`[Storefront DB Resolver] Lookup failed for tenant '${cleanSlug}' in registry:`, err);
    throw err;
  }

  throw new Error(
    `[Storefront DB Resolver] No dedicated database_url configured for tenant '${cleanSlug}' in platform_tenants.`
  );
}

/**
 * Returns a Neon SQL tagged template query client connected STRICTLY to
 * the tenant's dedicated database.
 */
export async function getTenantSql(tenantSlug: string): Promise<any> {
  const config = await getTenantDatabaseConfig(tenantSlug);
  const connStr = config.connectionString;

  if (!clientPool.has(connStr)) {
    try {
      clientPool.set(connStr, neon(connStr));
    } catch (err) {
      console.error(`[Storefront DB Resolver] Failed to initialize dedicated client for tenant '${tenantSlug}':`, err);
      throw err;
    }
  }

  return clientPool.get(connStr);
}

export function invalidateTenantDbCache(tenantSlug: string) {
  const cleanSlug = (tenantSlug || "").toLowerCase().trim();
  dbConfigCache.delete(cleanSlug);
  const redisCacheKey = buildGlobalKey("storefront", "tenant_db", cleanSlug);
  redisDel(redisCacheKey).catch((err) =>
    console.warn(`⚠️ [Redis] Failed to invalidate '${redisCacheKey}':`, err)
  );
}
