import { NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";

const initializedTenants = new Set<string>();
const migratedPrimaryTenants = new Set<string>();

export interface AccountingCompanyRow {
  id: string;
  tenant_slug: string;
  tenant_id: string;
  code: string;
  name: string;
  legal_name: string;
  rc_number: string;
  tin: string;
  base_currency: string;
  fiscal_year_start_month: number;
  coa_mode: "shared" | "independent";
  is_parent: boolean;
  status: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export type ResolvedAccountingCompany =
  | {
      ok: true;
      companyId: string;
      isConsolidated: boolean;
      company: AccountingCompanyRow | null;
      primaryCompany: AccountingCompanyRow;
      companies: AccountingCompanyRow[];
      effectiveCoaCompanyId: string;
      coaMode: "shared" | "independent" | "consolidated";
    }
  | { ok: false; response: NextResponse };

export async function resolveAccountingTenant(
  request: Request,
  body?: any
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

  if (!rawTenant || rawTenant === "default") {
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
  const sql = await getTenantSql(tenantSlug);
  await ensureAccountingTables(sql, tenantSlug);
  return { ok: true, tenantSlug, sql };
}

export async function ensureAccountingTables(sql: any, tenantSlug: string) {
  const key = tenantSlug.toLowerCase().trim();
  if (initializedTenants.has(key)) return;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_companies (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      code VARCHAR(64) NOT NULL,
      name VARCHAR(255) NOT NULL,
      legal_name VARCHAR(255) DEFAULT '',
      rc_number VARCHAR(64) DEFAULT '',
      tin VARCHAR(64) DEFAULT '',
      base_currency VARCHAR(16) NOT NULL DEFAULT 'NGN',
      fiscal_year_start_month INTEGER NOT NULL DEFAULT 1,
      coa_mode VARCHAR(32) NOT NULL DEFAULT 'shared',
      is_parent BOOLEAN NOT NULL DEFAULT FALSE,
      status VARCHAR(32) NOT NULL DEFAULT 'Active',
      description TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, code)
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_companies_tenant_status ON accounting_companies(LOWER(tenant_slug), status);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_companies_tenant_created ON accounting_companies(LOWER(tenant_slug), created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_coa (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      code VARCHAR(64) NOT NULL,
      name VARCHAR(255) NOT NULL,
      account_type VARCHAR(64) NOT NULL,
      normal_balance VARCHAR(16) NOT NULL DEFAULT 'Debit',
      parent_code VARCHAR(64) DEFAULT '',
      opening_balance NUMERIC(18, 2) NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, company_id, code)
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_coa_tenant_code ON accounting_coa(LOWER(tenant_slug), code);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_journals (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      journal_number VARCHAR(64) NOT NULL,
      entry_date VARCHAR(32) NOT NULL,
      reference VARCHAR(255) DEFAULT '',
      description TEXT DEFAULT '',
      source_module VARCHAR(64) DEFAULT 'Manual',
      source_id VARCHAR(191) DEFAULT '',
      currency VARCHAR(16) NOT NULL DEFAULT 'NGN',
      exchange_rate NUMERIC(18, 6) NOT NULL DEFAULT 1,
      rate_date VARCHAR(32) DEFAULT '',
      rate_source VARCHAR(64) DEFAULT 'Manual',
      status VARCHAR(32) NOT NULL DEFAULT 'Pending Approval',
      prepared_by VARCHAR(191) NOT NULL DEFAULT '',
      approved_by VARCHAR(191) DEFAULT '',
      approved_at TIMESTAMPTZ NULL,
      rejected_by VARCHAR(191) DEFAULT '',
      rejected_reason TEXT DEFAULT '',
      reversed_journal_id VARCHAR(191) DEFAULT '',
      idempotency_key VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_journals_tenant_created ON accounting_journals(LOWER(tenant_slug), created_at DESC);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_journals_tenant_status ON accounting_journals(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_journal_lines (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      journal_id VARCHAR(191) NOT NULL,
      account_code VARCHAR(64) DEFAULT '',
      account_name VARCHAR(255) NOT NULL,
      description TEXT DEFAULT '',
      debit NUMERIC(18, 2) NOT NULL DEFAULT 0,
      credit NUMERIC(18, 2) NOT NULL DEFAULT 0,
      base_debit NUMERIC(18, 2) NOT NULL DEFAULT 0,
      base_credit NUMERIC(18, 2) NOT NULL DEFAULT 0,
      department VARCHAR(128) DEFAULT '',
      project VARCHAR(128) DEFAULT '',
      cost_centre VARCHAR(128) DEFAULT '',
      counterparty VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_jlines_tenant_journal ON accounting_journal_lines(LOWER(tenant_slug), journal_id);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_bank_accounts (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      bank_name VARCHAR(191) NOT NULL,
      account_number VARCHAR(64) DEFAULT '',
      holder_name VARCHAR(191) DEFAULT '',
      account_type VARCHAR(64) NOT NULL DEFAULT 'Bank',
      chart_account VARCHAR(255) NOT NULL,
      currency VARCHAR(16) NOT NULL DEFAULT 'NGN',
      opening_balance NUMERIC(18, 2) NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'Active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_banks_tenant_created ON accounting_bank_accounts(LOWER(tenant_slug), created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_periods (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      name VARCHAR(191) NOT NULL,
      start_date VARCHAR(32) NOT NULL,
      end_date VARCHAR(32) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'Locked',
      closed_by VARCHAR(191) NOT NULL DEFAULT '',
      closed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      reopened_by VARCHAR(191) DEFAULT '',
      reopened_at TIMESTAMPTZ NULL,
      reopen_reason TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_periods_tenant_status ON accounting_periods(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_asset_profiles (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      name VARCHAR(191) NOT NULL,
      default_useful_life_years INTEGER NOT NULL DEFAULT 5,
      default_method VARCHAR(64) NOT NULL DEFAULT 'Straight-Line',
      capitalization_threshold NUMERIC(18, 2) NOT NULL DEFAULT 100000,
      asset_cost_account VARCHAR(255) NOT NULL,
      accum_depreciation_account VARCHAR(255) NOT NULL,
      depreciation_expense_account VARCHAR(255) NOT NULL,
      disposal_gain_loss_account VARCHAR(255) NOT NULL,
      clearing_account VARCHAR(255) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_asset_profiles_tenant ON accounting_asset_profiles(LOWER(tenant_slug), created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_fixed_assets (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      asset_code VARCHAR(64) NOT NULL,
      name VARCHAR(255) NOT NULL,
      category_id VARCHAR(191) NOT NULL,
      category_name VARCHAR(191) NOT NULL,
      in_service_date VARCHAR(32) NOT NULL,
      cost NUMERIC(18, 2) NOT NULL DEFAULT 0,
      salvage_value NUMERIC(18, 2) NOT NULL DEFAULT 0,
      useful_life_years INTEGER NOT NULL DEFAULT 5,
      method VARCHAR(64) NOT NULL DEFAULT 'Straight-Line',
      accumulated_depreciation NUMERIC(18, 2) NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'Active',
      disposal_date VARCHAR(32) DEFAULT '',
      disposal_proceeds NUMERIC(18, 2) DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_assets_tenant_status ON accounting_fixed_assets(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_reconciliations (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      bank_account_id VARCHAR(191) DEFAULT '',
      title VARCHAR(255) NOT NULL,
      type VARCHAR(64) NOT NULL DEFAULT 'Bank Statement',
      period_start VARCHAR(32) NOT NULL,
      period_end VARCHAR(32) NOT NULL,
      expected_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      actual_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      discrepancy NUMERIC(18, 2) NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'Flagged',
      prepared_by VARCHAR(191) NOT NULL DEFAULT '',
      resolved_by VARCHAR(191) DEFAULT '',
      resolved_at TIMESTAMPTZ NULL,
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_reconcil_tenant_status ON accounting_reconciliations(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_audit_logs (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      actor_name VARCHAR(191) NOT NULL,
      action VARCHAR(255) NOT NULL,
      section VARCHAR(64) NOT NULL,
      entity_id VARCHAR(191) DEFAULT '',
      details TEXT DEFAULT '',
      ip_address VARCHAR(64) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_audit_tenant_created ON accounting_audit_logs(LOWER(tenant_slug), created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_external_auditors (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      auditor_name VARCHAR(191) NOT NULL,
      firm_name VARCHAR(191) NOT NULL,
      email VARCHAR(191) NOT NULL,
      company_scope VARCHAR(191) NOT NULL DEFAULT 'Selected Company Only',
      period_window VARCHAR(128) NOT NULL DEFAULT 'FY 2026',
      expires_at VARCHAR(32) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'Active',
      granted_by VARCHAR(191) DEFAULT '',
      revoked_by VARCHAR(191) DEFAULT '',
      revoked_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_ext_aud_tenant_status ON accounting_external_auditors(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_budgets (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      name VARCHAR(255) NOT NULL,
      department VARCHAR(128) DEFAULT 'General',
      fiscal_year VARCHAR(16) NOT NULL DEFAULT '2026',
      category VARCHAR(128) NOT NULL,
      proposed_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      approved_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      committed_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      actual_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'Submitted',
      prepared_by VARCHAR(191) DEFAULT '',
      approved_by VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_budgets_tenant_fy ON accounting_budgets(LOWER(tenant_slug), fiscal_year);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_budget_exceptions (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      title VARCHAR(255) NOT NULL,
      department VARCHAR(128) DEFAULT 'General',
      amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      reason TEXT DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'Pending',
      requested_by VARCHAR(191) DEFAULT '',
      reviewed_by VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_bexc_tenant_status ON accounting_budget_exceptions(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_budget_revisions (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      budget_id VARCHAR(191) NOT NULL,
      budget_name VARCHAR(255) NOT NULL,
      previous_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      new_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      reason TEXT DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'Pending',
      requested_by VARCHAR(191) DEFAULT '',
      approved_by VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_brev_tenant_status ON accounting_budget_revisions(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_recurring_journals (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      profile_name VARCHAR(255) NOT NULL,
      frequency VARCHAR(64) NOT NULL,
      start_date VARCHAR(32) NOT NULL,
      end_date VARCHAR(32) DEFAULT '',
      next_run_date VARCHAR(32) NOT NULL,
      debit_account VARCHAR(255) DEFAULT '',
      credit_account VARCHAR(255) DEFAULT '',
      amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'Active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_recj_tenant_status ON accounting_recurring_journals(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_counterparties (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      kind VARCHAR(32) NOT NULL DEFAULT 'client',
      name VARCHAR(255) NOT NULL,
      sub_name VARCHAR(255) DEFAULT '',
      email VARCHAR(191) DEFAULT '',
      phone VARCHAR(64) DEFAULT '',
      category VARCHAR(128) DEFAULT '',
      company_name VARCHAR(255) DEFAULT '',
      website VARCHAR(255) DEFAULT '',
      vat VARCHAR(64) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'Active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_cparty_tenant_kind ON accounting_counterparties(LOWER(tenant_slug), kind);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_invoices (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      invoice_number VARCHAR(64) NOT NULL,
      customer_name VARCHAR(255) NOT NULL,
      customer_email VARCHAR(191) DEFAULT '',
      amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      due_date VARCHAR(32) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'Unpaid',
      description TEXT DEFAULT '',
      metadata JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`ALTER TABLE accounting_invoices ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;`;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_inv_tenant_status ON accounting_invoices(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS accounting_expenses (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      company_id VARCHAR(191) DEFAULT 'default',
      title VARCHAR(255) NOT NULL,
      category VARCHAR(128) NOT NULL,
      amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'Pending',
      requested_by VARCHAR(191) NOT NULL DEFAULT '',
      approved_by VARCHAR(191) DEFAULT '',
      description TEXT DEFAULT '',
      supporting_docs JSONB DEFAULT '[]'::jsonb,
      payment_receipt JSONB NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_accounting_exp_tenant_status ON accounting_expenses(LOWER(tenant_slug), status);`;

  initializedTenants.add(key);
}

export async function recordAccountingAudit(
  sql: any,
  params: {
    tenantSlug: string;
    companyId?: string;
    actorName: string;
    action: string;
    section: string;
    entityId?: string;
    details?: string;
    ipAddress?: string;
  }
) {
  const id = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await sql`
    INSERT INTO accounting_audit_logs (
      id, tenant_slug, company_id, actor_name, action, section, entity_id, details, ip_address
    ) VALUES (
      ${id},
      ${params.tenantSlug},
      ${params.companyId || "default"},
      ${params.actorName || "System"},
      ${params.action},
      ${params.section},
      ${params.entityId || ""},
      ${params.details || ""},
      ${params.ipAddress || ""}
    );
  `;
}

export function normalizeIsoDate(dateStr: string): string {
  if (!dateStr) return "";
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) {
    const [d, m, y] = trimmed.split("-");
    return `${y}-${m}-${d}`;
  }
  return trimmed.slice(0, 10);
}

export async function findLockedPeriodForDate(
  sql: any,
  tenantSlug: string,
  entryDate: string,
  companyId = "default"
) {
  const iso = normalizeIsoDate(entryDate);
  if (!iso) return null;
  const rows = await sql`
    SELECT id, name, start_date, end_date
    FROM accounting_periods
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND company_id = ${companyId}
      AND status = 'Locked'
      AND start_date <= ${iso}
      AND end_date >= ${iso}
    LIMIT 1;
  `;
  return rows[0] || null;
}

export function extractAccountCode(accountName: string): string {
  const match = (accountName || "").trim().match(/^([A-Za-z0-9_-]+)\s*-/);
  return match ? match[1].trim() : "";
}

function formatPrimaryCompanyName(tenantSlug: string): string {
  const words = (tenantSlug || "Company")
    .replace(/[-_]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  return `${words.join(" ") || "Company"} (Head Office)`;
}

function normalizeCompanyRow(r: any): AccountingCompanyRow {
  return {
    id: String(r.id),
    tenant_slug: String(r.tenant_slug),
    tenant_id: String(r.tenant_id || ""),
    code: String(r.code || "HQ"),
    name: String(r.name || ""),
    legal_name: String(r.legal_name || ""),
    rc_number: String(r.rc_number || ""),
    tin: String(r.tin || ""),
    base_currency: String(r.base_currency || "NGN"),
    fiscal_year_start_month: Number(r.fiscal_year_start_month || 1),
    coa_mode: r.coa_mode === "independent" ? "independent" : "shared",
    is_parent: Boolean(r.is_parent),
    status: String(r.status || "Active"),
    description: String(r.description || ""),
    created_at: r.created_at ? String(r.created_at) : "",
    updated_at: r.updated_at ? String(r.updated_at) : "",
  };
}

export async function migrateDefaultRecordsToPrimary(
  sql: any,
  tenantSlug: string,
  primaryCompanyId: string
): Promise<{ totalMigrated: number; byTable: Record<string, number> }> {
  const key = tenantSlug.toLowerCase().trim();
  const byTable: Record<string, number> = {};

  // 1. accounting_coa — guard against UNIQUE(tenant_slug, company_id, code) collisions
  const coaMoved = await sql`
    UPDATE accounting_coa c
    SET company_id = ${primaryCompanyId}, updated_at = NOW()
    WHERE LOWER(c.tenant_slug) = ${key}
      AND (c.company_id = 'default' OR c.company_id = '' OR c.company_id IS NULL)
      AND NOT EXISTS (
        SELECT 1 FROM accounting_coa existing
        WHERE LOWER(existing.tenant_slug) = ${key}
          AND existing.company_id = ${primaryCompanyId}
          AND existing.code = c.code
      )
    RETURNING c.id;
  `;
  await sql`
    DELETE FROM accounting_coa c
    WHERE LOWER(c.tenant_slug) = ${key}
      AND (c.company_id = 'default' OR c.company_id = '' OR c.company_id IS NULL)
      AND EXISTS (
        SELECT 1 FROM accounting_coa existing
        WHERE LOWER(existing.tenant_slug) = ${key}
          AND existing.company_id = ${primaryCompanyId}
          AND existing.code = c.code
      );
  `;
  byTable.accounting_coa = Array.isArray(coaMoved) ? coaMoved.length : 0;

  // 2-16: all remaining company-scoped accounting tables
  const jrnMoved = await sql`
    UPDATE accounting_journals SET company_id = ${primaryCompanyId}, updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_journals = Array.isArray(jrnMoved) ? jrnMoved.length : 0;

  const bankMoved = await sql`
    UPDATE accounting_bank_accounts SET company_id = ${primaryCompanyId}, updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_bank_accounts = Array.isArray(bankMoved) ? bankMoved.length : 0;

  const perMoved = await sql`
    UPDATE accounting_periods SET company_id = ${primaryCompanyId}
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_periods = Array.isArray(perMoved) ? perMoved.length : 0;

  const apMoved = await sql`
    UPDATE accounting_asset_profiles SET company_id = ${primaryCompanyId}
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_asset_profiles = Array.isArray(apMoved) ? apMoved.length : 0;

  const faMoved = await sql`
    UPDATE accounting_fixed_assets SET company_id = ${primaryCompanyId}, updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_fixed_assets = Array.isArray(faMoved) ? faMoved.length : 0;

  const recMoved = await sql`
    UPDATE accounting_reconciliations SET company_id = ${primaryCompanyId}
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_reconciliations = Array.isArray(recMoved) ? recMoved.length : 0;

  const audMoved = await sql`
    UPDATE accounting_audit_logs SET company_id = ${primaryCompanyId}
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_audit_logs = Array.isArray(audMoved) ? audMoved.length : 0;

  const extMoved = await sql`
    UPDATE accounting_external_auditors SET company_id = ${primaryCompanyId}
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_external_auditors = Array.isArray(extMoved) ? extMoved.length : 0;

  const bdgMoved = await sql`
    UPDATE accounting_budgets SET company_id = ${primaryCompanyId}, updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_budgets = Array.isArray(bdgMoved) ? bdgMoved.length : 0;

  const bexcMoved = await sql`
    UPDATE accounting_budget_exceptions SET company_id = ${primaryCompanyId}
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_budget_exceptions = Array.isArray(bexcMoved) ? bexcMoved.length : 0;

  const brevMoved = await sql`
    UPDATE accounting_budget_revisions SET company_id = ${primaryCompanyId}
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_budget_revisions = Array.isArray(brevMoved) ? brevMoved.length : 0;

  const recjMoved = await sql`
    UPDATE accounting_recurring_journals SET company_id = ${primaryCompanyId}
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_recurring_journals = Array.isArray(recjMoved) ? recjMoved.length : 0;

  const cpMoved = await sql`
    UPDATE accounting_counterparties SET company_id = ${primaryCompanyId}, updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_counterparties = Array.isArray(cpMoved) ? cpMoved.length : 0;

  const invMoved = await sql`
    UPDATE accounting_invoices SET company_id = ${primaryCompanyId}, updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_invoices = Array.isArray(invMoved) ? invMoved.length : 0;

  const expMoved = await sql`
    UPDATE accounting_expenses SET company_id = ${primaryCompanyId}, updated_at = NOW()
    WHERE LOWER(tenant_slug) = ${key} AND (company_id = 'default' OR company_id = '' OR company_id IS NULL)
    RETURNING id;
  `;
  byTable.accounting_expenses = Array.isArray(expMoved) ? expMoved.length : 0;

  const totalMigrated = Object.values(byTable).reduce((sum, n) => sum + n, 0);
  return { totalMigrated, byTable };
}

export async function ensurePrimaryCompanyAndMigrateDefaults(
  sql: any,
  tenantSlug: string,
  forceMigrate = false
): Promise<{
  primaryCompany: AccountingCompanyRow;
  companies: AccountingCompanyRow[];
  migrationResult: { totalMigrated: number; byTable: Record<string, number> } | null;
}> {
  const key = tenantSlug.toLowerCase().trim();
  let rows = await sql`
    SELECT *
    FROM accounting_companies
    WHERE LOWER(tenant_slug) = ${key}
    ORDER BY is_parent DESC, created_at ASC;
  `;

  if (!rows || rows.length === 0) {
    const primaryId = `comp-primary-${key.replace(/[^a-z0-9]/g, "") || "hq"}`;
    const primaryName = formatPrimaryCompanyName(key);
    await sql`
      INSERT INTO accounting_companies (
        id, tenant_slug, code, name, legal_name, base_currency,
        fiscal_year_start_month, coa_mode, is_parent, status, description
      ) VALUES (
        ${primaryId}, ${key}, 'HQ', ${primaryName}, '', 'NGN',
        1, 'independent', TRUE, 'Active',
        'Primary parent entity & group headquarters'
      )
      ON CONFLICT (id) DO NOTHING;
    `;
    rows = await sql`
      SELECT *
      FROM accounting_companies
      WHERE LOWER(tenant_slug) = ${key}
      ORDER BY is_parent DESC, created_at ASC;
    `;
  }

  let companies: AccountingCompanyRow[] = rows.map(normalizeCompanyRow);
  let primaryCompany = companies.find((c: AccountingCompanyRow) => c.is_parent) || companies[0];

  if (primaryCompany && !primaryCompany.is_parent) {
    await sql`
      UPDATE accounting_companies
      SET is_parent = TRUE, coa_mode = 'independent', updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${key} AND id = ${primaryCompany.id};
    `;
    primaryCompany = { ...primaryCompany, is_parent: true, coa_mode: "independent" };
    companies = companies.map((c: AccountingCompanyRow) =>
      c.id === primaryCompany.id ? primaryCompany : c
    );
  }

  let migrationResult: { totalMigrated: number; byTable: Record<string, number> } | null = null;
  if (forceMigrate || !migratedPrimaryTenants.has(key)) {
    migrationResult = await migrateDefaultRecordsToPrimary(sql, key, primaryCompany.id);
    migratedPrimaryTenants.add(key);
  }

  return { primaryCompany, companies, migrationResult };
}

export async function resolveAccountingCompany(
  request: Request,
  sql: any,
  tenantSlug: string,
  body?: any,
  options?: { requireSpecificCompany?: boolean }
): Promise<ResolvedAccountingCompany> {
  const url = new URL(request.url);
  const rawRequested = String(
    request.headers.get("x-company-id") ||
      url.searchParams.get("companyId") ||
      body?.companyId ||
      body?.company_id ||
      ""
  ).trim();
  const normalizedReq = rawRequested.toLowerCase();

  const { primaryCompany, companies } = await ensurePrimaryCompanyAndMigrateDefaults(
    sql,
    tenantSlug
  );

  if (normalizedReq === "consolidated" || normalizedReq === "all") {
    if (options?.requireSpecificCompany) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            success: false,
            error:
              "Select a specific company or subsidiary before creating or modifying records.",
          },
          { status: 400 }
        ),
      };
    }
    return {
      ok: true,
      companyId: "consolidated",
      isConsolidated: true,
      company: null,
      primaryCompany,
      companies,
      effectiveCoaCompanyId: primaryCompany.id,
      coaMode: "consolidated",
    };
  }

  const matched =
    !rawRequested || normalizedReq === "default"
      ? primaryCompany
      : companies.find((c) => c.id === rawRequested) || primaryCompany;

  const coaMode: "shared" | "independent" =
    matched.is_parent || matched.coa_mode === "independent" ? "independent" : "shared";
  const effectiveCoaCompanyId =
    coaMode === "independent" ? matched.id : primaryCompany.id;

  return {
    ok: true,
    companyId: matched.id,
    isConsolidated: false,
    company: matched,
    primaryCompany,
    companies,
    effectiveCoaCompanyId,
    coaMode,
  };
}

export async function cloneCoaBetweenCompanies(
  sql: any,
  tenantSlug: string,
  sourceCompanyId: string,
  targetCompanyId: string
): Promise<number> {
  const key = tenantSlug.toLowerCase().trim();
  if (!sourceCompanyId || !targetCompanyId || sourceCompanyId === targetCompanyId) {
    return 0;
  }

  const sourceAccounts = await sql`
    SELECT code, name, account_type, normal_balance, parent_code, is_active
    FROM accounting_coa
    WHERE LOWER(tenant_slug) = ${key}
      AND company_id = ${sourceCompanyId}
    ORDER BY code ASC;
  `;

  let clonedCount = 0;
  for (const acct of sourceAccounts) {
    const newId = `coa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const inserted = await sql`
      INSERT INTO accounting_coa (
        id, tenant_slug, company_id, code, name, account_type, normal_balance,
        parent_code, opening_balance, is_active
      ) VALUES (
        ${newId}, ${key}, ${targetCompanyId}, ${acct.code}, ${acct.name},
        ${acct.account_type}, ${acct.normal_balance}, ${acct.parent_code || ""},
        0, ${acct.is_active !== false}
      )
      ON CONFLICT (tenant_slug, company_id, code) DO NOTHING
      RETURNING id;
    `;
    if (Array.isArray(inserted) && inserted.length > 0) {
      clonedCount += 1;
    }
  }
  return clonedCount;
}
