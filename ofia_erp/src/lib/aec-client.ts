import { getClientTenantSlug } from "@/lib/accounting-client";

function sanitizeHeaderValue(val: unknown): string {
  return String(val ?? "")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

export function getAecActorHeaders(): Record<string, string> {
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

export async function aecFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const tenant = sanitizeHeaderValue(getClientTenantSlug());
  const headers = new Headers(init.headers || {});
  if (tenant) {
    headers.set("x-tenant-slug", tenant);
  }
  const actorHeaders = getAecActorHeaders();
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

export interface AecProject {
  id: string;
  tenantSlug: string;
  code: string;
  title: string;
  clientId: string;
  clientName: string;
  discipline: string;
  contractType: string;
  contractValue: number;
  constructionBudget: number;
  feePct: number;
  retentionPct: number;
  currentStage: string;
  status: string;
  siteLocation: string;
  crmDealId: string;
  accountingCompanyId: string;
  projectLeadId: string;
  startDate: string | null;
  targetEndDate: string | null;
  createdAt: string;
}

export interface AecProjectStage {
  id: string;
  projectId: string;
  templateCode: string;
  sortOrder: number;
  name: string;
  weightPct: number;
  feeAmount: number;
  budgetedHours: number;
  loggedHours?: number;
  dueDate: string | null;
  signoffStatus: string;
  signedBy: string;
  signedAt: string | null;
  notes: string;
}

export interface AecFeeMilestone {
  id: string;
  projectId: string;
  projectTitle?: string;
  projectCode?: string;
  clientName?: string;
  stageId: string;
  label: string;
  calculationBasis: string;
  amount: number;
  vatRate: number;
  vatAmount: number;
  whtRate: number;
  whtAmount: number;
  retentionAmount: number;
  netReceivable: number;
  status: string;
  accountingInvoiceId: string;
  invoicedAt: string | null;
}

export interface AecOverviewPayload {
  success: boolean;
  tenantSlug: string;
  aecSubModules: Record<string, boolean>;
  metrics: {
    activeProjects: number;
    totalContractValue: number;
    totalInvoiced: number;
    unbilledWip: number;
    utilizationPct: number;
    openRfis: number;
    expiringPermitsOrLicenses: number;
    pendingIpcAmount: number;
  };
  recentProjects: AecProject[];
}

export function formatNgn(value: number): string {
  return `₦${Number(value || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}
