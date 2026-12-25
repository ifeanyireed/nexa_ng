import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { neon } from "@neondatabase/serverless";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";

export const VOICE_SUB_MODULE_KEYS = [
  "voice_agents",
  "voice_knowledge",
  "voice_workflows",
  "voice_telephony",
  "voice_campaigns",
  "voice_calls",
  "voice_analytics",
  "voice_demos",
] as const;

export type VoiceSubModuleKey = (typeof VOICE_SUB_MODULE_KEYS)[number];

export const VOICE_ROLES = [
  "receptionist",
  "sales",
  "customer_success",
  "operations",
] as const;

export const VOICE_VERTICALS = [
  "retail",
  "hospitality",
  "healthcare",
  "real_estate",
  "professional",
  "logistics",
] as const;

export interface VoiceActor {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  assignedPages: string[];
}

const initializedVoiceTenants = new Set<string>();
let masterVoiceColumnEnsured = false;

function parseAssignedPages(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.map((x) => String(x || "").toLowerCase().trim()).filter(Boolean);
  }
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x || "").toLowerCase().trim()).filter(Boolean);
      }
    } catch {
      return val
        .split(",")
        .map((x) => x.toLowerCase().trim())
        .filter(Boolean);
    }
  }
  return [];
}

export function formatVoiceE164(phone: string): string {
  const cleaned = (phone || "").replace(/[\s\-()]/g, "").trim();
  if (!cleaned) return "";
  if (cleaned.startsWith("+")) return cleaned;
  if (cleaned.startsWith("0") && cleaned.length === 11) {
    return `+234${cleaned.slice(1)}`;
  }
  if (cleaned.startsWith("234") && cleaned.length === 13) {
    return `+${cleaned}`;
  }
  return cleaned;
}

export function getCurrentBillingPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

/**
 * Resolves and validates the tenant context + dedicated Neon DB for Voice AI routes.
 * Fails fast with HTTP 400 on missing tenant and HTTP 403 if the ai module or sub-module is disabled.
 */
export async function resolveVoiceTenant(
  request: Request,
  body?: any,
  requiredSubModule?: VoiceSubModuleKey
): Promise<
  | { ok: true; tenantSlug: string; sql: any }
  | { ok: false; response: NextResponse }
> {
  const url = new URL(request.url);
  const rawTenant =
    request.headers.get("x-tenant-slug") ||
    url.searchParams.get("tenant") ||
    url.searchParams.get("slug") ||
    body?.tenantSlug ||
    body?.tenant_slug ||
    getValidatedTenantSlug(request, body);

  if (!rawTenant || rawTenant.toLowerCase().trim() === "default") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          error: "tenant parameter is required for multi-tenant isolation",
        },
        { status: 400 }
      ),
    };
  }

  const tenantSlug = rawTenant.toLowerCase().trim();

  const masterUrl =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    "";

  if (masterUrl) {
    try {
      const masterSql = neon(masterUrl);
      if (!masterVoiceColumnEnsured) {
        try {
          await masterSql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS voice_sub_modules JSONB DEFAULT '{}'::jsonb;`;
          masterVoiceColumnEnsured = true;
        } catch {}
      }

      const rows = await masterSql`
        SELECT erp_modules, voice_sub_modules
        FROM platform_tenants
        WHERE LOWER(slug) = ${tenantSlug}
        LIMIT 1;
      `;

      if (rows.length > 0) {
        const erpModules = rows[0].erp_modules;
        const voiceSubs = rows[0].voice_sub_modules;

        if (erpModules && erpModules.ai === false) {
          return {
            ok: false,
            response: NextResponse.json(
              {
                success: false,
                error: "Ofia Voice AI module is not provisioned for this tenant.",
              },
              { status: 403 }
            ),
          };
        }

        if (
          requiredSubModule &&
          voiceSubs &&
          typeof voiceSubs === "object" &&
          voiceSubs[requiredSubModule] === false
        ) {
          return {
            ok: false,
            response: NextResponse.json(
              {
                success: false,
                error: `Voice sub-module '${requiredSubModule}' is disabled for this tenant.`,
              },
              { status: 403 }
            ),
          };
        }
      }
    } catch {
      // Non-fatal if registry table is unreachable in isolated test runs
    }
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureVoiceTables(sql, tenantSlug);
    return { ok: true, tenantSlug, sql };
  } catch (err: any) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: err?.message || "Failed to initialize Voice AI database" },
        { status: 500 }
      ),
    };
  }
}

export async function resolveVoiceActor(
  request: Request,
  sql: any,
  tenantSlug: string,
  body?: any
): Promise<VoiceActor> {
  const headerId = request.headers.get("x-actor-id") || body?.actorId || "";
  const headerEmail = (request.headers.get("x-actor-email") || body?.actorEmail || "")
    .toLowerCase()
    .trim();
  const headerName = request.headers.get("x-actor-name") || body?.actorName || "";
  const headerRole = (request.headers.get("x-actor-role") || body?.actorRole || "employee")
    .toLowerCase()
    .trim();
  const headerDept = request.headers.get("x-actor-department") || body?.actorDepartment || "";

  if (headerId || headerEmail) {
    try {
      const rows = headerEmail
        ? await sql`
            SELECT id, name, email, role, COALESCE(department, '') AS department, COALESCE("assignedPages", '[]'::jsonb) AS "assignedPages"
            FROM "User"
            WHERE LOWER("tenantSlug") = ${tenantSlug}
              AND LOWER(email) = ${headerEmail}
            LIMIT 1;
          `
        : await sql`
            SELECT id, name, email, role, COALESCE(department, '') AS department, COALESCE("assignedPages", '[]'::jsonb) AS "assignedPages"
            FROM "User"
            WHERE LOWER("tenantSlug") = ${tenantSlug}
              AND id = ${headerId}
            LIMIT 1;
          `;
      if (rows && rows.length > 0) {
        const u = rows[0];
        return {
          id: String(u.id),
          name: String(u.name || headerName || "Staff"),
          email: String(u.email || headerEmail),
          role: String(u.role || headerRole).toLowerCase().trim(),
          department: String(u.department || headerDept),
          assignedPages: parseAssignedPages(u.assignedPages),
        };
      }
    } catch {}
  }

  return {
    id: String(headerId || "system"),
    name: String(headerName || "Staff"),
    email: headerEmail,
    role: headerRole || "employee",
    department: String(headerDept || ""),
    assignedPages: [],
  };
}

export function canAccessVoiceSubModule(
  actor: VoiceActor,
  subModule?: VoiceSubModuleKey
): boolean {
  const r = (actor.role || "").toLowerCase().trim();
  if (["admin", "md", "general_manager", "manager", "marketer"].includes(r)) {
    return true;
  }
  if (actor.assignedPages.includes("ai")) {
    return true;
  }
  if (subModule && actor.assignedPages.includes(subModule)) {
    return true;
  }

  if ((r === "sales_closer" || r === "dispatcher") && subModule === "voice_calls") {
    return true;
  }
  if (
    ["accountant", "accounts_payable", "accounts_receivable"].includes(r) &&
    subModule === "voice_analytics"
  ) {
    return true;
  }

  return false;
}

/**
 * Idempotently creates all 8 per-tenant Ofia Voice AI tables and composite indexes.
 */
export async function ensureVoiceTables(sql: any, tenantSlug: string): Promise<void> {
  const key = tenantSlug.toLowerCase().trim();
  if (initializedVoiceTenants.has(key)) return;

  await sql`
    CREATE TABLE IF NOT EXISTS voice_agents (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      name VARCHAR(255) NOT NULL,
      role_type VARCHAR(64) NOT NULL DEFAULT 'receptionist',
      vertical VARCHAR(64) NOT NULL DEFAULT 'retail',
      template_key VARCHAR(100) DEFAULT '',
      voice_id VARCHAR(100) NOT NULL DEFAULT 'en-NG-Standard-A',
      language VARCHAR(32) NOT NULL DEFAULT 'en-NG',
      model_name VARCHAR(100) NOT NULL DEFAULT 'gemini-2.0-flash',
      system_prompt TEXT NOT NULL DEFAULT '',
      greeting_text TEXT NOT NULL DEFAULT '',
      disclosure_text TEXT NOT NULL DEFAULT 'Hello, I am an automated AI assistant calling on behalf of this business.',
      operating_hours_json JSONB DEFAULT '{"timezone":"Africa/Lagos","start":"08:00","end":"18:00","days":[1,2,3,4,5,6]}'::jsonb,
      escalation_phone VARCHAR(64) DEFAULT '',
      escalation_role VARCHAR(64) DEFAULT 'manager',
      permitted_tools_json JSONB DEFAULT '[]'::jsonb,
      guardrails_json JSONB DEFAULT '{}'::jsonb,
      provider_agent_id VARCHAR(191) DEFAULT '',
      assigned_did_number VARCHAR(64) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_voice_agents_tenant_status ON voice_agents(LOWER(tenant_slug), status, vertical);`;

  await sql`
    CREATE TABLE IF NOT EXISTS voice_knowledge_sources (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      agent_id VARCHAR(191) DEFAULT '',
      title VARCHAR(255) NOT NULL,
      source_type VARCHAR(32) NOT NULL DEFAULT 'faq',
      content_text TEXT NOT NULL DEFAULT '',
      document_url TEXT DEFAULT '',
      metadata_json JSONB DEFAULT '{}'::jsonb,
      last_synced_at TIMESTAMPTZ DEFAULT NULL,
      approved_by VARCHAR(191) DEFAULT '',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_voice_kb_tenant_agent ON voice_knowledge_sources(LOWER(tenant_slug), agent_id, is_active);`;

  await sql`
    CREATE TABLE IF NOT EXISTS voice_workflows (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      agent_id VARCHAR(191) DEFAULT '',
      name VARCHAR(255) NOT NULL,
      trigger_event VARCHAR(64) NOT NULL,
      action_type VARCHAR(64) NOT NULL,
      config_json JSONB DEFAULT '{}'::jsonb,
      execution_count INT NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_voice_wf_tenant_trigger ON voice_workflows(LOWER(tenant_slug), trigger_event, is_active);`;

  await sql`
    CREATE TABLE IF NOT EXISTS voice_phone_numbers (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      phone_number VARCHAR(64) NOT NULL,
      provider VARCHAR(32) NOT NULL DEFAULT 'VOICEBIP',
      assigned_agent_id VARCHAR(191) DEFAULT '',
      direction VARCHAR(32) NOT NULL DEFAULT 'both',
      monthly_cost_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_did_uniq ON voice_phone_numbers(LOWER(tenant_slug), phone_number);`;

  await sql`
    CREATE TABLE IF NOT EXISTS voice_call_sessions (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      agent_id VARCHAR(191) DEFAULT '',
      campaign_id VARCHAR(191) DEFAULT '',
      crm_call_id VARCHAR(191) DEFAULT '',
      external_call_id VARCHAR(191) DEFAULT '',
      direction VARCHAR(16) NOT NULL DEFAULT 'outbound',
      caller_phone VARCHAR(64) DEFAULT '',
      callee_phone VARCHAR(64) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'queued',
      outcome VARCHAR(64) DEFAULT '',
      connected_seconds INT NOT NULL DEFAULT 0,
      billable_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
      provider_cost_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
      ai_cost_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
      task_completed BOOLEAN NOT NULL DEFAULT FALSE,
      transferred_to_human BOOLEAN NOT NULL DEFAULT FALSE,
      consent_recorded BOOLEAN NOT NULL DEFAULT TRUE,
      tool_calls_json JSONB DEFAULT '[]'::jsonb,
      transcript_json JSONB DEFAULT '[]'::jsonb,
      ai_summary TEXT DEFAULT '',
      recording_url TEXT DEFAULT '',
      linked_entity_type VARCHAR(64) DEFAULT '',
      linked_entity_id VARCHAR(191) DEFAULT '',
      started_at TIMESTAMPTZ DEFAULT NULL,
      ended_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_voice_sessions_tenant_created ON voice_call_sessions(LOWER(tenant_slug), created_at DESC);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_voice_sessions_tenant_agent ON voice_call_sessions(LOWER(tenant_slug), agent_id, direction);`;

  await sql`
    CREATE TABLE IF NOT EXISTS voice_usage_ledger (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      billing_period VARCHAR(16) NOT NULL,
      included_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
      topup_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
      used_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
      overage_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
      estimated_cost_ngn NUMERIC(14,2) NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_usage_period_uniq ON voice_usage_ledger(LOWER(tenant_slug), billing_period);`;

  await sql`
    CREATE TABLE IF NOT EXISTS voice_dnc_optouts (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      phone_number VARCHAR(64) NOT NULL,
      reason VARCHAR(255) DEFAULT 'caller_requested',
      source VARCHAR(64) DEFAULT 'voice_call',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_dnc_uniq ON voice_dnc_optouts(LOWER(tenant_slug), phone_number);`;

  await sql`
    CREATE TABLE IF NOT EXISTS voice_demo_sessions (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      vertical VARCHAR(64) NOT NULL,
      prospect_name VARCHAR(255) DEFAULT '',
      prospect_company VARCHAR(255) DEFAULT '',
      prospect_phone VARCHAR(64) DEFAULT '',
      prospect_email VARCHAR(255) DEFAULT '',
      transcript_json JSONB DEFAULT '[]'::jsonb,
      crm_lead_id VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_voice_demo_tenant_created ON voice_demo_sessions(LOWER(tenant_slug), created_at DESC);`;

  initializedVoiceTenants.add(key);
}

export async function isPhoneOptedOut(
  sql: any,
  tenantSlug: string,
  phone: string
): Promise<boolean> {
  const formatted = formatVoiceE164(phone);
  if (!formatted) return false;
  const rows = await sql`
    SELECT id
    FROM voice_dnc_optouts
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND phone_number = ${formatted}
    LIMIT 1;
  `;
  return Boolean(rows && rows.length > 0);
}

export async function checkVoiceMinuteQuota(sql: any, tenantSlug: string) {
  const billingPeriod = getCurrentBillingPeriod();
  const subState = await getTenantSubscriptionState(tenantSlug);
  const includedDefault = subState.plan.quotas.voiceQuotas?.includedMinutesMonthly ?? 400;

  const rows = await sql`
    SELECT *
    FROM voice_usage_ledger
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND billing_period = ${billingPeriod}
    LIMIT 1;
  `;

  if (!rows || rows.length === 0) {
    const id = `vusg_${randomUUID()}`;
    await sql`
      INSERT INTO voice_usage_ledger (
        id, tenant_slug, tenant_id, billing_period, included_minutes
      ) VALUES (
        ${id}, ${tenantSlug}, ${subState.tenantId || ""}, ${billingPeriod}, ${includedDefault}
      )
      ON CONFLICT (LOWER(tenant_slug), billing_period) DO NOTHING;
    `;
    return {
      allowed: includedDefault > 0,
      billingPeriod,
      includedMinutes: includedDefault,
      topupMinutes: 0,
      usedMinutes: 0,
      overageMinutes: 0,
      remainingMinutes: includedDefault,
      estimatedCostNgn: 0,
    };
  }

  const row = rows[0];
  const includedMinutes = Number(row.included_minutes || includedDefault);
  const topupMinutes = Number(row.topup_minutes || 0);
  const usedMinutes = Number(row.used_minutes || 0);
  const overageMinutes = Number(row.overage_minutes || 0);
  const remainingMinutes = Math.max(0, Number((includedMinutes + topupMinutes - usedMinutes).toFixed(2)));

  return {
    allowed: remainingMinutes > 0,
    billingPeriod,
    includedMinutes,
    topupMinutes,
    usedMinutes,
    overageMinutes,
    remainingMinutes,
    estimatedCostNgn: Number(row.estimated_cost_ngn || 0),
  };
}

export async function recordVoiceCallUsage(
  sql: any,
  tenantSlug: string,
  connectedSeconds: number,
  providerCostNgn: number = 0,
  aiCostNgn: number = 0
) {
  const billableMinutes =
    connectedSeconds > 0 ? Number(Math.max(0.1, Math.ceil(connectedSeconds / 6) / 10).toFixed(2)) : 0;
  if (billableMinutes <= 0) return { billableMinutes: 0 };

  const current = await checkVoiceMinuteQuota(sql, tenantSlug);
  const nextUsed = Number((current.usedMinutes + billableMinutes).toFixed(2));
  const totalAllowance = current.includedMinutes + current.topupMinutes;
  const nextOverage = Math.max(0, Number((nextUsed - totalAllowance).toFixed(2)));
  const callCost = Number((providerCostNgn + aiCostNgn).toFixed(2));

  await sql`
    UPDATE voice_usage_ledger
    SET
      used_minutes = ${nextUsed},
      overage_minutes = ${nextOverage},
      estimated_cost_ngn = estimated_cost_ngn + ${callCost},
      updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND billing_period = ${current.billingPeriod};
  `;

  return {
    billableMinutes,
    usedMinutes: nextUsed,
    overageMinutes: nextOverage,
  };
}
