import { neon } from "@neondatabase/serverless";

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

const globalForErpTenantDb = globalThis as typeof globalThis & {
  __ofiaErpDbConfigCache?: Map<string, { config: TenantDbConfig; expiresAt: number }>;
  __ofiaErpClientPool?: Map<string, any>;
  __ofiaErpInflightLookups?: Map<string, Promise<TenantDbConfig>>;
};

const dbConfigCache =
  globalForErpTenantDb.__ofiaErpDbConfigCache ??
  (globalForErpTenantDb.__ofiaErpDbConfigCache = new Map<
    string,
    { config: TenantDbConfig; expiresAt: number }
  >());

const clientPool =
  globalForErpTenantDb.__ofiaErpClientPool ??
  (globalForErpTenantDb.__ofiaErpClientPool = new Map<string, any>());

const inflightLookups =
  globalForErpTenantDb.__ofiaErpInflightLookups ??
  (globalForErpTenantDb.__ofiaErpInflightLookups = new Map<string, Promise<TenantDbConfig>>());

const TRANSIENT_NETWORK_CODES = new Set([
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EAI_AGAIN",
  "ENOTFOUND",
]);

export function isTransientDbNetworkError(err: unknown): boolean {
  let current: any = err;
  for (let depth = 0; depth < 4 && current; depth++) {
    const code = typeof current.code === "string" ? current.code : "";
    const name = typeof current.name === "string" ? current.name : "";
    const message = typeof current.message === "string" ? current.message.toLowerCase() : "";

    if (
      TRANSIENT_NETWORK_CODES.has(code) ||
      name === "ConnectTimeoutError" ||
      message.includes("fetch failed") ||
      message.includes("connect timeout")
    ) {
      return true;
    }

    current = current.sourceError ?? current.cause;
  }
  return false;
}

function getRegistrySql() {
  if (!MASTER_REGISTRY_URL) {
    throw new Error(
      "[ERP DB Resolver] Master registry database URL is not configured (DATABASE_URL / POSTGRES_URL / NEON_DATABASE_URL)."
    );
  }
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
    throw new Error("[ERP DB Resolver] Tenant slug is required to resolve dedicated database connection.");
  }

  const cached = dbConfigCache.get(cleanSlug);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.config;
  }

  const existingLookup = inflightLookups.get(cleanSlug);
  if (existingLookup) {
    return existingLookup;
  }

  const lookupPromise = (async (): Promise<TenantDbConfig> => {
    const registrySql = getRegistrySql();
    const strippedDomain = cleanSlug.replace(/^www\./, "");
    const wwwDomain = `www.${strippedDomain}`;

    const fetchFromRegistry = async () =>
      registrySql`
        SELECT slug, vertical, db_mode, database_url, is_custom_db
        FROM platform_tenants
        WHERE LOWER(slug) = ${cleanSlug}
           OR REPLACE(LOWER(slug), '-', '') = REPLACE(${cleanSlug}, '-', '')
           OR LOWER(domain) = ${cleanSlug}
           OR LOWER(domain) = ${strippedDomain}
           OR LOWER(domain) = ${wwwDomain}
           OR REPLACE(REPLACE(LOWER(domain), 'https://', ''), 'http://', '') = ${strippedDomain}
        LIMIT 1;
      `;

    try {
      let rows: any[];
      try {
        rows = await fetchFromRegistry();
      } catch (firstErr) {
        if (!isTransientDbNetworkError(firstErr)) {
          throw firstErr;
        }
        await new Promise((resolve) => setTimeout(resolve, 400));
        rows = await fetchFromRegistry();
      }

      if (rows && rows.length > 0) {
        const row = rows[0];
        const dedicatedUrl = (row.database_url || "").trim();
        if (!dedicatedUrl) {
          throw new Error(
            `[ERP DB Resolver] No dedicated database_url configured for tenant '${cleanSlug}' in platform_tenants.`
          );
        }

        const resolvedNow = Date.now();
        const config: TenantDbConfig = {
          tenantSlug: row.slug || cleanSlug,
          dbMode: "DEDICATED",
          connectionString: dedicatedUrl,
          vertical: row.vertical || undefined,
          isCustom: true,
          resolvedAt: new Date().toISOString(),
        };

        dbConfigCache.set(cleanSlug, { config, expiresAt: resolvedNow + 60000 });
        if (config.tenantSlug && config.tenantSlug.toLowerCase() !== cleanSlug) {
          dbConfigCache.set(config.tenantSlug.toLowerCase(), {
            config,
            expiresAt: resolvedNow + 60000,
          });
        }
        return config;
      }
    } catch (err) {
      if (cached && cached.config.dbMode === "DEDICATED" && isTransientDbNetworkError(err)) {
        console.warn(
          `[ERP DB Resolver] Transient registry timeout for tenant '${cleanSlug}'; reusing cached DEDICATED config for 30s.`
        );
        dbConfigCache.set(cleanSlug, { config: cached.config, expiresAt: Date.now() + 30000 });
        return cached.config;
      }
      console.error(`[ERP DB Resolver] Lookup failed for tenant '${cleanSlug}' in registry:`, err);
      throw err;
    }

    throw new Error(
      `[ERP DB Resolver] No dedicated database_url configured for tenant '${cleanSlug}' in platform_tenants.`
    );
  })();

  inflightLookups.set(cleanSlug, lookupPromise);
  try {
    return await lookupPromise;
  } finally {
    inflightLookups.delete(cleanSlug);
  }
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
      console.error(`[ERP DB Resolver] Failed to initialize dedicated client for tenant '${tenantSlug}':`, err);
      throw err;
    }
  }

  return clientPool.get(connStr);
}

export async function resolveCanonicalTenantSlug(slugOrDomain: string): Promise<string> {
  const config = await getTenantDatabaseConfig(slugOrDomain);
  return config.tenantSlug;
}

export function invalidateTenantDbCache(tenantSlug: string) {
  const cleanSlug = (tenantSlug || "").toLowerCase().trim();
  if (!cleanSlug) return;
  const stripped = cleanSlug.replace(/^www\./, "");
  const variants = new Set([cleanSlug, stripped, `www.${stripped}`]);
  for (const key of variants) {
    dbConfigCache.delete(key);
    inflightLookups.delete(key);
  }
  for (const [key, entry] of dbConfigCache.entries()) {
    if (entry.config.tenantSlug.toLowerCase() === cleanSlug) {
      dbConfigCache.delete(key);
      inflightLookups.delete(key);
    }
  }
}
