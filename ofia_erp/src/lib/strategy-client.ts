import { getClientTenantSlug } from "@/lib/accounting-client";

function sanitizeHeaderValue(val: unknown): string {
  return String(val ?? "")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

export function getStrategyActorHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem("erp_current_user");
    if (raw) {
      const u = JSON.parse(raw);
      const id = sanitizeHeaderValue(u.id);
      const email = sanitizeHeaderValue(u.email);
      const name = sanitizeHeaderValue(u.name);
      const role = sanitizeHeaderValue(u.role);
      const department = sanitizeHeaderValue(u.department);
      return {
        ...(id ? { "x-actor-id": id } : {}),
        ...(email ? { "x-actor-email": email } : {}),
        ...(name ? { "x-actor-name": name } : {}),
        ...(role ? { "x-actor-role": role } : {}),
        ...(department ? { "x-actor-department": department } : {}),
      };
    }
  } catch {}
  return {};
}

export async function strategyFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const tenant = sanitizeHeaderValue(getClientTenantSlug());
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

export interface StrategyStaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
}

export interface StrategyDepartmentOption {
  departmentCode: string;
  departmentName: string;
}

export interface StrategyCrmCampaignOption {
  id: string;
  name: string;
  status: string;
  pipelineValue: number;
}

export function formatStrategyCurrency(amount: number, currency = "NGN"): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: currency || "NGN",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

export async function fetchStrategyDirectory(): Promise<{
  staff: StrategyStaffMember[];
  departments: StrategyDepartmentOption[];
  campaigns: StrategyCrmCampaignOption[];
}> {
  const [usersRes, deptRes, campRes] = await Promise.allSettled([
    strategyFetch("/api/erp/users"),
    strategyFetch("/api/erp/department-access"),
    strategyFetch("/api/erp/crm/campaigns"),
  ]);

  let staff: StrategyStaffMember[] = [];
  if (usersRes.status === "fulfilled" && usersRes.value.ok) {
    const j = await usersRes.value.json().catch(() => ({}));
    if (Array.isArray(j.users)) {
      staff = j.users.map((u: any) => ({
        id: String(u.id || u.email || ""),
        name: String(u.name || u.email || "Staff"),
        email: String(u.email || ""),
        role: String(u.role || "employee"),
        department: String(u.department || ""),
      }));
    }
  }

  let departments: StrategyDepartmentOption[] = [];
  if (deptRes.status === "fulfilled" && deptRes.value.ok) {
    const j = await deptRes.value.json().catch(() => ({}));
    if (Array.isArray(j.departments)) {
      departments = j.departments.map((d: any) => ({
        departmentCode: String(d.departmentCode || d.code || d.departmentName || ""),
        departmentName: String(d.departmentName || d.name || d.departmentCode || ""),
      }));
    }
  }

  let campaigns: StrategyCrmCampaignOption[] = [];
  if (campRes.status === "fulfilled" && campRes.value.ok) {
    const j = await campRes.value.json().catch(() => ({}));
    if (Array.isArray(j.campaigns)) {
      campaigns = j.campaigns.map((c: any) => ({
        id: String(c.id || ""),
        name: String(c.name || "Campaign"),
        status: String(c.status || "ACTIVE"),
        pipelineValue: Number(c.pipelineValue || c.pipeline_value || 0),
      }));
    }
  }

  return { staff, departments, campaigns };
}
