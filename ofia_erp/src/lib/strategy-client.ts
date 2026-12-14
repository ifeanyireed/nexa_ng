import { getClientTenantSlug } from "@/lib/accounting-client";

export function getStrategyActorHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem("erp_current_user");
    if (raw) {
      const u = JSON.parse(raw);
      return {
        ...(u.id ? { "x-actor-id": String(u.id) } : {}),
        ...(u.email ? { "x-actor-email": String(u.email) } : {}),
        ...(u.name ? { "x-actor-name": String(u.name) } : {}),
        ...(u.role ? { "x-actor-role": String(u.role) } : {}),
        ...(u.department ? { "x-actor-department": String(u.department) } : {}),
      };
    }
  } catch {}
  return {};
}

export async function strategyFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const tenant = getClientTenantSlug();
  const headers = new Headers(init.headers || {});
  if (tenant) {
    headers.set("x-tenant-slug", tenant);
  }
  const actorHeaders = getStrategyActorHeaders();
  for (const [k, v] of Object.entries(actorHeaders)) {
    if (!headers.has(k) && v) headers.set(k, v);
  }
  if (!headers.has("Content-Type") && init.body && typeof init.body === "string") {
    headers.set("Content-Type", "application/json");
  }
  return fetch(path, {
    ...init,
    headers,
    cache: "no-store",
  });
}
