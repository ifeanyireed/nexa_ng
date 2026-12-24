import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";

const initializedStrategyTenants = new Set<string>();

export interface StrategyActor {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  assignedPages: string[];
}

export function isMDOrAdmin(actor: StrategyActor): boolean {
  const r = actor.role.toLowerCase().trim();
  return r === "md" || r === "admin";
}

export function isGM(actor: StrategyActor): boolean {
  const r = actor.role.toLowerCase().trim();
  return r === "general_manager" || r === "gm";
}

export function isExecutive(actor: StrategyActor): boolean {
  return isMDOrAdmin(actor) || isGM(actor);
}

export function isMarketingLead(actor: StrategyActor): boolean {
  const r = actor.role.toLowerCase().trim();
  return r === "marketer" || r === "marketing_manager" || actor.assignedPages.includes("crm");
}

export function isFinanceRole(actor: StrategyActor): boolean {
  const r = actor.role.toLowerCase().trim();
  return r === "accountant" || r === "accounts_payable" || r === "accounts_receivable" || r === "finance";
}

export function canManageDepartment(actor: StrategyActor, departmentCode: string): boolean {
  if (isExecutive(actor)) return true;
  const r = actor.role.toLowerCase().trim();
  if (r !== "manager") return false;
  const actorDept = (actor.department || "").toLowerCase().trim();
  const targetDept = (departmentCode || "").toLowerCase().trim();
  if (!actorDept || !targetDept) return false;
  return actorDept === targetDept || actorDept.includes(targetDept) || targetDept.includes(actorDept);
}

function parseAssignedPages(val: any): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((x) => String(x || "").toLowerCase().trim()).filter(Boolean);
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x || "").toLowerCase().trim()).filter(Boolean);
    } catch {
      return val.split(",").map((x) => x.toLowerCase().trim()).filter(Boolean);
    }
  }
  return [];
}

export async function resolveStrategyTenant(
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

  // Master provisioning gate: check platform_tenants.erp_modules.strategy
  const masterUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
  if (masterUrl) {
    try {
      const masterSql = neon(masterUrl);
      const rows = await masterSql`
        SELECT erp_modules
        FROM platform_tenants
        WHERE LOWER(slug) = ${tenantSlug}
        LIMIT 1;
      `;
      if (rows.length > 0 && rows[0].erp_modules && rows[0].erp_modules.strategy === false) {
        return {
          ok: false,
          response: NextResponse.json(
            {
              success: false,
              error: "Strategy & Operations module is not provisioned for this tenant.",
            },
            { status: 403 }
          ),
        };
      }
    } catch {
      // Master check non-fatal if registry table not reachable in local test
    }
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureStrategyTables(sql, tenantSlug);
    return { ok: true, tenantSlug, sql };
  } catch (err: any) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: err?.message || "Failed to initialize Strategy database" },
        { status: 500 }
      ),
    };
  }
}

export async function resolveStrategyActor(
  request: Request,
  sql: any,
  tenantSlug: string,
  body?: any
): Promise<StrategyActor> {
  const headerId = request.headers.get("x-actor-id") || body?.actorId || "";
  const headerEmail = (request.headers.get("x-actor-email") || body?.actorEmail || "").toLowerCase().trim();
  const headerName = request.headers.get("x-actor-name") || body?.actorName || "";
  const headerRole = (request.headers.get("x-actor-role") || body?.actorRole || "employee").toLowerCase().trim();
  const headerDept = request.headers.get("x-actor-department") || body?.actorDepartment || "";

  // Verify against tenant "User" table when possible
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
    } catch {
      // "User" table may reside in service_users; fall through to header-verified context
    }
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

export async function ensureStrategyTables(sql: any, tenantSlug: string) {
  const key = tenantSlug.toLowerCase().trim();
  if (initializedStrategyTenants.has(key)) return;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_annual_missions (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      fiscal_year INT NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT DEFAULT '',
      currency VARCHAR(16) NOT NULL DEFAULT 'NGN',
      financial_target NUMERIC(18, 2) NOT NULL DEFAULT 0,
      computed_progress_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
      executive_sponsor_id VARCHAR(191) DEFAULT '',
      executive_sponsor_name VARCHAR(255) DEFAULT '',
      coordinated_by_gm_id VARCHAR(191) DEFAULT '',
      approved_by_md_id VARCHAR(191) DEFAULT '',
      approved_at TIMESTAMPTZ DEFAULT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, fiscal_year, title)
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_missions_tenant_status ON strategy_annual_missions(LOWER(tenant_slug), status);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_missions_tenant_created ON strategy_annual_missions(LOWER(tenant_slug), created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_business_lines (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      mission_id VARCHAR(191) NOT NULL,
      code VARCHAR(64) NOT NULL,
      name VARCHAR(255) NOT NULL,
      annual_target NUMERIC(18, 2) NOT NULL DEFAULT 0,
      owner_id VARCHAR(191) DEFAULT '',
      owner_name VARCHAR(255) DEFAULT '',
      accounting_dimension_tag VARCHAR(191) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_bl_tenant_mission ON strategy_business_lines(LOWER(tenant_slug), mission_id);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_objectives (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      mission_id VARCHAR(191) NOT NULL,
      business_line_id VARCHAR(191) DEFAULT '',
      quarter INT DEFAULT NULL,
      objective_type VARCHAR(32) NOT NULL DEFAULT 'financial',
      title VARCHAR(255) NOT NULL,
      success_indicators JSONB NOT NULL DEFAULT '[]'::jsonb,
      target_value NUMERIC(18, 2) NOT NULL DEFAULT 0,
      unit VARCHAR(64) DEFAULT '',
      weight NUMERIC(5, 2) NOT NULL DEFAULT 0,
      sponsor_id VARCHAR(191) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_obj_tenant_mission ON strategy_objectives(LOWER(tenant_slug), mission_id);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_monthly_targets (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      mission_id VARCHAR(191) NOT NULL,
      business_line_id VARCHAR(191) DEFAULT '',
      objective_id VARCHAR(191) DEFAULT '',
      fiscal_year INT NOT NULL,
      quarter INT NOT NULL,
      month INT NOT NULL,
      revenue_target NUMERIC(18, 2) NOT NULL DEFAULT 0,
      operational_target_label VARCHAR(255) DEFAULT '',
      operational_target_value NUMERIC(18, 2) NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_mt_tenant_year ON strategy_monthly_targets(LOWER(tenant_slug), fiscal_year, month);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_milestones (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      mission_id VARCHAR(191) DEFAULT '',
      business_line_id VARCHAR(191) DEFAULT '',
      department_code VARCHAR(64) DEFAULT '',
      category VARCHAR(64) NOT NULL DEFAULT 'quarterly_milestone',
      title VARCHAR(255) NOT NULL,
      description TEXT DEFAULT '',
      start_date DATE NOT NULL,
      due_date DATE NOT NULL,
      predecessor_milestone_id VARCHAR(191) DEFAULT '',
      owner_id VARCHAR(191) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'planned',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_ms_tenant_due ON strategy_milestones(LOWER(tenant_slug), due_date);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_department_missions (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      mission_id VARCHAR(191) DEFAULT '',
      business_line_id VARCHAR(191) DEFAULT '',
      objective_id VARCHAR(191) DEFAULT '',
      milestone_id VARCHAR(191) DEFAULT '',
      department_code VARCHAR(64) NOT NULL,
      department_name VARCHAR(255) NOT NULL,
      mission_statement TEXT NOT NULL,
      department_head_id VARCHAR(191) NOT NULL,
      department_head_name VARCHAR(255) DEFAULT '',
      proposal_status VARCHAR(32) NOT NULL DEFAULT 'draft',
      gm_reviewed_by VARCHAR(191) DEFAULT '',
      gm_reviewed_at TIMESTAMPTZ DEFAULT NULL,
      gm_review_notes TEXT DEFAULT '',
      approved_by VARCHAR(191) DEFAULT '',
      approved_at TIMESTAMPTZ DEFAULT NULL,
      quarterly_targets JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_dm_tenant_dept ON strategy_department_missions(LOWER(tenant_slug), department_code);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_deliverables (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      department_mission_id VARCHAR(191) NOT NULL,
      department_code VARCHAR(64) NOT NULL,
      milestone_id VARCHAR(191) DEFAULT '',
      crm_campaign_id VARCHAR(191) DEFAULT '',
      title VARCHAR(255) NOT NULL,
      description TEXT DEFAULT '',
      expected_outputs TEXT DEFAULT '',
      acceptance_criteria TEXT DEFAULT '',
      deliverable_type VARCHAR(32) NOT NULL DEFAULT 'quantitative',
      planned_target_value NUMERIC(18, 2) NOT NULL DEFAULT 0,
      planned_target_unit VARCHAR(64) DEFAULT '',
      submitted_result_value NUMERIC(18, 2) DEFAULT NULL,
      submitted_result_notes TEXT DEFAULT '',
      approved_result_value NUMERIC(18, 2) DEFAULT NULL,
      quality_rating NUMERIC(4, 2) DEFAULT NULL,
      weight NUMERIC(5, 2) NOT NULL DEFAULT 10,
      accountable_owner_id VARCHAR(191) NOT NULL,
      accountable_owner_name VARCHAR(255) DEFAULT '',
      reviewer_id VARCHAR(191) NOT NULL DEFAULT '',
      created_by_id VARCHAR(191) NOT NULL DEFAULT '',
      priority VARCHAR(16) NOT NULL DEFAULT 'medium',
      status VARCHAR(32) NOT NULL DEFAULT 'not_started',
      blocker_reason TEXT DEFAULT '',
      escalated_to_gm BOOLEAN NOT NULL DEFAULT FALSE,
      escalation_notes TEXT DEFAULT '',
      is_approved_exception BOOLEAN NOT NULL DEFAULT FALSE,
      exception_reason TEXT DEFAULT '',
      leave_excluded BOOLEAN NOT NULL DEFAULT FALSE,
      start_date DATE DEFAULT NULL,
      due_date DATE NOT NULL,
      submitted_at TIMESTAMPTZ DEFAULT NULL,
      approved_at TIMESTAMPTZ DEFAULT NULL,
      approved_by VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_deliv_tenant_status ON strategy_deliverables(LOWER(tenant_slug), status);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_deliv_tenant_owner ON strategy_deliverables(LOWER(tenant_slug), accountable_owner_id);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_deliv_tenant_dept ON strategy_deliverables(LOWER(tenant_slug), department_code);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_deliverable_dependencies (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      deliverable_id VARCHAR(191) NOT NULL,
      depends_on_deliverable_id VARCHAR(191) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, deliverable_id, depends_on_deliverable_id)
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_deliverable_contributors (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      deliverable_id VARCHAR(191) NOT NULL,
      user_id VARCHAR(191) NOT NULL,
      user_name VARCHAR(255) DEFAULT '',
      contribution_role VARCHAR(128) DEFAULT 'Contributor',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, deliverable_id, user_id)
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_deliverable_evidence (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      deliverable_id VARCHAR(191) NOT NULL,
      uploaded_by_id VARCHAR(191) NOT NULL,
      file_url TEXT DEFAULT '',
      link_url TEXT DEFAULT '',
      crm_record_ref VARCHAR(191) DEFAULT '',
      accounting_record_ref VARCHAR(191) DEFAULT '',
      file_name VARCHAR(255) DEFAULT '',
      evidence_type VARCHAR(64) DEFAULT 'file',
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_deliverable_comments (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      deliverable_id VARCHAR(191) NOT NULL,
      author_id VARCHAR(191) NOT NULL,
      author_name VARCHAR(255) DEFAULT '',
      event_type VARCHAR(64) NOT NULL DEFAULT 'comment',
      body TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_monthly_checkpoints (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      employee_id VARCHAR(191) NOT NULL,
      employee_name VARCHAR(255) DEFAULT '',
      department_code VARCHAR(64) NOT NULL,
      period_year INT NOT NULL,
      period_month INT NOT NULL,
      assigned_count INT NOT NULL DEFAULT 0,
      approved_count INT NOT NULL DEFAULT 0,
      incomplete_count INT NOT NULL DEFAULT 0,
      approved_leave_days INT NOT NULL DEFAULT 0,
      deliverables_points NUMERIC(5, 2) NOT NULL DEFAULT 0,
      quality_points NUMERIC(5, 2) NOT NULL DEFAULT 0,
      timeliness_points NUMERIC(5, 2) NOT NULL DEFAULT 0,
      reporting_points NUMERIC(5, 2) NOT NULL DEFAULT 0,
      collaboration_points NUMERIC(5, 2) NOT NULL DEFAULT 0,
      final_execution_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
      scoring_policy_id VARCHAR(191) DEFAULT '',
      exceptions_summary TEXT DEFAULT '',
      manager_notes TEXT DEFAULT '',
      dispute_status VARCHAR(32) NOT NULL DEFAULT 'none',
      dispute_reason TEXT DEFAULT '',
      dispute_resolution TEXT DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      approved_by_dept_head VARCHAR(191) DEFAULT '',
      gm_reviewed_by VARCHAR(191) DEFAULT '',
      locked_by VARCHAR(191) DEFAULT '',
      locked_at TIMESTAMPTZ DEFAULT NULL,
      hr_appraisal_cycle_id VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, employee_id, period_year, period_month)
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_chk_tenant_period ON strategy_monthly_checkpoints(LOWER(tenant_slug), period_year, period_month);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_checkpoint_items (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      checkpoint_id VARCHAR(191) NOT NULL,
      deliverable_id VARCHAR(191) NOT NULL,
      deliverable_title VARCHAR(255) DEFAULT '',
      weight_at_checkpoint NUMERIC(5, 2) NOT NULL DEFAULT 0,
      status_at_checkpoint VARCHAR(32) NOT NULL DEFAULT '',
      timeliness_status VARCHAR(32) DEFAULT 'on_time',
      points_awarded NUMERIC(5, 2) NOT NULL DEFAULT 0,
      on_time BOOLEAN NOT NULL DEFAULT TRUE,
      quality_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
      exception_approved BOOLEAN NOT NULL DEFAULT FALSE,
      leave_excluded BOOLEAN NOT NULL DEFAULT FALSE,
      evidence_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`ALTER TABLE strategy_checkpoint_items ADD COLUMN IF NOT EXISTS timeliness_status VARCHAR(32) DEFAULT 'on_time';`;
  await sql`ALTER TABLE strategy_checkpoint_items ADD COLUMN IF NOT EXISTS points_awarded NUMERIC(5, 2) NOT NULL DEFAULT 0;`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_payment_eligibility (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      checkpoint_id VARCHAR(191) NOT NULL,
      employee_id VARCHAR(191) NOT NULL,
      employee_name VARCHAR(255) DEFAULT '',
      period_year INT NOT NULL,
      period_month INT NOT NULL,
      execution_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
      assessment_band VARCHAR(64) NOT NULL DEFAULT 'Pending',
      eligibility_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
      eligibility_status VARCHAR(32) NOT NULL DEFAULT 'pending',
      payroll_run_ref VARCHAR(191) DEFAULT '',
      accounting_payout_ref VARCHAR(191) DEFAULT '',
      authorized_by VARCHAR(191) DEFAULT '',
      authorized_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, checkpoint_id)
    );
  `;
  await sql`ALTER TABLE strategy_payment_eligibility ADD COLUMN IF NOT EXISTS accounting_payout_ref VARCHAR(191) DEFAULT '';`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_territories (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      code VARCHAR(64) NOT NULL,
      name VARCHAR(255) NOT NULL,
      region_state VARCHAR(128) DEFAULT '',
      lga VARCHAR(128) DEFAULT '',
      target_vertical VARCHAR(64) NOT NULL DEFAULT 'both',
      assigned_supervisor_id VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_field_agents (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      agent_code VARCHAR(64) NOT NULL,
      full_name VARCHAR(255) NOT NULL,
      email VARCHAR(255) DEFAULT '',
      phone VARCHAR(64) DEFAULT '',
      agent_type VARCHAR(64) NOT NULL DEFAULT 'nysc_school',
      territory_id VARCHAR(191) DEFAULT '',
      supervisor_id VARCHAR(191) DEFAULT '',
      onboarding_status VARCHAR(32) NOT NULL DEFAULT 'pending',
      payout_bank_details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_agents_tenant_type ON strategy_field_agents(LOWER(tenant_slug), agent_type);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_field_visits (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      agent_id VARCHAR(191) NOT NULL,
      territory_id VARCHAR(191) DEFAULT '',
      prospect_name VARCHAR(255) NOT NULL,
      prospect_type VARCHAR(32) NOT NULL DEFAULT 'school',
      location VARCHAR(255) DEFAULT '',
      visit_date DATE NOT NULL,
      contact_person VARCHAR(255) DEFAULT '',
      contact_phone VARCHAR(64) DEFAULT '',
      crm_lead_id VARCHAR(191) DEFAULT '',
      outcome VARCHAR(128) DEFAULT '',
      evidence_url TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_field_activations (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      agent_id VARCHAR(191) NOT NULL,
      visit_id VARCHAR(191) DEFAULT '',
      attributed_account_id VARCHAR(191) NOT NULL,
      attributed_account_name VARCHAR(255) DEFAULT '',
      product_line VARCHAR(64) NOT NULL DEFAULT 'ofia',
      subscription_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      activation_verified BOOLEAN NOT NULL DEFAULT FALSE,
      payment_verified BOOLEAN NOT NULL DEFAULT FALSE,
      verified_by VARCHAR(191) DEFAULT '',
      verified_at TIMESTAMPTZ DEFAULT NULL,
      accounting_receipt_ref VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, attributed_account_id, product_line)
    );
  `;
  await sql`ALTER TABLE strategy_field_activations ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_commission_rules (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      name VARCHAR(255) NOT NULL,
      agent_type VARCHAR(64) NOT NULL DEFAULT 'nysc_school',
      product_line VARCHAR(64) NOT NULL DEFAULT 'results_pro',
      trigger_event VARCHAR(64) NOT NULL DEFAULT 'qualified_activation',
      calc_mode VARCHAR(32) NOT NULL DEFAULT 'flat',
      rate_value NUMERIC(18, 4) NOT NULL DEFAULT 0,
      requires_verified_activation BOOLEAN NOT NULL DEFAULT TRUE,
      requires_verified_payment BOOLEAN NOT NULL DEFAULT TRUE,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_commission_claims (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      agent_id VARCHAR(191) NOT NULL,
      activation_id VARCHAR(191) NOT NULL,
      rule_id VARCHAR(191) DEFAULT '',
      claim_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
      status VARCHAR(32) NOT NULL DEFAULT 'submitted',
      approved_by VARCHAR(191) DEFAULT '',
      accounting_bill_id VARCHAR(191) DEFAULT '',
      paid_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_mission_templates (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      title VARCHAR(255) NOT NULL,
      category VARCHAR(64) DEFAULT 'annual',
      template_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_deliverable_templates (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      title VARCHAR(255) NOT NULL,
      department_code VARCHAR(64) DEFAULT '',
      template_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_scoring_policies (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      name VARCHAR(255) NOT NULL,
      dimension_weights JSONB NOT NULL DEFAULT '{}'::jsonb,
      eligibility_bands JSONB NOT NULL DEFAULT '[]'::jsonb,
      quarterly_hr_weights JSONB NOT NULL DEFAULT '{}'::jsonb,
      is_default BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_approval_workflows (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      entity_type VARCHAR(64) NOT NULL,
      steps JSONB NOT NULL DEFAULT '[]'::jsonb,
      escalation_hours INT NOT NULL DEFAULT 48,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_notification_rules (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      event_key VARCHAR(128) NOT NULL,
      lead_time_hours INT NOT NULL DEFAULT 24,
      channels JSONB NOT NULL DEFAULT '["in_app","email"]'::jsonb,
      recipient_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_audit_log (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      actor_id VARCHAR(191) NOT NULL,
      actor_role VARCHAR(64) NOT NULL,
      entity_type VARCHAR(64) NOT NULL,
      entity_id VARCHAR(191) NOT NULL,
      action VARCHAR(64) NOT NULL,
      before_state JSONB DEFAULT NULL,
      after_state JSONB DEFAULT NULL,
      reason TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_audit_tenant_created ON strategy_audit_log(LOWER(tenant_slug), created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_quarterly_hr_reviews (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      employee_id VARCHAR(191) NOT NULL,
      employee_name VARCHAR(255) NOT NULL,
      department_code VARCHAR(64) DEFAULT '',
      fiscal_year INT NOT NULL,
      quarter INT NOT NULL,
      operational_delivery_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
      quality_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
      reliability_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
      teamwork_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
      development_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
      final_quarterly_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
      linked_checkpoint_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      self_assessment TEXT DEFAULT '',
      manager_feedback TEXT DEFAULT '',
      md_notes TEXT DEFAULT '',
      development_plan TEXT DEFAULT '',
      pip_required BOOLEAN NOT NULL DEFAULT FALSE,
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      reviewed_by_manager VARCHAR(191) DEFAULT '',
      approved_by_md VARCHAR(191) DEFAULT '',
      finalized_by_hr VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, employee_id, fiscal_year, quarter)
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_qhr_tenant_period ON strategy_quarterly_hr_reviews(LOWER(tenant_slug), fiscal_year, quarter);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_qhr_tenant_status ON strategy_quarterly_hr_reviews(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_notification_dispatches (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      rule_id VARCHAR(191) DEFAULT '',
      event_key VARCHAR(128) NOT NULL,
      entity_type VARCHAR(64) DEFAULT '',
      entity_id VARCHAR(191) DEFAULT '',
      recipient_id VARCHAR(191) DEFAULT '',
      recipient_role VARCHAR(64) DEFAULT '',
      title VARCHAR(255) NOT NULL,
      message TEXT DEFAULT '',
      channel VARCHAR(32) NOT NULL DEFAULT 'in_app',
      status VARCHAR(32) NOT NULL DEFAULT 'sent',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_notif_disp_tenant_created ON strategy_notification_dispatches(LOWER(tenant_slug), created_at DESC);`;

  // Additive columns for 11-Stage Annual Mission Setup Wizard & Campaign Integration
  await sql`ALTER TABLE strategy_annual_missions ADD COLUMN IF NOT EXISTS plan_mode VARCHAR(32) NOT NULL DEFAULT 'initial_setup';`;
  await sql`ALTER TABLE strategy_annual_missions ADD COLUMN IF NOT EXISTS period_start_date DATE DEFAULT NULL;`;
  await sql`ALTER TABLE strategy_annual_missions ADD COLUMN IF NOT EXISTS period_end_date DATE DEFAULT NULL;`;
  await sql`ALTER TABLE strategy_annual_missions ADD COLUMN IF NOT EXISTS measurement_source VARCHAR(128) NOT NULL DEFAULT 'accounting_verified_collections';`;
  await sql`ALTER TABLE strategy_annual_missions ADD COLUMN IF NOT EXISTS allow_unallocated_balance BOOLEAN NOT NULL DEFAULT FALSE;`;
  await sql`ALTER TABLE strategy_annual_missions ADD COLUMN IF NOT EXISTS published_version_snapshot JSONB DEFAULT NULL;`;
  await sql`ALTER TABLE strategy_annual_missions ADD COLUMN IF NOT EXISTS activated_by VARCHAR(191) DEFAULT '';`;
  await sql`ALTER TABLE strategy_annual_missions ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ DEFAULT NULL;`;

  await sql`ALTER TABLE strategy_business_lines ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';`;
  await sql`ALTER TABLE strategy_business_lines ADD COLUMN IF NOT EXISTS revenue_streams JSONB NOT NULL DEFAULT '[]'::jsonb;`;
  await sql`ALTER TABLE strategy_business_lines ADD COLUMN IF NOT EXISTS supporting_departments JSONB NOT NULL DEFAULT '[]'::jsonb;`;
  await sql`ALTER TABLE strategy_business_lines ADD COLUMN IF NOT EXISTS product_categories JSONB NOT NULL DEFAULT '[]'::jsonb;`;
  await sql`ALTER TABLE strategy_business_lines ADD COLUMN IF NOT EXISTS revenue_measurement_source VARCHAR(128) NOT NULL DEFAULT 'accounting_verified_collections';`;

  await sql`ALTER TABLE strategy_objectives ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';`;
  await sql`ALTER TABLE strategy_objectives ADD COLUMN IF NOT EXISTS start_date DATE DEFAULT NULL;`;
  await sql`ALTER TABLE strategy_objectives ADD COLUMN IF NOT EXISTS end_date DATE DEFAULT NULL;`;
  await sql`ALTER TABLE strategy_objectives ADD COLUMN IF NOT EXISTS measurement_source VARCHAR(128) DEFAULT '';`;
  await sql`ALTER TABLE strategy_objectives ADD COLUMN IF NOT EXISTS priority VARCHAR(16) NOT NULL DEFAULT 'medium';`;
  await sql`ALTER TABLE strategy_objectives ADD COLUMN IF NOT EXISTS supporting_evidence JSONB NOT NULL DEFAULT '[]'::jsonb;`;
  await sql`ALTER TABLE strategy_objectives ADD COLUMN IF NOT EXISTS department_code VARCHAR(64) DEFAULT '';`;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_obj_tenant_dept ON strategy_objectives(LOWER(tenant_slug), department_code);`;

  await sql`ALTER TABLE strategy_milestones ADD COLUMN IF NOT EXISTS objective_id VARCHAR(191) DEFAULT '';`;
  await sql`ALTER TABLE strategy_milestones ADD COLUMN IF NOT EXISTS expected_outcome TEXT DEFAULT '';`;
  await sql`ALTER TABLE strategy_milestones ADD COLUMN IF NOT EXISTS target_value NUMERIC(18, 2) NOT NULL DEFAULT 0;`;
  await sql`ALTER TABLE strategy_milestones ADD COLUMN IF NOT EXISTS supporting_departments JSONB NOT NULL DEFAULT '[]'::jsonb;`;
  await sql`ALTER TABLE strategy_milestones ADD COLUMN IF NOT EXISTS acceptance_criteria TEXT DEFAULT '';`;
  await sql`ALTER TABLE strategy_milestones ADD COLUMN IF NOT EXISTS is_confirmed_deadline BOOLEAN NOT NULL DEFAULT FALSE;`;
  await sql`ALTER TABLE strategy_milestones ADD COLUMN IF NOT EXISTS subtasks JSONB NOT NULL DEFAULT '[]'::jsonb;`;

  await sql`ALTER TABLE strategy_deliverables ADD COLUMN IF NOT EXISTS monthly_deliverable_id VARCHAR(191) DEFAULT '';`;
  await sql`ALTER TABLE strategy_deliverables ADD COLUMN IF NOT EXISTS campaign_id VARCHAR(191) DEFAULT '';`;
  await sql`ALTER TABLE strategy_deliverables ADD COLUMN IF NOT EXISTS evidence_requirements TEXT DEFAULT '';`;
  await sql`ALTER TABLE strategy_deliverables ADD COLUMN IF NOT EXISTS rejection_reason TEXT DEFAULT '';`;
  await sql`ALTER TABLE strategy_deliverables ADD COLUMN IF NOT EXISTS employee_acknowledged_at TIMESTAMPTZ DEFAULT NULL;`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_wizard_drafts (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      mission_id VARCHAR(191) DEFAULT '',
      fiscal_year INT NOT NULL,
      plan_mode VARCHAR(32) NOT NULL DEFAULT 'initial_setup',
      current_stage INT NOT NULL DEFAULT 1,
      completed_stages JSONB NOT NULL DEFAULT '[]'::jsonb,
      delegated_departments JSONB NOT NULL DEFAULT '{}'::jsonb,
      draft_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      last_saved_by VARCHAR(191) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_wizard_tenant_status ON strategy_wizard_drafts(LOWER(tenant_slug), status);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_wizard_tenant_created ON strategy_wizard_drafts(LOWER(tenant_slug), created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_monthly_deliverables (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      department_mission_id VARCHAR(191) NOT NULL DEFAULT '',
      department_code VARCHAR(64) NOT NULL,
      campaign_id VARCHAR(191) DEFAULT '',
      period_year INT NOT NULL,
      period_month INT NOT NULL,
      title VARCHAR(255) NOT NULL,
      description TEXT DEFAULT '',
      deliverable_type VARCHAR(32) NOT NULL DEFAULT 'quantitative',
      recurrence_type VARCHAR(32) NOT NULL DEFAULT 'one_time',
      target_value NUMERIC(18, 2) NOT NULL DEFAULT 0,
      unit VARCHAR(64) DEFAULT '',
      weight NUMERIC(5, 2) NOT NULL DEFAULT 0,
      suggested_owner_id VARCHAR(191) DEFAULT '',
      reviewer_id VARCHAR(191) DEFAULT '',
      due_date DATE DEFAULT NULL,
      acceptance_criteria TEXT DEFAULT '',
      evidence_requirements TEXT DEFAULT '',
      dependencies JSONB NOT NULL DEFAULT '[]'::jsonb,
      priority VARCHAR(16) NOT NULL DEFAULT 'medium',
      delegated_to_dept_head BOOLEAN NOT NULL DEFAULT FALSE,
      proposal_status VARCHAR(32) NOT NULL DEFAULT 'draft',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_mdeliv_tenant_dept ON strategy_monthly_deliverables(LOWER(tenant_slug), department_code, period_year, period_month);`;
  await sql`ALTER TABLE strategy_monthly_deliverables ADD COLUMN IF NOT EXISTS milestone_id VARCHAR(191) DEFAULT '';`;
  await sql`ALTER TABLE strategy_monthly_deliverables ADD COLUMN IF NOT EXISTS milestone_subtask_id VARCHAR(191) DEFAULT '';`;
  await sql`ALTER TABLE strategy_deliverables ADD COLUMN IF NOT EXISTS milestone_subtask_id VARCHAR(191) DEFAULT '';`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_plan_approvals (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      mission_id VARCHAR(191) NOT NULL DEFAULT '',
      wizard_draft_id VARCHAR(191) DEFAULT '',
      submitted_by_id VARCHAR(191) NOT NULL,
      submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      reviewer_id VARCHAR(191) DEFAULT '',
      decision VARCHAR(32) NOT NULL DEFAULT 'pending',
      checklist_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
      decision_notes TEXT DEFAULT '',
      decided_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_approvals_tenant_mission ON strategy_plan_approvals(LOWER(tenant_slug), mission_id);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_plan_amendments (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      mission_id VARCHAR(191) NOT NULL,
      entity_type VARCHAR(64) NOT NULL,
      entity_id VARCHAR(191) NOT NULL,
      field_name VARCHAR(128) NOT NULL,
      previous_value JSONB DEFAULT NULL,
      new_value JSONB DEFAULT NULL,
      changed_by_id VARCHAR(191) NOT NULL,
      changed_by_name VARCHAR(255) DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      approval_status VARCHAR(32) NOT NULL DEFAULT 'pending',
      approved_by_id VARCHAR(191) DEFAULT '',
      approved_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_amendments_tenant_mission ON strategy_plan_amendments(LOWER(tenant_slug), mission_id, created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_campaign_categories (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      code VARCHAR(64) NOT NULL,
      name VARCHAR(191) NOT NULL,
      description TEXT DEFAULT '',
      color_token VARCHAR(32) NOT NULL DEFAULT 'indigo',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, code)
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_camp_cat_tenant ON strategy_campaign_categories(LOWER(tenant_slug), is_active);`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_campaigns (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      mission_id VARCHAR(191) DEFAULT '',
      business_line_id VARCHAR(191) DEFAULT '',
      objective_id VARCHAR(191) DEFAULT '',
      quarter INT DEFAULT NULL,
      reference_number VARCHAR(64) DEFAULT '',
      name VARCHAR(255) NOT NULL,
      category_id VARCHAR(191) DEFAULT '',
      description TEXT DEFAULT '',
      promoted_product_service VARCHAR(255) DEFAULT '',
      owner_id VARCHAR(191) DEFAULT '',
      owner_name VARCHAR(255) DEFAULT '',
      supporting_departments JSONB NOT NULL DEFAULT '[]'::jsonb,
      planning_year INT NOT NULL DEFAULT 0,
      expected_kpi_contribution TEXT DEFAULT '',
      target_audience TEXT DEFAULT '',
      target_segment VARCHAR(255) DEFAULT '',
      geographic_territory VARCHAR(255) DEFAULT '',
      priority VARCHAR(16) NOT NULL DEFAULT 'medium',
      customer_problem TEXT DEFAULT '',
      value_proposition TEXT DEFAULT '',
      offer TEXT DEFAULT '',
      desired_action TEXT DEFAULT '',
      landing_page_url TEXT DEFAULT '',
      cta VARCHAR(255) DEFAULT '',
      primary_objective TEXT DEFAULT '',
      expected_reach NUMERIC(18, 2) NOT NULL DEFAULT 0,
      lead_target NUMERIC(18, 2) NOT NULL DEFAULT 0,
      qualified_lead_target NUMERIC(18, 2) NOT NULL DEFAULT 0,
      conversion_target NUMERIC(18, 2) NOT NULL DEFAULT 0,
      acquisition_target NUMERIC(18, 2) NOT NULL DEFAULT 0,
      revenue_target NUMERIC(18, 2) NOT NULL DEFAULT 0,
      other_kpis JSONB NOT NULL DEFAULT '[]'::jsonb,
      channels JSONB NOT NULL DEFAULT '[]'::jsonb,
      pre_launch_start_date DATE DEFAULT NULL,
      start_date DATE DEFAULT NULL,
      launch_date DATE DEFAULT NULL,
      end_date DATE DEFAULT NULL,
      content_publication_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
      reporting_date DATE DEFAULT NULL,
      evaluation_date DATE DEFAULT NULL,
      proposed_budget NUMERIC(18, 2) NOT NULL DEFAULT 0,
      approved_budget NUMERIC(18, 2) NOT NULL DEFAULT 0,
      committed_expenditure NUMERIC(18, 2) NOT NULL DEFAULT 0,
      actual_expenditure NUMERIC(18, 2) NOT NULL DEFAULT 0,
      channel_budget_allocation JSONB NOT NULL DEFAULT '{}'::jsonb,
      budget_approval_status VARCHAR(32) NOT NULL DEFAULT 'pending',
      budget_approved_by VARCHAR(191) DEFAULT '',
      budget_approved_at TIMESTAMPTZ DEFAULT NULL,
      crm_campaign_id VARCHAR(191) DEFAULT '',
      attribution_method VARCHAR(64) NOT NULL DEFAULT 'unattributed',
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_campaigns_tenant_status ON strategy_campaigns(LOWER(tenant_slug), status);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_campaigns_tenant_bl ON strategy_campaigns(LOWER(tenant_slug), business_line_id);`;
  await sql`ALTER TABLE strategy_campaigns ADD COLUMN IF NOT EXISTS reported_qualified_leads NUMERIC(18, 2) NOT NULL DEFAULT 0;`;
  await sql`ALTER TABLE strategy_campaigns ADD COLUMN IF NOT EXISTS reported_conversions NUMERIC(18, 2) NOT NULL DEFAULT 0;`;
  await sql`ALTER TABLE strategy_campaigns ADD COLUMN IF NOT EXISTS reported_acquisitions NUMERIC(18, 2) NOT NULL DEFAULT 0;`;

  await sql`
    CREATE TABLE IF NOT EXISTS strategy_campaign_milestones (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      campaign_id VARCHAR(191) NOT NULL,
      milestone_id VARCHAR(191) DEFAULT '',
      milestone_type VARCHAR(64) NOT NULL DEFAULT 'milestone',
      title VARCHAR(255) NOT NULL,
      due_date DATE DEFAULT NULL,
      owner_id VARCHAR(191) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'planned',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_strategy_camp_ms_tenant_camp ON strategy_campaign_milestones(LOWER(tenant_slug), campaign_id);`;

  initializedStrategyTenants.add(key);
}

export async function recordStrategyAudit(
  sql: any,
  tenantSlug: string,
  entry: {
    actorId: string;
    actorRole: string;
    entityType: string;
    entityId: string;
    action: string;
    beforeState?: any;
    afterState?: any;
    reason?: string;
  }
) {
  const id = `saud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await sql`
    INSERT INTO strategy_audit_log (
      id, tenant_slug, actor_id, actor_role, entity_type, entity_id, action, before_state, after_state, reason
    ) VALUES (
      ${id}, ${tenantSlug}, ${entry.actorId}, ${entry.actorRole}, ${entry.entityType}, ${entry.entityId},
      ${entry.action}, ${entry.beforeState ? JSON.stringify(entry.beforeState) : null},
      ${entry.afterState ? JSON.stringify(entry.afterState) : null}, ${entry.reason || ""}
    );
  `;
}

export async function recalculateMissionProgress(sql: any, tenantSlug: string, missionId: string) {
  if (!missionId) return;
  try {
    const rows = await sql`
      SELECT d.status, d.weight
      FROM strategy_deliverables d
      JOIN strategy_department_missions dm ON dm.id = d.department_mission_id
      WHERE LOWER(d.tenant_slug) = ${tenantSlug}
        AND LOWER(dm.tenant_slug) = ${tenantSlug}
        AND dm.mission_id = ${missionId}
        AND d.status <> 'cancelled';
    `;
    const totalWeight = rows.reduce((s: number, r: any) => s + Number(r.weight || 0), 0);
    const approvedWeight = rows
      .filter((r: any) => r.status === "approved")
      .reduce((s: number, r: any) => s + Number(r.weight || 0), 0);
    const pct = totalWeight > 0 ? Math.min(100, Math.round((approvedWeight / totalWeight) * 10000) / 100) : 0;

    await sql`
      UPDATE strategy_annual_missions
      SET computed_progress_pct = ${pct}, updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${missionId};
    `;
  } catch {
    // Non-fatal rollup
  }
}

export interface AccountingRevenueSummary {
  collectedRevenue: number;
  receivablesBalance: number;
  paidCount: number;
  unpaidCount: number;
  byBusinessLine: Record<string, { collected: number; receivables: number }>;
  byMonth: Record<string, number>;
}

export async function fetchAccountingRevenueSummary(
  sql: any,
  tenantSlug: string,
  businessLines: any[] = []
): Promise<AccountingRevenueSummary> {
  try {
    const invoices = await sql`
      SELECT id, invoice_number, customer_name, amount, status, description, metadata, due_date, created_at
      FROM accounting_invoices
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;
    let collected = 0;
    let receivables = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    const byBusinessLine: Record<string, { collected: number; receivables: number }> = {};
    const byMonth: Record<string, number> = {};

    const matchBusinessLine = (inv: any): string | null => {
      if (!Array.isArray(businessLines) || businessLines.length === 0) return null;
      const meta = inv.metadata && typeof inv.metadata === "object" ? inv.metadata : {};
      const metaTag = String(
        meta.business_line || meta.businessLine || meta.dimension || meta.product_line || ""
      ).toLowerCase().trim();
      const desc = String(inv.description || "").toLowerCase();

      for (const bl of businessLines) {
        const tag = String(bl.accounting_dimension_tag || "").toLowerCase().trim();
        const code = String(bl.code || "").toLowerCase().trim();
        const name = String(bl.name || "").toLowerCase().trim();
        if (
          (metaTag && (metaTag === tag || metaTag === code || metaTag === name)) ||
          (tag && desc.includes(tag)) ||
          (code && desc.includes(code)) ||
          (name && desc.includes(name))
        ) {
          return String(bl.id);
        }
      }
      return null;
    };

    for (const inv of invoices) {
      const status = String(inv.status || "").toLowerCase().trim();
      const amt = Number(inv.amount || 0);
      const blId = matchBusinessLine(inv);
      const dateStr = String(inv.due_date || inv.created_at || "").slice(0, 7);

      if (status === "paid") {
        collected += amt;
        paidCount += 1;
        if (/^\d{4}-\d{2}$/.test(dateStr)) {
          byMonth[dateStr] = (byMonth[dateStr] || 0) + amt;
        }
        if (blId) {
          if (!byBusinessLine[blId]) byBusinessLine[blId] = { collected: 0, receivables: 0 };
          byBusinessLine[blId].collected += amt;
        }
      } else if (!["draft", "void", "cancelled"].includes(status)) {
        receivables += amt;
        unpaidCount += 1;
        if (blId) {
          if (!byBusinessLine[blId]) byBusinessLine[blId] = { collected: 0, receivables: 0 };
          byBusinessLine[blId].receivables += amt;
        }
      }
    }
    return {
      collectedRevenue: collected,
      receivablesBalance: receivables,
      paidCount,
      unpaidCount,
      byBusinessLine,
      byMonth,
    };
  } catch {
    return {
      collectedRevenue: 0,
      receivablesBalance: 0,
      paidCount: 0,
      unpaidCount: 0,
      byBusinessLine: {},
      byMonth: {},
    };
  }
}

export async function fetchApprovedLeaveDays(
  sql: any,
  tenantSlug: string,
  employeeId: string,
  year: number,
  month: number
): Promise<number> {
  try {
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    const end = `${year}-${String(month).padStart(2, "0")}-31`;
    const rows = await sql`
      SELECT COALESCE(SUM(days_requested), 0) AS total_days
      FROM hr_leave_requests
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND employee_id = ${employeeId}
        AND LOWER(status) = 'approved'
        AND start_date <= ${end}
        AND end_date >= ${start};
    `;
    return Number(rows[0]?.total_days || 0);
  } catch {
    return 0;
  }
}

const DEFAULT_CAMPAIGN_CATEGORIES = [
  { code: "product_launch", name: "Product and service launches", color: "indigo" },
  { code: "customer_acquisition", name: "Customer acquisition", color: "emerald" },
  { code: "lead_generation", name: "Lead generation", color: "blue" },
  { code: "sales_promotions", name: "Sales promotions", color: "amber" },
  { code: "brand_awareness", name: "Brand awareness", color: "purple" },
  { code: "content_marketing", name: "Content marketing", color: "cyan" },
  { code: "customer_retention", name: "Customer retention", color: "teal" },
  { code: "customer_reactivation", name: "Customer reactivation", color: "orange" },
  { code: "referral_campaigns", name: "Referral campaigns", color: "pink" },
  { code: "seasonal_promotions", name: "Seasonal campaigns", color: "rose" },
  { code: "events_partnerships", name: "Events and partnerships", color: "violet" },
  { code: "public_relations", name: "Public relations", color: "slate" },
  { code: "customer_education", name: "Customer education", color: "sky" },
];

export async function ensureDefaultCampaignCategories(sql: any, tenantSlug: string) {
  try {
    const existing = await sql`
      SELECT id FROM strategy_campaign_categories
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    if (existing.length === 0) {
      for (const cat of DEFAULT_CAMPAIGN_CATEGORIES) {
        const id = `ccat-${cat.code}`;
        await sql`
          INSERT INTO strategy_campaign_categories (id, tenant_slug, code, name, color_token, is_active)
          VALUES (${id}, ${tenantSlug}, ${cat.code}, ${cat.name}, ${cat.color}, TRUE)
          ON CONFLICT (tenant_slug, code) DO NOTHING;
        `;
      }
    }
    return await sql`
      SELECT * FROM strategy_campaign_categories
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY name ASC;
    `;
  } catch {
    return [];
  }
}

export async function fetchHrSchedulingOverlay(sql: any, tenantSlug: string, year?: number) {
  const targetYear = year || new Date().getFullYear();
  let publicHolidays: Array<{ id: string; title: string; startDate: string; endDate: string; category: string }> = [];
  let approvedLeaves: Array<{ employeeId: string; startDate: string; endDate: string; days: number }> = [];

  try {
    const holidayRows = await sql`
      SELECT id, title, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date, COALESCE(category, 'public_holiday') AS category
      FROM hr_calendar_events
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND plan_year = ${targetYear}
        AND (LOWER(COALESCE(visibility, '')) = 'public_holiday' OR LOWER(COALESCE(category, '')) IN ('public_holiday', 'non_working_day', 'holiday'))
      ORDER BY start_date ASC;
    `;
    publicHolidays = holidayRows.map((h: any) => ({
      id: String(h.id),
      title: String(h.title || "Non-working Day"),
      startDate: String(h.start_date || ""),
      endDate: String(h.end_date || h.start_date || ""),
      category: String(h.category || "public_holiday"),
    }));
  } catch {
    // HR calendar table may not be initialized yet
  }

  try {
    // Intentionally omit leave reason/notes so confidential HR leave reasons are never exposed
    const leaveRows = await sql`
      SELECT employee_id, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date, COALESCE(days_requested, 1) AS days_requested
      FROM hr_leave_requests
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND LOWER(status) = 'approved'
        AND EXTRACT(YEAR FROM start_date) <= ${targetYear}
        AND EXTRACT(YEAR FROM end_date) >= ${targetYear}
      ORDER BY start_date ASC;
    `;
    approvedLeaves = leaveRows.map((l: any) => ({
      employeeId: String(l.employee_id || ""),
      startDate: String(l.start_date || ""),
      endDate: String(l.end_date || l.start_date || ""),
      days: Number(l.days_requested || 1),
    }));
  } catch {
    // HR leave table may not be initialized yet
  }

  return { publicHolidays, approvedLeaves };
}
