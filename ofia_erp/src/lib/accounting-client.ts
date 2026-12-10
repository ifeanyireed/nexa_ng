const RESERVED_SUBDOMAINS = new Set([
  "www",
  "admin",
  "app",
  "api",
  "erp",
  "localhost",
  "ofia",
  "nexa",
  "vercel",
  "default",
]);

export function getClientTenantSlug(): string {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams(window.location.search);
  const fromQuery =
    params.get("tenant") ||
    params.get("tenant_slug") ||
    params.get("slug") ||
    params.get("tenantSlug") ||
    params.get("org") ||
    params.get("orgId") ||
    params.get("tenantId") ||
    params.get("org_id");
  if (fromQuery && fromQuery.trim()) {
    return fromQuery.trim().toLowerCase();
  }

  const host = window.location.hostname.toLowerCase();
  const hostParts = host.split(":")[0].split(".");
  const isLocal = host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
  const subdomain =
    (isLocal && hostParts.length > 1) || (!isLocal && hostParts.length > 2)
      ? hostParts[0].trim()
      : "";
  if (subdomain && !RESERVED_SUBDOMAINS.has(subdomain)) {
    return subdomain;
  }

  const cleanHost = host.split(":")[0].replace(/^www\./, "");
  if (cleanHost && cleanHost !== "ofia.ng" && cleanHost !== "localhost" && cleanHost !== "127.0.0.1") {
    const customPrefix = cleanHost.split(".")[0].trim();
    if (customPrefix && !RESERVED_SUBDOMAINS.has(customPrefix)) {
      return customPrefix;
    }
  }

  const fromStorage =
    localStorage.getItem("tenantSlug") ||
    localStorage.getItem("erp_tenant_slug") ||
    localStorage.getItem("nexa_tenant_slug") ||
    localStorage.getItem("tenant_slug") ||
    localStorage.getItem("nexa_org_id");
  if (fromStorage && fromStorage.trim()) {
    const cleanStorage = fromStorage.trim().toLowerCase();
    if (!RESERVED_SUBDOMAINS.has(cleanStorage)) {
      return cleanStorage;
    }
  }

  try {
    const storedUser = localStorage.getItem("erp_current_user");
    if (storedUser) {
      const parsed = JSON.parse(storedUser);
      if (parsed?.tenantSlug && typeof parsed.tenantSlug === "string" && parsed.tenantSlug.trim()) {
        return parsed.tenantSlug.trim().toLowerCase();
      }
      if (
        parsed?.company &&
        typeof parsed.company === "string" &&
        !["ofia", "ofia erp", "erp"].includes(parsed.company.toLowerCase().trim())
      ) {
        const companySlug = parsed.company.toLowerCase().trim().replace(/[^a-z0-9]/g, "");
        if (companySlug) return companySlug;
      }
      if (parsed?.email && typeof parsed.email === "string" && parsed.email.includes("@")) {
        const dom = parsed.email.split("@")[1]?.split(".")[0]?.toLowerCase().trim();
        if (
          dom &&
          !["gmail", "yahoo", "outlook", "hotmail", "icloud", ...RESERVED_SUBDOMAINS].includes(dom)
        ) {
          return dom;
        }
      }
    }
  } catch {}

  return "";
}

export async function accountingFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const tenant = getClientTenantSlug();
  const headers = new Headers(init.headers || {});
  if (tenant) {
    headers.set("x-tenant-slug", tenant);
  }
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const sep = path.includes("?") ? "&" : "?";
  const url = tenant ? `${path}${sep}tenant=${encodeURIComponent(tenant)}` : path;
  return fetch(url, {
    ...init,
    headers,
    cache: "no-store",
  });
}
