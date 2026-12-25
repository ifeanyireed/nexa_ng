import { getClientTenantSlug } from "@/lib/accounting-client";

function sanitizeHeaderValue(val: unknown): string {
  return String(val ?? "")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

export function getVoiceActorHeaders(): Record<string, string> {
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

export async function voiceFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const tenant = sanitizeHeaderValue(getClientTenantSlug());
  const headers = new Headers(init.headers || {});
  if (tenant) {
    headers.set("x-tenant-slug", tenant);
  }
  const actorHeaders = getVoiceActorHeaders();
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

export interface VoiceAgentRecord {
  id: string;
  tenantSlug: string;
  name: string;
  roleType: "receptionist" | "sales" | "customer_success" | "operations" | string;
  vertical:
    | "retail"
    | "hospitality"
    | "healthcare"
    | "real_estate"
    | "professional"
    | "logistics"
    | string;
  templateKey: string;
  voiceId: string;
  language: string;
  modelName: string;
  systemPrompt: string;
  greetingText: string;
  disclosureText: string;
  operatingHours: Record<string, any>;
  escalationPhone: string;
  escalationRole: string;
  permittedTools: string[];
  guardrails: Record<string, any>;
  providerAgentId: string;
  assignedDidNumber: string;
  status: "active" | "paused" | "draft" | string;
  createdAt: string | null;
}

export interface VoicePhoneNumberRecord {
  id: string;
  tenantSlug: string;
  phoneNumber: string;
  provider: string;
  assignedAgentId: string;
  direction: "inbound" | "outbound" | "both" | string;
  monthlyCostNgn: number;
  status: string;
  createdAt: string | null;
}

export interface VoiceDncRecord {
  id: string;
  tenantSlug: string;
  phoneNumber: string;
  reason: string;
  source: string;
  createdAt: string | null;
}

export interface VoiceUsageSummary {
  allowed: boolean;
  billingPeriod: string;
  includedMinutes: number;
  topupMinutes: number;
  usedMinutes: number;
  overageMinutes: number;
  remainingMinutes: number;
  estimatedCostNgn: number;
}

export interface VoiceOverviewPayload {
  success: boolean;
  tenantSlug: string;
  planTier: string;
  planName: string;
  voiceSubModules: Record<string, boolean>;
  quotas: {
    maxVoiceAgents: number;
    includedMinutesMonthly: number;
    outboundEnabled: boolean;
  };
  usage: VoiceUsageSummary;
  metrics: {
    totalAgents: number;
    activeAgents: number;
    totalNumbers: number;
    dncCount: number;
    totalCalls: number;
    inboundCalls: number;
    outboundCalls: number;
    completedTasks: number;
  };
}

export interface VoiceKnowledgeSourceRecord {
  id: string;
  tenantSlug: string;
  agentId: string;
  title: string;
  sourceType: "faq" | "document" | "shop_catalog" | "service_menu" | "listing_feed" | string;
  contentText: string;
  documentUrl: string;
  metadata: Record<string, any>;
  lastSyncedAt: string | null;
  approvedBy: string;
  isActive: boolean;
  createdAt: string | null;
}

export interface VoiceWorkflowRecord {
  id: string;
  tenantSlug: string;
  agentId: string;
  name: string;
  triggerEvent: string;
  actionType: string;
  config: Record<string, any>;
  executionCount: number;
  isActive: boolean;
  createdAt: string | null;
}

export interface VoiceAnalyticsPayload {
  success: boolean;
  tenantSlug: string;
  generatedAt: string;
  planTier: string;
  planName: string;
  usage: VoiceUsageSummary;
  summary: {
    totalCalls: number;
    inboundCalls: number;
    outboundCalls: number;
    connectedMinutes: number;
    taskCompletionRatePct: number;
    humanTransferRatePct: number;
    totalCostNgn: number;
    costPerConnectedMinuteNgn: number;
    demoSessionsCount: number;
    demoLeadsConverted: number;
    voiceRevenueAttributedNgn: number;
  };
  byAgent: Array<{
    agentId: string;
    agentName: string;
    vertical: string;
    roleType: string;
    calls: number;
    connectedMinutes: number;
    completedTasks: number;
    transfers: number;
  }>;
  byOutcome: Array<{
    outcome: string;
    count: number;
  }>;
}
