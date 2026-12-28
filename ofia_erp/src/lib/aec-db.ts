import { NextResponse } from "next/server";
import { randomUUID, createHash } from "crypto";
import { neon } from "@neondatabase/serverless";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";
import { getRedisClient } from "@/lib/redis";

export const AEC_SUB_MODULE_KEYS = [
  "aec_projects",
  "aec_drawings",
  "aec_fees",
  "aec_site",
  "aec_ipcs",
  "aec_utilization",
  "aec_consultants",
  "aec_compliance",
  "aec_client_portal",
] as const;

export type AecSubModuleKey = (typeof AEC_SUB_MODULE_KEYS)[number];

export interface AecActor {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  assignedPages: string[];
}

export interface AecStageTemplateItem {
  templateCode: string;
  sortOrder: number;
  name: string;
  weightPct: number;
}

export const AEC_STAGE_TEMPLATES: Record<"RIBA" | "ENGINEERING", AecStageTemplateItem[]> = {
  RIBA: [
    { templateCode: "RIBA_0", sortOrder: 0, name: "Stage 0: Strategic Definition", weightPct: 5 },
    { templateCode: "RIBA_1", sortOrder: 1, name: "Stage 1: Preparation & Brief", weightPct: 10 },
    { templateCode: "RIBA_2", sortOrder: 2, name: "Stage 2: Concept Design", weightPct: 15 },
    { templateCode: "RIBA_3", sortOrder: 3, name: "Stage 3: Spatial Coordination / Developed Design", weightPct: 20 },
    { templateCode: "RIBA_4", sortOrder: 4, name: "Stage 4: Technical Design & Tender Docs", weightPct: 25 },
    { templateCode: "RIBA_5", sortOrder: 5, name: "Stage 5: Manufacturing & Construction Supervision", weightPct: 15 },
    { templateCode: "RIBA_6", sortOrder: 6, name: "Stage 6: Handover & Practical Completion", weightPct: 5 },
    { templateCode: "RIBA_7", sortOrder: 7, name: "Stage 7: Use & Defects Liability (DLP)", weightPct: 5 },
  ],
  ENGINEERING: [
    { templateCode: "ENG_1", sortOrder: 1, name: "Phase 1: Feasibility & Preliminary Design", weightPct: 15 },
    { templateCode: "ENG_2", sortOrder: 2, name: "Phase 2: Detailed Engineering & Calculations", weightPct: 30 },
    { templateCode: "ENG_3", sortOrder: 3, name: "Phase 3: Tender Documentation & BOQ", weightPct: 20 },
    { templateCode: "ENG_4", sortOrder: 4, name: "Phase 4: Construction Supervision & IPCs", weightPct: 25 },
    { templateCode: "ENG_5", sortOrder: 5, name: "Phase 5: As-Built, Commissioning & DLP", weightPct: 10 },
  ],
};

const initializedAecTenants = new Set<string>();
let masterAecColumnEnsured = false;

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

/**
 * Resolves and validates the tenant context + dedicated Neon DB for AEC Practice routes.
 * Fails fast with HTTP 400 on missing tenant and HTTP 403 if the aec module or sub-module is disabled.
 */
export async function resolveAecTenant(
  request: Request,
  body?: any,
  requiredSubModule?: AecSubModuleKey
): Promise<
  | { ok: true; tenantSlug: string; sql: any; aecSubModules: Record<string, boolean> }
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
  let aecSubModules: Record<string, boolean> = Object.fromEntries(
    AEC_SUB_MODULE_KEYS.map((k) => [k, true])
  );

  const masterUrl =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    "";

  if (masterUrl) {
    try {
      const masterSql = neon(masterUrl);
      if (!masterAecColumnEnsured) {
        try {
          await masterSql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS aec_sub_modules JSONB DEFAULT '{}'::jsonb;`;
          masterAecColumnEnsured = true;
        } catch {}
      }

      const rows = await masterSql`
        SELECT erp_modules, aec_sub_modules
        FROM platform_tenants
        WHERE LOWER(slug) = ${tenantSlug}
           OR REPLACE(LOWER(slug), '-', '') = REPLACE(${tenantSlug}, '-', '')
        LIMIT 1;
      `;

      if (rows && rows.length > 0) {
        const erpMods = (rows[0].erp_modules || {}) as Record<string, boolean>;
        const rawSubs = (rows[0].aec_sub_modules || {}) as Record<string, boolean>;
        if (Object.keys(rawSubs).length > 0) {
          aecSubModules = { ...aecSubModules, ...rawSubs };
        }

        if (erpMods.aec === false) {
          return {
            ok: false,
            response: NextResponse.json(
              {
                success: false,
                error: "AEC Practice Manager module is not provisioned for this workspace.",
                code: "AEC_MODULE_DISABLED",
              },
              { status: 403 }
            ),
          };
        }

        if (requiredSubModule && rawSubs && rawSubs[requiredSubModule] === false) {
          return {
            ok: false,
            response: NextResponse.json(
              {
                success: false,
                error: `AEC sub-module '${requiredSubModule}' is disabled for this workspace.`,
                code: "AEC_SUBMODULE_DISABLED",
              },
              { status: 403 }
            ),
          };
        }
      }
    } catch (err: any) {
      console.warn("[AEC DB] Master registry check note:", err?.message);
    }
  }

  const sql = await getTenantSql(tenantSlug);
  await ensureAecTables(sql, tenantSlug);
  return { ok: true, tenantSlug, sql, aecSubModules };
}

export async function resolveAecActor(
  request: Request,
  sql: any,
  tenantSlug: string
): Promise<AecActor> {
  const actorId = (request.headers.get("x-actor-id") || "").trim();
  const actorEmail = (request.headers.get("x-actor-email") || "").trim().toLowerCase();
  const actorName = (request.headers.get("x-actor-name") || "").trim();
  const actorRole = (request.headers.get("x-actor-role") || request.headers.get("x-user-role") || "").trim().toLowerCase();
  const actorDept = (request.headers.get("x-actor-department") || "").trim();
  const headerAssigned = parseAssignedPages(request.headers.get("x-user-assigned-pages") || "");

  if (actorEmail || actorId) {
    try {
      const rows = await sql`
        SELECT id, name, email, role, department, assigned_pages
        FROM "User"
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND (
            (${actorEmail !== ""} AND LOWER(email) = ${actorEmail})
            OR (${actorId !== ""} AND id = ${actorId})
          )
        LIMIT 1;
      `;
      if (rows && rows.length > 0) {
        const u = rows[0];
        return {
          id: String(u.id),
          name: String(u.name || actorName || "Staff"),
          email: String(u.email || actorEmail),
          role: String(u.role || actorRole || "employee").toLowerCase(),
          department: String(u.department || actorDept || ""),
          assignedPages: parseAssignedPages(u.assigned_pages),
        };
      }
    } catch {}
  }

  return {
    id: actorId || "system",
    name: actorName || "Workspace User",
    email: actorEmail,
    role: actorRole || "admin",
    department: actorDept,
    assignedPages: headerAssigned,
  };
}

export function canPerformAecRole(actor: AecActor, allowedRoles: string[]): boolean {
  const norm = (actor.role || "").toLowerCase().trim();
  if (norm === "admin" || norm === "tenant_provision") return true;
  if (allowedRoles.includes(norm)) return true;
  return actor.assignedPages.includes("aec");
}

export function hashCollaboratorToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export async function nextAecSequence(
  sql: any,
  tenantSlug: string,
  projectId: string,
  entity: string,
  prefix: string
): Promise<string> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const key = `ofia:aec:${tenantSlug}:seq:${entity}:${projectId}`;
      const num = await redis.incr(key);
      return `${prefix}-${String(num).padStart(3, "0")}`;
    } catch {}
  }

  let nextNum = 1;
  try {
    let rows: any[] = [];
    switch (entity) {
      case "vo":
        rows = await sql`SELECT COUNT(*)::int AS cnt FROM aec_variations WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId};`;
        break;
      case "tr":
        rows = await sql`SELECT COUNT(*)::int AS cnt FROM aec_transmittals WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId};`;
        break;
      case "site":
        rows = await sql`SELECT COUNT(*)::int AS cnt FROM aec_site_reports WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId};`;
        break;
      case "rfi":
        rows = await sql`SELECT COUNT(*)::int AS cnt FROM aec_rfis WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId};`;
        break;
      case "sub":
        rows = await sql`SELECT COUNT(*)::int AS cnt FROM aec_submittals WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId};`;
        break;
      case "inst":
        rows = await sql`SELECT COUNT(*)::int AS cnt FROM aec_instructions WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId};`;
        break;
      case "snag":
        rows = await sql`SELECT COUNT(*)::int AS cnt FROM aec_snags WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId};`;
        break;
      case "ipc":
        rows = await sql`SELECT COUNT(*)::int AS cnt FROM aec_ipcs WHERE LOWER(tenant_slug) = ${tenantSlug} AND project_id = ${projectId};`;
        break;
    }
    nextNum = Number(rows?.[0]?.cnt || 0) + 1;
  } catch {}
  return `${prefix}-${String(nextNum).padStart(3, "0")}`;
}

export function computeMilestoneAmounts(params: {
  amount: number;
  vatRate?: number;
  whtRate?: number;
  retentionAmount?: number;
}) {
  const amount = Math.max(0, Number(params.amount || 0));
  const vatRate = params.vatRate !== undefined ? Number(params.vatRate) : 7.5;
  const whtRate = params.whtRate !== undefined ? Number(params.whtRate) : 5.0;
  const retentionAmount = Math.max(0, Number(params.retentionAmount || 0));
  const vatAmount = Number(((amount * vatRate) / 100).toFixed(2));
  const whtAmount = Number(((amount * whtRate) / 100).toFixed(2));
  const netReceivable = Number((amount + vatAmount - whtAmount - retentionAmount).toFixed(2));
  return { amount, vatRate, vatAmount, whtRate, whtAmount, retentionAmount, netReceivable };
}

export function computeIpcAmounts(params: {
  grossValuation: number;
  previousCertified: number;
  retentionPct: number;
  advanceRecovery?: number;
  vatRate?: number;
  whtRate?: number;
}) {
  const gross = Math.max(0, Number(params.grossValuation || 0));
  const prev = Math.max(0, Number(params.previousCertified || 0));
  const currentWork = Math.max(0, gross - prev);
  const retPct = Math.max(0, Number(params.retentionPct ?? 5));
  const retentionDeducted = Number(((currentWork * retPct) / 100).toFixed(2));
  const advanceRecovery = Math.max(0, Number(params.advanceRecovery || 0));
  const taxableBase = Math.max(0, currentWork - retentionDeducted - advanceRecovery);
  const vatRate = params.vatRate !== undefined ? Number(params.vatRate) : 7.5;
  const whtRate = params.whtRate !== undefined ? Number(params.whtRate) : 5.0;
  const vatAmount = Number(((taxableBase * vatRate) / 100).toFixed(2));
  const whtAmount = Number(((taxableBase * whtRate) / 100).toFixed(2));
  const netPayable = Number((taxableBase + vatAmount - whtAmount).toFixed(2));
  return {
    grossValuation: gross,
    previousCertified: prev,
    retentionPct: retPct,
    retentionDeducted,
    advanceRecovery,
    vatAmount,
    whtAmount,
    netPayable,
  };
}

export function newAecId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

/**
 * Ensures all 20 AEC Practice Manager tables and indexes exist in the tenant's DEDICATED Neon DB.
 */
export async function ensureAecTables(sql: any, tenantSlug: string): Promise<void> {
  const key = tenantSlug.toLowerCase().trim();
  if (initializedAecTenants.has(key)) return;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_projects (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      code VARCHAR(64) NOT NULL,
      title VARCHAR(255) NOT NULL,
      client_id VARCHAR(191) DEFAULT '',
      client_name VARCHAR(255) NOT NULL DEFAULT '',
      discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
      contract_type VARCHAR(64) NOT NULL DEFAULT 'percentage',
      contract_value NUMERIC(15,2) NOT NULL DEFAULT 0,
      construction_budget NUMERIC(15,2) NOT NULL DEFAULT 0,
      fee_pct NUMERIC(6,3) NOT NULL DEFAULT 0,
      retention_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00,
      current_stage VARCHAR(64) NOT NULL DEFAULT 'RIBA_0',
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      site_location TEXT DEFAULT '',
      site_lat NUMERIC(10,7) DEFAULT NULL,
      site_lng NUMERIC(10,7) DEFAULT NULL,
      crm_deal_id VARCHAR(191) DEFAULT '',
      accounting_company_id VARCHAR(191) DEFAULT '',
      project_lead_id VARCHAR(191) DEFAULT '',
      start_date DATE DEFAULT NULL,
      target_end_date DATE DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_projects_tenant_code ON aec_projects(LOWER(tenant_slug), code);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_projects_tenant_status ON aec_projects(LOWER(tenant_slug), status, created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_project_stages (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      template_code VARCHAR(64) NOT NULL DEFAULT 'RIBA_0',
      sort_order INT NOT NULL DEFAULT 0,
      name VARCHAR(255) NOT NULL,
      weight_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
      fee_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      budgeted_hours NUMERIC(10,2) NOT NULL DEFAULT 0,
      due_date DATE DEFAULT NULL,
      signoff_status VARCHAR(32) NOT NULL DEFAULT 'pending',
      signed_by VARCHAR(191) DEFAULT '',
      signed_at TIMESTAMPTZ DEFAULT NULL,
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_stages_tenant_proj ON aec_project_stages(LOWER(tenant_slug), project_id, sort_order);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_fee_milestones (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      stage_id VARCHAR(191) DEFAULT '',
      label VARCHAR(255) NOT NULL,
      calculation_basis VARCHAR(64) NOT NULL DEFAULT 'stage_pct',
      amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      vat_rate NUMERIC(5,2) NOT NULL DEFAULT 7.50,
      vat_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      wht_rate NUMERIC(5,2) NOT NULL DEFAULT 5.00,
      wht_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      retention_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      net_receivable NUMERIC(15,2) NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'planned',
      accounting_invoice_id VARCHAR(191) DEFAULT '',
      invoiced_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_fees_tenant_proj ON aec_fee_milestones(LOWER(tenant_slug), project_id, status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_variations (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      vo_number VARCHAR(64) NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      fee_delta NUMERIC(15,2) NOT NULL DEFAULT 0,
      days_delta INT NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      requested_by VARCHAR(191) DEFAULT '',
      approved_by VARCHAR(191) DEFAULT '',
      approved_at TIMESTAMPTZ DEFAULT NULL,
      pdf_url TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_vo_tenant_num ON aec_variations(LOWER(tenant_slug), project_id, vo_number);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_timesheets (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      stage_id VARCHAR(191) DEFAULT '',
      employee_id VARCHAR(191) NOT NULL,
      employee_name VARCHAR(255) NOT NULL DEFAULT '',
      discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
      work_date DATE NOT NULL,
      hours NUMERIC(6,2) NOT NULL DEFAULT 0,
      billable BOOLEAN NOT NULL DEFAULT TRUE,
      cost_rate NUMERIC(12,2) NOT NULL DEFAULT 0,
      billing_rate NUMERIC(12,2) NOT NULL DEFAULT 0,
      description TEXT DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'submitted',
      approved_by VARCHAR(191) DEFAULT '',
      approved_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_ts_tenant_proj ON aec_timesheets(LOWER(tenant_slug), project_id, work_date DESC);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_ts_tenant_emp ON aec_timesheets(LOWER(tenant_slug), employee_id, work_date DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_project_expenses (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      stage_id VARCHAR(191) DEFAULT '',
      category VARCHAR(64) NOT NULL DEFAULT 'site_travel',
      description TEXT NOT NULL DEFAULT '',
      amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      reimbursable BOOLEAN NOT NULL DEFAULT TRUE,
      receipt_url TEXT DEFAULT '',
      accounting_expense_id VARCHAR(191) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'submitted',
      submitted_by VARCHAR(191) DEFAULT '',
      approved_by VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_exp_tenant_proj ON aec_project_expenses(LOWER(tenant_slug), project_id, status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_drawings (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      stage_id VARCHAR(191) DEFAULT '',
      drawing_no VARCHAR(100) NOT NULL,
      title VARCHAR(255) NOT NULL,
      discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
      scale VARCHAR(32) DEFAULT '1:100',
      paper_size VARCHAR(16) DEFAULT 'A1',
      current_revision VARCHAR(32) NOT NULL DEFAULT 'P01',
      status VARCHAR(32) NOT NULL DEFAULT 'wip',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_dwg_tenant_no ON aec_drawings(LOWER(tenant_slug), project_id, drawing_no);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_dwg_tenant_status ON aec_drawings(LOWER(tenant_slug), status, discipline);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_drawing_revisions (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      drawing_id VARCHAR(191) NOT NULL,
      project_id VARCHAR(191) NOT NULL,
      rev_code VARCHAR(32) NOT NULL,
      file_url TEXT NOT NULL,
      file_type VARCHAR(32) NOT NULL DEFAULT 'pdf',
      file_size_bytes BIGINT NOT NULL DEFAULT 0,
      checksum VARCHAR(128) DEFAULT '',
      uploaded_by VARCHAR(191) DEFAULT '',
      approved_by VARCHAR(191) DEFAULT '',
      approved_at TIMESTAMPTZ DEFAULT NULL,
      qr_token VARCHAR(128) NOT NULL,
      is_latest BOOLEAN NOT NULL DEFAULT TRUE,
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_rev_qr ON aec_drawing_revisions(qr_token);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_rev_tenant_dwg ON aec_drawing_revisions(LOWER(tenant_slug), drawing_id, created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_transmittals (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      transmittal_no VARCHAR(64) NOT NULL,
      recipient_name VARCHAR(255) NOT NULL,
      recipient_email VARCHAR(255) NOT NULL,
      recipient_role VARCHAR(64) DEFAULT 'client',
      purpose VARCHAR(64) NOT NULL DEFAULT 'for_approval',
      drawing_revision_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      pdf_url TEXT DEFAULT '',
      sent_by VARCHAR(191) DEFAULT '',
      sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      acknowledged_at TIMESTAMPTZ DEFAULT NULL,
      acknowledged_by VARCHAR(255) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_tr_tenant_no ON aec_transmittals(LOWER(tenant_slug), project_id, transmittal_no);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_site_reports (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      report_no VARCHAR(64) NOT NULL,
      visit_date DATE NOT NULL,
      weather VARCHAR(64) DEFAULT '',
      workforce_count INT NOT NULL DEFAULT 0,
      summary TEXT NOT NULL DEFAULT '',
      observations TEXT DEFAULT '',
      photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
      ncn_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
      site_lat NUMERIC(10,7) DEFAULT NULL,
      site_lng NUMERIC(10,7) DEFAULT NULL,
      pdf_url TEXT DEFAULT '',
      prepared_by VARCHAR(191) DEFAULT '',
      sent_to_client_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_site_tenant_proj ON aec_site_reports(LOWER(tenant_slug), project_id, visit_date DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_rfis (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      rfi_no VARCHAR(64) NOT NULL,
      discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
      subject VARCHAR(255) NOT NULL,
      question TEXT NOT NULL,
      raised_by_name VARCHAR(255) DEFAULT '',
      raised_by_type VARCHAR(32) NOT NULL DEFAULT 'contractor',
      assigned_to VARCHAR(191) DEFAULT '',
      due_date DATE DEFAULT NULL,
      response TEXT DEFAULT '',
      attachment_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
      status VARCHAR(32) NOT NULL DEFAULT 'open',
      closed_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_rfi_tenant_no ON aec_rfis(LOWER(tenant_slug), project_id, rfi_no);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_rfi_tenant_status ON aec_rfis(LOWER(tenant_slug), status, due_date);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_submittals (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      submittal_no VARCHAR(64) NOT NULL,
      discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
      category VARCHAR(64) NOT NULL DEFAULT 'shop_drawing',
      title VARCHAR(255) NOT NULL,
      contractor_name VARCHAR(255) DEFAULT '',
      spec_ref VARCHAR(128) DEFAULT '',
      attachment_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
      review_action VARCHAR(32) NOT NULL DEFAULT 'pending',
      reviewer_notes TEXT DEFAULT '',
      reviewed_by VARCHAR(191) DEFAULT '',
      reviewed_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_sub_tenant_proj ON aec_submittals(LOWER(tenant_slug), project_id, review_action);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_instructions (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      instruction_no VARCHAR(64) NOT NULL,
      instruction_type VARCHAR(16) NOT NULL DEFAULT 'AI',
      subject VARCHAR(255) NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      cost_impact NUMERIC(15,2) NOT NULL DEFAULT 0,
      time_impact_days INT NOT NULL DEFAULT 0,
      issued_by VARCHAR(191) DEFAULT '',
      issued_at TIMESTAMPTZ DEFAULT NULL,
      pdf_url TEXT DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_inst_tenant_proj ON aec_instructions(LOWER(tenant_slug), project_id, status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_snags (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      snag_no VARCHAR(64) NOT NULL,
      location VARCHAR(255) NOT NULL,
      discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
      severity VARCHAR(32) NOT NULL DEFAULT 'minor',
      description TEXT NOT NULL DEFAULT '',
      photo_before_url TEXT DEFAULT '',
      photo_after_url TEXT DEFAULT '',
      contractor_name VARCHAR(255) DEFAULT '',
      due_date DATE DEFAULT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'open',
      verified_by VARCHAR(191) DEFAULT '',
      verified_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_snags_tenant_proj ON aec_snags(LOWER(tenant_slug), project_id, status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_ipcs (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      ipc_number VARCHAR(64) NOT NULL,
      contractor_name VARCHAR(255) NOT NULL,
      valuation_period_start DATE DEFAULT NULL,
      valuation_period_end DATE DEFAULT NULL,
      gross_valuation NUMERIC(15,2) NOT NULL DEFAULT 0,
      previous_certified NUMERIC(15,2) NOT NULL DEFAULT 0,
      retention_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00,
      retention_deducted NUMERIC(15,2) NOT NULL DEFAULT 0,
      advance_recovery NUMERIC(15,2) NOT NULL DEFAULT 0,
      vat_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      wht_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      net_payable NUMERIC(15,2) NOT NULL DEFAULT 0,
      qs_verified_by VARCHAR(191) DEFAULT '',
      qs_verified_at TIMESTAMPTZ DEFAULT NULL,
      principal_certified_by VARCHAR(191) DEFAULT '',
      principal_certified_at TIMESTAMPTZ DEFAULT NULL,
      pdf_url TEXT DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_ipc_tenant_num ON aec_ipcs(LOWER(tenant_slug), project_id, ipc_number);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_ipc_tenant_status ON aec_ipcs(LOWER(tenant_slug), status, created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_subconsultants (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      vendor_id VARCHAR(191) DEFAULT '',
      firm_name VARCHAR(255) NOT NULL,
      discipline VARCHAR(64) NOT NULL DEFAULT 'structural',
      contact_name VARCHAR(255) DEFAULT '',
      contact_email VARCHAR(255) DEFAULT '',
      fee_basis VARCHAR(32) NOT NULL DEFAULT 'lump_sum',
      agreed_fee NUMERIC(15,2) NOT NULL DEFAULT 0,
      back_to_back BOOLEAN NOT NULL DEFAULT TRUE,
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_subcon_tenant_proj ON aec_subconsultants(LOWER(tenant_slug), project_id, status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_subconsultant_bills (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      subconsultant_id VARCHAR(191) NOT NULL,
      stage_id VARCHAR(191) DEFAULT '',
      milestone_label VARCHAR(255) NOT NULL,
      amount NUMERIC(15,2) NOT NULL DEFAULT 0,
      invoice_ref VARCHAR(128) DEFAULT '',
      file_url TEXT DEFAULT '',
      deliverable_verified BOOLEAN NOT NULL DEFAULT FALSE,
      accounting_bill_id VARCHAR(191) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_subbill_tenant_proj ON aec_subconsultant_bills(LOWER(tenant_slug), project_id, status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_permits (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      authority_name VARCHAR(255) NOT NULL,
      permit_type VARCHAR(128) NOT NULL,
      ref_no VARCHAR(128) DEFAULT '',
      submitted_at DATE DEFAULT NULL,
      query_notes TEXT DEFAULT '',
      approved_at DATE DEFAULT NULL,
      expiry_date DATE DEFAULT NULL,
      document_url TEXT DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'preparing',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_permits_tenant_proj ON aec_permits(LOWER(tenant_slug), project_id, status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_practice_licenses (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      holder_type VARCHAR(32) NOT NULL DEFAULT 'firm',
      employee_id VARCHAR(191) DEFAULT '',
      body_name VARCHAR(64) NOT NULL,
      license_or_policy_no VARCHAR(128) NOT NULL,
      seal_code VARCHAR(128) DEFAULT '',
      issued_at DATE DEFAULT NULL,
      expiry_date DATE DEFAULT NULL,
      document_url TEXT DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_lic_tenant_body ON aec_practice_licenses(LOWER(tenant_slug), body_name, expiry_date);`;

  await sql`
    CREATE TABLE IF NOT EXISTS aec_external_links (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      project_id VARCHAR(191) NOT NULL,
      collaborator_type VARCHAR(32) NOT NULL,
      collaborator_name VARCHAR(255) NOT NULL,
      collaborator_email VARCHAR(255) NOT NULL,
      token_hash VARCHAR(255) NOT NULL,
      scope_json JSONB NOT NULL DEFAULT '["rfi_submit","submittal_upload"]'::jsonb,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ DEFAULT NULL,
      last_accessed_at TIMESTAMPTZ DEFAULT NULL,
      created_by VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_ext_token ON aec_external_links(token_hash);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_aec_ext_tenant_proj ON aec_external_links(LOWER(tenant_slug), project_id, expires_at);`;

  initializedAecTenants.add(key);
}
