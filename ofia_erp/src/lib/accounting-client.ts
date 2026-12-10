export function getClientTenantSlug(): string {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams(window.location.search);
  const fromQuery =
    params.get("tenant") || params.get("slug") || params.get("tenantSlug");
  if (fromQuery && fromQuery.trim()) {
    return fromQuery.trim().toLowerCase();
  }

  const fromStorage =
    localStorage.getItem("tenantSlug") ||
    localStorage.getItem("erp_tenant_slug");
  if (fromStorage && fromStorage.trim()) {
    return fromStorage.trim().toLowerCase();
  }

  try {
    const storedUser = localStorage.getItem("erp_current_user");
    if (storedUser) {
      const parsed = JSON.parse(storedUser);
      if (parsed?.tenantSlug && typeof parsed.tenantSlug === "string") {
        return parsed.tenantSlug.trim().toLowerCase();
      }
    }
  } catch {}

  const host = window.location.hostname;
  if (host && host.includes(".")) {
    const sub = host.split(".")[0].toLowerCase().trim();
    if (
      sub &&
      !["www", "admin", "app", "api", "localhost", "ofia", "vercel"].includes(sub)
    ) {
      return sub;
    }
  }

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
