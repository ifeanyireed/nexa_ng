import { NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";

const initializedTenants = new Set<string>();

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
