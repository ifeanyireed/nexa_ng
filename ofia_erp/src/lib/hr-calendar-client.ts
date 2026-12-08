"use client";

import { useState, useEffect } from "react";
import { User, getSignedInERPUser } from "@/lib/erp-store";
import { extractSubdomainOrParam } from "@/lib/tenant-context";

/**
 * Safely resolves the signed-in ERP user inside useEffect (never dispatching
 * ErpAdminShell's CustomEvent during React render).
 */
export function useSignedInERPUser(users: User[]): Partial<User> | null {
  const [actor, setActor] = useState<Partial<User> | null>(null);
  useEffect(() => {
    setActor(getSignedInERPUser(users));
  }, [users]);
  return actor;
}

export function resolveActiveTenantSlug(fallbackSlug?: string): string {
  if (typeof window !== "undefined") {
    const sub = extractSubdomainOrParam();
    if (sub && sub.trim()) return sub.trim().toLowerCase();
  }
  return (fallbackSlug || "").trim().toLowerCase();
}

export async function hrCalendarFetch<T = any>(
  path: string,
  options: {
    method?: string;
    tenantSlug?: string;
    actor?: Partial<User> | null;
    body?: any;
  } = {}
): Promise<T> {
  const tenant = resolveActiveTenantSlug(options.tenantSlug);
  const sep = path.includes("?") ? "&" : "?";
  const url = tenant ? `${path}${sep}tenant=${encodeURIComponent(tenant)}` : path;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (tenant) headers["x-tenant-slug"] = tenant;
  if (options.actor?.id) headers["x-user-id"] = String(options.actor.id);
  if (options.actor?.email) headers["x-user-email"] = String(options.actor.email);
  if (options.actor?.role) headers["x-user-role"] = String(options.actor.role);
  if (options.actor?.name) headers["x-user-name"] = String(options.actor.name);
  if (Array.isArray((options.actor as any)?.assignedPages)) {
    headers["x-user-assigned-pages"] = JSON.stringify((options.actor as any).assignedPages);
  }

  const res = await fetch(url, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({ success: false, error: "Invalid JSON response" }));
  if (!res.ok) {
    const err: any = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}
