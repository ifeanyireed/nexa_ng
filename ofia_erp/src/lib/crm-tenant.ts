export function getValidatedTenantSlug(request: Request, body?: any): string {
  // 1. Strict Request Header 'x-tenant-slug'
  const headerSlug = request.headers.get("x-tenant-slug");
  if (headerSlug && headerSlug.trim()) {
    return headerSlug.trim().toLowerCase();
  }

  // 2. Request body tenantSlug
  if (body?.tenantSlug && typeof body.tenantSlug === "string" && body.tenantSlug.trim()) {
    return body.tenantSlug.trim().toLowerCase();
  }

  // 3. URL search params '?tenant=...' or '?tenant_slug=...'
  try {
    const url = new URL(request.url);
    const querySlug = url.searchParams.get("tenant") || url.searchParams.get("tenant_slug") || url.searchParams.get("slug");
    if (querySlug && querySlug.trim()) {
      return querySlug.trim().toLowerCase();
    }
  } catch {}

  // 4. Host or x-forwarded-host subdomain or custom domain extraction
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  if (host) {
    const cleanHost = host.split(":")[0].toLowerCase().trim();
    const isPlatformSubdomain =
      cleanHost.endsWith(".ofia.ng") ||
      cleanHost.endsWith(".ofia.shop") ||
      cleanHost.endsWith(".localhost") ||
      cleanHost.endsWith(".nip.io") ||
      cleanHost.endsWith(".sslip.io");

    if (isPlatformSubdomain) {
      const sub = cleanHost.split(".")[0];
      if (sub && !["www", "admin", "app", "api", "localhost", "ofia", "vercel", "erp"].includes(sub)) {
        return sub;
      }
    } else if (
      cleanHost &&
      cleanHost !== "ofia.ng" &&
      cleanHost !== "ofia.shop" &&
      cleanHost !== "localhost" &&
      cleanHost !== "127.0.0.1" &&
      !cleanHost.endsWith(".vercel.app") &&
      !cleanHost.endsWith(".onrender.com")
    ) {
      return cleanHost;
    }
  }

  // 5. Default fallback for local dev / unpartitioned environments
  return "default";
}

export function requireTenantSlug(request: Request, body?: any): string {
  const slug = getValidatedTenantSlug(request, body);
  if (!slug) {
    throw new Error("tenant parameter is required for multi-tenant isolation");
  }
  return slug;
}
