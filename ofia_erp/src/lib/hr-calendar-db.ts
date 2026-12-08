import { getTenantSql } from "@/lib/tenant-db-resolver";
import {
  getTenantSmtpSettings,
  createNodemailerTransporter,
  getPlatformAuthSmtp,
} from "@/lib/email-service";

export function toIsoDateString(val: any): string {
  if (!val) return "";
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? s.slice(0, 10) : parsed.toISOString().slice(0, 10);
}

export interface HrActor {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  assignedPages?: string[];
  managerId?: string | null;
  managerName?: string | null;
}

function parseAssignedPages(val: any): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.map((p) => String(p || "").toLowerCase().trim()).filter(Boolean);
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((p) => String(p || "").toLowerCase().trim()).filter(Boolean);
      }
    } catch {
      return trimmed.split(",").map((p) => p.toLowerCase().trim()).filter(Boolean);
    }
  }
  return [];
}

/**
 * Strict tenant slug resolver for HR Calendar APIs (fails closed with "" instead of "default").
 */
export function requireStrictTenantSlug(request: Request, body?: any): string {
  const headerSlug = request.headers.get("x-tenant-slug");
  if (headerSlug && headerSlug.trim()) return headerSlug.trim().toLowerCase();

  if (body?.tenantSlug && typeof body.tenantSlug === "string" && body.tenantSlug.trim()) {
    return body.tenantSlug.trim().toLowerCase();
  }
  if (body?.tenant_slug && typeof body.tenant_slug === "string" && body.tenant_slug.trim()) {
    return body.tenant_slug.trim().toLowerCase();
  }

  try {
    const url = new URL(request.url);
    const querySlug = url.searchParams.get("tenant") || url.searchParams.get("tenant_slug") || url.searchParams.get("slug");
    if (querySlug && querySlug.trim()) return querySlug.trim().toLowerCase();
  } catch {}

  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  if (host && host.includes(".")) {
    const sub = host.split(":")[0].split(".")[0].toLowerCase().trim();
    if (sub && !["www", "admin", "app", "api", "localhost", "ofia", "vercel", "127"].includes(sub)) {
      return sub;
    }
  }

  return "";
}

const ensuredHrCalendarTenants = new Set<string>();

/**
 * Ensures all HR Calendar, Leave, Shift, Birthday, and Notification tables exist
 * in the tenant's DEDICATED Neon PostgreSQL database, and safely extends "User"
 * with a date-only `date_of_birth` column.
 */
export async function ensureHrCalendarTables(sql: any, tenantSlug: string): Promise<void> {
  if (!sql) return;
  const cleanSlug = tenantSlug.toLowerCase().trim();
  if (ensuredHrCalendarTenants.has(cleanSlug)) return;

  const statements = [
    // Extend "User" safely with date-only DOB & verification fields
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS date_of_birth DATE DEFAULT NULL`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS birthday_status VARCHAR(32) DEFAULT 'missing'`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS birthday_verified_by VARCHAR(191) DEFAULT NULL`,
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS birthday_verified_at TIMESTAMPTZ DEFAULT NULL`,

    // 1. Annual HR Calendar Events
    `CREATE TABLE IF NOT EXISTS hr_calendar_events (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      title VARCHAR(255) NOT NULL,
      description TEXT DEFAULT '',
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      start_time VARCHAR(20) DEFAULT '',
      end_time VARCHAR(20) DEFAULT '',
      category VARCHAR(64) NOT NULL DEFAULT 'company_event',
      target_department VARCHAR(191) DEFAULT '',
      assigned_employee_ids JSONB DEFAULT '[]'::jsonb,
      visibility VARCHAR(32) NOT NULL DEFAULT 'company_wide',
      recurrence VARCHAR(32) NOT NULL DEFAULT 'none',
      reminder_days_before INT NOT NULL DEFAULT 1,
      status VARCHAR(32) NOT NULL DEFAULT 'published',
      plan_year INT NOT NULL,
      template_source_year INT DEFAULT NULL,
      tags JSONB DEFAULT '[]'::jsonb,
      created_by VARCHAR(191) DEFAULT '',
      created_by_name VARCHAR(255) DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `ALTER TABLE hr_calendar_events ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb`,
    `CREATE INDEX IF NOT EXISTS idx_hr_cal_events_tenant_date ON hr_calendar_events(LOWER(tenant_slug), start_date)`,
    `CREATE INDEX IF NOT EXISTS idx_hr_cal_events_tenant_year ON hr_calendar_events(LOWER(tenant_slug), plan_year, status)`,

    // 1b. Configurable Event Categories & Colour-Coded Tags
    `CREATE TABLE IF NOT EXISTS hr_calendar_categories (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      key VARCHAR(64) NOT NULL,
      label VARCHAR(120) NOT NULL,
      color VARCHAR(32) NOT NULL DEFAULT '#2563EB',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT uq_hr_cal_cat_tenant_key UNIQUE (tenant_slug, key)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_cal_cat_tenant ON hr_calendar_categories(LOWER(tenant_slug))`,

    `CREATE TABLE IF NOT EXISTS hr_calendar_tags (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      name VARCHAR(80) NOT NULL,
      color VARCHAR(32) NOT NULL DEFAULT '#7C3AED',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT uq_hr_cal_tag_tenant_name UNIQUE (tenant_slug, name)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_cal_tag_tenant ON hr_calendar_tags(LOWER(tenant_slug))`,

    // 2. Leave Policies (distinguishes monthly_dept_quota vs concurrent_absence_limit)
    `CREATE TABLE IF NOT EXISTS hr_leave_policies (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      leave_type VARCHAR(64) NOT NULL,
      display_name VARCHAR(120) NOT NULL,
      annual_entitlement_days INT NOT NULL DEFAULT 15,
      requires_document BOOLEAN NOT NULL DEFAULT FALSE,
      monthly_dept_quota INT NOT NULL DEFAULT 0,
      concurrent_absence_limit INT NOT NULL DEFAULT 1,
      min_staffing_percent INT NOT NULL DEFAULT 70,
      restricted_periods JSONB DEFAULT '[]'::jsonb,
      restricted_employee_ids JSONB DEFAULT '[]'::jsonb,
      allow_hr_override BOOLEAN NOT NULL DEFAULT TRUE,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      max_consecutive_days INT NOT NULL DEFAULT 5,
      exempt_from_max_duration BOOLEAN NOT NULL DEFAULT FALSE,
      is_paid_category BOOLEAN NOT NULL DEFAULT TRUE,
      blackout_months JSONB DEFAULT '[1, 12]'::jsonb,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `ALTER TABLE hr_leave_policies ADD COLUMN IF NOT EXISTS max_consecutive_days INT NOT NULL DEFAULT 5`,
    `ALTER TABLE hr_leave_policies ADD COLUMN IF NOT EXISTS exempt_from_max_duration BOOLEAN NOT NULL DEFAULT FALSE`,
    `ALTER TABLE hr_leave_policies ADD COLUMN IF NOT EXISTS is_paid_category BOOLEAN NOT NULL DEFAULT TRUE`,
    `ALTER TABLE hr_leave_policies ADD COLUMN IF NOT EXISTS blackout_months JSONB DEFAULT '[1, 12]'::jsonb`,
    `CREATE INDEX IF NOT EXISTS idx_hr_leave_policies_tenant ON hr_leave_policies(LOWER(tenant_slug), leave_type)`,

    // 2b. Global Leave Settings (e.g. tenant-wide Leave Blackout Months)
    `CREATE TABLE IF NOT EXISTS hr_leave_global_settings (
      tenant_slug VARCHAR(191) PRIMARY KEY,
      blackout_months JSONB DEFAULT '[1, 12]'::jsonb,
      updated_by VARCHAR(191) DEFAULT '',
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,

    // 2c. Annual Leave Entitlement Matrix (Groups + Individual Adjustments)
    `CREATE TABLE IF NOT EXISTS hr_entitlement_groups (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      name VARCHAR(120) NOT NULL,
      base_annual_days INT NOT NULL DEFAULT 20,
      description TEXT DEFAULT '',
      is_default BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_ent_groups_tenant ON hr_entitlement_groups(LOWER(tenant_slug))`,

    `CREATE TABLE IF NOT EXISTS hr_employee_entitlements (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      employee_id VARCHAR(191) NOT NULL,
      group_id VARCHAR(100) NOT NULL,
      percentage_adjustment INT NOT NULL DEFAULT 0,
      fixed_day_override INT DEFAULT NULL,
      notes TEXT DEFAULT '',
      updated_by VARCHAR(191) DEFAULT '',
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT uq_hr_emp_ent_tenant_emp UNIQUE (tenant_slug, employee_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_emp_ent_tenant ON hr_employee_entitlements(LOWER(tenant_slug), employee_id)`,

    // 3. Leave Balances
    `CREATE TABLE IF NOT EXISTS hr_leave_balances (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      employee_id VARCHAR(191) NOT NULL,
      leave_type VARCHAR(64) NOT NULL,
      leave_year INT NOT NULL,
      entitled_days INT NOT NULL DEFAULT 0,
      used_days INT NOT NULL DEFAULT 0,
      pending_days INT NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_leave_bal_tenant_emp ON hr_leave_balances(LOWER(tenant_slug), employee_id, leave_year)`,

    // 4. Leave Requests (Employee -> Line Manager -> HR -> MD)
    `CREATE TABLE IF NOT EXISTS hr_leave_requests (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      employee_id VARCHAR(191) NOT NULL,
      employee_name VARCHAR(255) NOT NULL,
      employee_email VARCHAR(255) DEFAULT '',
      department VARCHAR(191) NOT NULL DEFAULT '',
      manager_id VARCHAR(191) DEFAULT '',
      manager_name VARCHAR(255) DEFAULT '',
      leave_type VARCHAR(64) NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      days_count INT NOT NULL DEFAULT 1,
      reason TEXT NOT NULL,
      document_url TEXT DEFAULT '',
      status VARCHAR(40) NOT NULL DEFAULT 'pending_line_manager',
      current_stage VARCHAR(40) NOT NULL DEFAULT 'line_manager',
      policy_evaluation JSONB DEFAULT '{}'::jsonb,
      has_policy_conflict BOOLEAN NOT NULL DEFAULT FALSE,
      hr_override_justification TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_leave_req_tenant_status ON hr_leave_requests(LOWER(tenant_slug), status, start_date)`,
    `CREATE INDEX IF NOT EXISTS idx_hr_leave_req_tenant_emp ON hr_leave_requests(LOWER(tenant_slug), employee_id)`,
    `ALTER TABLE hr_leave_requests ADD COLUMN IF NOT EXISTS is_excess_request BOOLEAN NOT NULL DEFAULT FALSE`,
    `ALTER TABLE hr_leave_requests ADD COLUMN IF NOT EXISTS leave_classification VARCHAR(32) NOT NULL DEFAULT 'paid'`,
    `ALTER TABLE hr_leave_requests ADD COLUMN IF NOT EXISTS hr_classification_notes TEXT DEFAULT ''`,
    `ALTER TABLE hr_leave_requests ADD COLUMN IF NOT EXISTS hr_classified_by VARCHAR(191) DEFAULT ''`,
    `ALTER TABLE hr_leave_requests ADD COLUMN IF NOT EXISTS hr_classified_at TIMESTAMPTZ DEFAULT NULL`,

    // 5. Immutable Leave Approval History
    `CREATE TABLE IF NOT EXISTS hr_leave_approvals (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      leave_request_id VARCHAR(100) NOT NULL,
      stage VARCHAR(40) NOT NULL,
      decision VARCHAR(32) NOT NULL,
      approver_id VARCHAR(191) NOT NULL,
      approver_name VARCHAR(255) NOT NULL,
      approver_role VARCHAR(64) NOT NULL,
      comments TEXT DEFAULT '',
      decided_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_leave_app_req ON hr_leave_approvals(LOWER(tenant_slug), leave_request_id, decided_at)`,

    // 6. Shift Definitions & Assignments
    `CREATE TABLE IF NOT EXISTS hr_shift_definitions (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      name VARCHAR(120) NOT NULL,
      start_time VARCHAR(20) NOT NULL,
      end_time VARCHAR(20) NOT NULL,
      department VARCHAR(191) DEFAULT '',
      min_staff INT NOT NULL DEFAULT 1,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_shift_def_tenant ON hr_shift_definitions(LOWER(tenant_slug))`,

    `CREATE TABLE IF NOT EXISTS hr_shift_assignments (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      employee_id VARCHAR(191) NOT NULL,
      employee_name VARCHAR(255) NOT NULL,
      department VARCHAR(191) DEFAULT '',
      shift_id VARCHAR(100) NOT NULL,
      shift_name VARCHAR(120) NOT NULL,
      effective_date DATE NOT NULL,
      end_date DATE DEFAULT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_shift_assign_tenant_emp ON hr_shift_assignments(LOWER(tenant_slug), employee_id, effective_date)`,

    // 7. Shift Change / Swap Requests (never alters assignment until approved)
    `CREATE TABLE IF NOT EXISTS hr_shift_requests (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      employee_id VARCHAR(191) NOT NULL,
      employee_name VARCHAR(255) NOT NULL,
      department VARCHAR(191) DEFAULT '',
      request_type VARCHAR(32) NOT NULL DEFAULT 'change',
      proposed_date DATE NOT NULL,
      current_shift_id VARCHAR(100) DEFAULT '',
      current_shift_name VARCHAR(120) DEFAULT '',
      proposed_shift_id VARCHAR(100) NOT NULL,
      proposed_shift_name VARCHAR(120) NOT NULL,
      swap_with_employee_id VARCHAR(191) DEFAULT '',
      swap_with_employee_name VARCHAR(255) DEFAULT '',
      reason TEXT NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'pending',
      conflict_notes TEXT DEFAULT '',
      reviewed_by VARCHAR(191) DEFAULT '',
      reviewed_by_name VARCHAR(255) DEFAULT '',
      review_comments TEXT DEFAULT '',
      reviewed_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_shift_req_tenant_status ON hr_shift_requests(LOWER(tenant_slug), status, proposed_date)`,

    // 8. Birthday Change Audit Logs & Custom Email Templates
    `CREATE TABLE IF NOT EXISTS hr_birthday_change_logs (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      employee_id VARCHAR(191) NOT NULL,
      employee_name VARCHAR(255) DEFAULT '',
      previous_dob DATE DEFAULT NULL,
      new_dob DATE DEFAULT NULL,
      previous_status VARCHAR(32) DEFAULT '',
      new_status VARCHAR(32) NOT NULL,
      actor_id VARCHAR(191) NOT NULL,
      actor_name VARCHAR(255) DEFAULT '',
      actor_role VARCHAR(64) DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_bday_logs_tenant_emp ON hr_birthday_change_logs(LOWER(tenant_slug), employee_id, created_at DESC)`,

    `CREATE TABLE IF NOT EXISTS hr_birthday_templates (
      tenant_slug VARCHAR(191) PRIMARY KEY,
      company_name VARCHAR(255) DEFAULT '',
      subject_template VARCHAR(255) NOT NULL DEFAULT 'Happy Birthday, {{employee_name}}! 🎉',
      body_template TEXT NOT NULL,
      updated_by VARCHAR(191) DEFAULT '',
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,

    // 9. Notification Logs (Duplicate Prevention + Delivery History)
    `CREATE TABLE IF NOT EXISTS hr_notification_logs (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      dedup_key VARCHAR(255) NOT NULL,
      notification_type VARCHAR(64) NOT NULL,
      recipient_user_id VARCHAR(191) DEFAULT '',
      recipient_email VARCHAR(255) DEFAULT '',
      channel VARCHAR(32) NOT NULL DEFAULT 'both',
      subject VARCHAR(255) NOT NULL,
      message TEXT NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'sent',
      error_message TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT uq_hr_notif_tenant_dedup UNIQUE (tenant_slug, dedup_key)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_notif_tenant_created ON hr_notification_logs(LOWER(tenant_slug), created_at DESC)`,

    // Ensure audit log table exists for cross-module auditing
    `CREATE TABLE IF NOT EXISTS workforce_audit_logs (
      id VARCHAR(64) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      actor VARCHAR(255) NOT NULL,
      role VARCHAR(100) NOT NULL,
      action VARCHAR(120) NOT NULL,
      entity_type VARCHAR(100) NOT NULL,
      entity_id VARCHAR(100) NOT NULL,
      details TEXT DEFAULT '',
      timestamp TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
  ];

  for (const stmt of statements) {
    try {
      await sql.query(stmt);
    } catch (err) {
      console.warn(`[HR Calendar DB] DDL warning for ${cleanSlug}:`, err);
    }
  }

  // Seed default leave policies if empty for this tenant
  try {
    const existingPolicies = await sql`
      SELECT COUNT(*)::int AS cnt FROM hr_leave_policies WHERE LOWER(tenant_slug) = ${cleanSlug};
    `;
    if ((existingPolicies?.[0]?.cnt || 0) === 0) {
      const defaults = [
        { type: "annual", name: "Annual Leave", days: 20, doc: false, conc: 1, minPct: 70, maxConsec: 5, exempt: false, paid: true },
        { type: "sick", name: "Sick Leave", days: 10, doc: true, conc: 1, minPct: 60, maxConsec: 5, exempt: false, paid: true },
        { type: "casual", name: "Casual Leave", days: 5, doc: false, conc: 1, minPct: 75, maxConsec: 5, exempt: false, paid: true },
        { type: "maternity", name: "Maternity Leave", days: 84, doc: true, conc: 1, minPct: 60, maxConsec: 84, exempt: true, paid: true },
        { type: "paternity", name: "Paternity Leave", days: 10, doc: false, conc: 1, minPct: 70, maxConsec: 10, exempt: true, paid: true },
        { type: "study", name: "Study Leave", days: 10, doc: true, conc: 1, minPct: 70, maxConsec: 5, exempt: false, paid: true },
        { type: "compassionate", name: "Compassionate Leave", days: 5, doc: false, conc: 1, minPct: 65, maxConsec: 5, exempt: false, paid: true },
        { type: "unpaid", name: "Unpaid Leave", days: 30, doc: false, conc: 1, minPct: 75, maxConsec: 5, exempt: false, paid: false },
      ];
      for (const d of defaults) {
        await sql`
          INSERT INTO hr_leave_policies (
            id, tenant_slug, leave_type, display_name, annual_entitlement_days,
            requires_document, concurrent_absence_limit, min_staffing_percent,
            max_consecutive_days, exempt_from_max_duration, is_paid_category, blackout_months
          ) VALUES (
            ${`LPOL-${cleanSlug}-${d.type}`}, ${cleanSlug}, ${d.type}, ${d.name}, ${d.days},
            ${d.doc}, ${d.conc}, ${d.minPct},
            ${d.maxConsec}, ${d.exempt}, ${d.paid}, '[1, 12]'::jsonb
          ) ON CONFLICT (id) DO NOTHING;
        `;
      }
    } else {
      await sql`
        UPDATE hr_leave_policies SET concurrent_absence_limit = 1
        WHERE LOWER(tenant_slug) = ${cleanSlug} AND concurrent_absence_limit > 1 AND updated_at = created_at;
      `;
      // Ensure existing maternity/paternity defaults are marked exempt and unpaid marked non-paid
      await sql`
        UPDATE hr_leave_policies SET exempt_from_max_duration = TRUE
        WHERE LOWER(tenant_slug) = ${cleanSlug} AND leave_type IN ('maternity', 'paternity');
      `;
      await sql`
        UPDATE hr_leave_policies SET is_paid_category = FALSE
        WHERE LOWER(tenant_slug) = ${cleanSlug} AND leave_type = 'unpaid';
      `;
      // Ensure Study Leave exists for existing tenants
      await sql`
        INSERT INTO hr_leave_policies (
          id, tenant_slug, leave_type, display_name, annual_entitlement_days,
          requires_document, monthly_dept_quota, concurrent_absence_limit, min_staffing_percent,
          max_consecutive_days, exempt_from_max_duration, is_paid_category
        ) VALUES (
          ${`LPOL-${cleanSlug}-study`}, ${cleanSlug}, 'study', 'Study Leave', 10,
          TRUE, 2, 1, 70, 5, FALSE, TRUE
        ) ON CONFLICT (id) DO NOTHING;
      `;
    }

    // Ensure global leave settings row exists
    await sql`
      INSERT INTO hr_leave_global_settings (tenant_slug, blackout_months)
      VALUES (${cleanSlug}, '[1, 12]'::jsonb)
      ON CONFLICT (tenant_slug) DO NOTHING;
    `;

    // Seed default HR Calendar Categories & Colour-Coded Tags if empty
    const existingCats = await sql`
      SELECT COUNT(*)::int AS cnt FROM hr_calendar_categories WHERE LOWER(tenant_slug) = ${cleanSlug};
    `;
    if ((existingCats?.[0]?.cnt || 0) === 0) {
      const catDefaults = [
        { key: "company_event", label: "Company Event", color: "#2563EB" },
        { key: "staff_welfare", label: "Staff Welfare", color: "#059669" },
        { key: "employee_engagement", label: "Employee Engagement", color: "#7C3AED" },
        { key: "public_holiday", label: "Public Holiday", color: "#DC2626" },
        { key: "staff_recognition", label: "Staff Recognition", color: "#D97706" },
        { key: "hr_announcement", label: "HR Announcement", color: "#0891B2" },
        { key: "other", label: "Other HR Activity", color: "#4B5563" },
      ];
      for (const c of catDefaults) {
        await sql`
          INSERT INTO hr_calendar_categories (id, tenant_slug, key, label, color)
          VALUES (${`HCAT-${cleanSlug}-${c.key}`}, ${cleanSlug}, ${c.key}, ${c.label}, ${c.color})
          ON CONFLICT (tenant_slug, key) DO NOTHING;
        `;
      }
    }

    const existingTags = await sql`
      SELECT COUNT(*)::int AS cnt FROM hr_calendar_tags WHERE LOWER(tenant_slug) = ${cleanSlug};
    `;
    if ((existingTags?.[0]?.cnt || 0) === 0) {
      const tagDefaults = [
        { name: "Mandatory", color: "#DC2626" },
        { name: "Wellness", color: "#10B981" },
        { name: "Executive", color: "#7C3AED" },
        { name: "Remote-Friendly", color: "#2563EB" },
        { name: "Celebration", color: "#F59E0B" },
      ];
      for (const t of tagDefaults) {
        await sql`
          INSERT INTO hr_calendar_tags (id, tenant_slug, name, color)
          VALUES (${`HTAG-${cleanSlug}-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}, ${cleanSlug}, ${t.name}, ${t.color})
          ON CONFLICT (tenant_slug, name) DO NOTHING;
        `;
      }
    }

    // Seed default Annual Leave Entitlement Groups if empty
    const existingGroups = await sql`
      SELECT COUNT(*)::int AS cnt FROM hr_entitlement_groups WHERE LOWER(tenant_slug) = ${cleanSlug};
    `;
    if ((existingGroups?.[0]?.cnt || 0) === 0) {
      await sql`
        INSERT INTO hr_entitlement_groups (id, tenant_slug, name, base_annual_days, description, is_default)
        VALUES
          (${`ENTG-${cleanSlug}-standard`}, ${cleanSlug}, 'Standard Staff', 20, 'Default annual leave entitlement for full-time staff', TRUE),
          (${`ENTG-${cleanSlug}-senior`}, ${cleanSlug}, 'Senior & Management', 25, 'Enhanced annual leave entitlement for managers and executives', FALSE)
        ON CONFLICT (id) DO NOTHING;
      `;
    }

    // Seed default shift definitions if empty for this tenant
    const existingShifts = await sql`
      SELECT COUNT(*)::int AS cnt FROM hr_shift_definitions WHERE LOWER(tenant_slug) = ${cleanSlug};
    `;
    if ((existingShifts?.[0]?.cnt || 0) === 0) {
      const shiftDefaults = [
        { id: `SHF-${cleanSlug}-morning`, name: "Morning Operations Shift", start: "08:00", end: "16:00", min: 2 },
        { id: `SHF-${cleanSlug}-afternoon`, name: "Afternoon Shift", start: "12:00", end: "20:00", min: 2 },
        { id: `SHF-${cleanSlug}-night`, name: "Night Roster Shift", start: "20:00", end: "08:00", min: 1 },
      ];
      for (const s of shiftDefaults) {
        await sql`
          INSERT INTO hr_shift_definitions (id, tenant_slug, name, start_time, end_time, min_staff)
          VALUES (${s.id}, ${cleanSlug}, ${s.name}, ${s.start}, ${s.end}, ${s.min})
          ON CONFLICT (id) DO NOTHING;
        `;
      }
    }
  } catch (err) {
    console.warn(`[HR Calendar DB] Default policy/shift init warning:`, err);
  }

  ensuredHrCalendarTenants.add(cleanSlug);
}

/**
 * Resolves the acting user from headers / body and verifies against "User" in the tenant DB.
 */
export async function resolveHrActor(
  request: Request,
  sql: any,
  tenantSlug: string,
  body?: any
): Promise<HrActor> {
  const cleanSlug = tenantSlug.toLowerCase().trim();
  const url = new URL(request.url);

  const rawId =
    request.headers.get("x-user-id") ||
    body?.actorId ||
    url.searchParams.get("userId") ||
    "";
  const rawEmail = (
    request.headers.get("x-user-email") ||
    body?.actorEmail ||
    url.searchParams.get("userEmail") ||
    ""
  )
    .toLowerCase()
    .trim();
  const rawRole = (
    request.headers.get("x-user-role") ||
    body?.actorRole ||
    ""
  )
    .toLowerCase()
    .trim();
  const rawName = request.headers.get("x-user-name") || body?.actorName || "";
  const headerAssignedPages = parseAssignedPages(
    request.headers.get("x-user-assigned-pages") || body?.actorAssignedPages
  );

  if (sql && (rawId || rawEmail)) {
    try {
      const rows = rawId
        ? await sql`
            SELECT id, name, email, role, department, "managerId", "managerName",
                   COALESCE("assignedPages", '[]'::jsonb) AS "assignedPages"
            FROM "User"
            WHERE (LOWER("tenantSlug") = ${cleanSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
              AND (id = ${rawId} OR LOWER(email) = ${rawEmail || "__none__"})
            LIMIT 1;
          `
        : await sql`
            SELECT id, name, email, role, department, "managerId", "managerName",
                   COALESCE("assignedPages", '[]'::jsonb) AS "assignedPages"
            FROM "User"
            WHERE (LOWER("tenantSlug") = ${cleanSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
              AND LOWER(email) = ${rawEmail}
            LIMIT 1;
          `;
      if (rows && rows.length > 0) {
        const u = rows[0];
        const dbAssignedPages = parseAssignedPages(u.assignedPages);
        return {
          id: u.id,
          name: u.name || rawName || "Staff Member",
          email: u.email || rawEmail,
          role: (u.role || rawRole || "employee").toLowerCase().trim(),
          department: u.department || "",
          assignedPages: dbAssignedPages.length > 0 ? dbAssignedPages : headerAssignedPages,
          managerId: u.managerId || null,
          managerName: u.managerName || null,
        };
      }
    } catch (err) {
      console.warn("[resolveHrActor] DB lookup warning:", err);
    }
  }

  return {
    id: rawId || rawEmail || "anonymous",
    name: rawName || rawEmail || "User",
    email: rawEmail,
    role: rawRole || "employee",
    department: body?.department || "",
    assignedPages: headerAssignedPages,
    managerId: null,
    managerName: null,
  };
}

export function isHrOrAdmin(actorOrRole: string | Partial<HrActor> | null | undefined): boolean {
  if (!actorOrRole) return false;
  if (typeof actorOrRole === "string") {
    const r = actorOrRole.toLowerCase().trim();
    return r === "hr" || r === "admin" || r === "super_admin";
  }
  const r = (actorOrRole.role || "").toLowerCase().trim();
  if (r === "hr" || r === "admin" || r === "super_admin") {
    return true;
  }
  const pages = parseAssignedPages(actorOrRole.assignedPages);
  return pages.includes("hr");
}

export function isExecutive(role: string): boolean {
  const r = (role || "").toLowerCase().trim();
  return r === "md" || isHrOrAdmin(r);
}

export async function recordHrAuditLog(
  sql: any,
  tenantSlug: string,
  actor: HrActor,
  action: string,
  entityType: string,
  entityId: string,
  details: string
): Promise<void> {
  if (!sql) return;
  try {
    const id = `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    await sql`
      INSERT INTO workforce_audit_logs (
        id, tenant_slug, actor, role, action, entity_type, entity_id, details
      ) VALUES (
        ${id}, ${tenantSlug.toLowerCase().trim()}, ${actor.name}, ${actor.role}, ${action}, ${entityType}, ${entityId}, ${details}
      );
    `;
  } catch (err) {
    console.warn("[HR Audit Log] Insert warning:", err);
  }
}

export async function dispatchHrNotification(
  sql: any,
  tenantSlug: string,
  params: {
    dedupKey: string;
    notificationType: string;
    recipientUserId?: string;
    recipientEmail?: string;
    subject: string;
    message: string;
    html?: string;
  }
): Promise<{ sent: boolean; duplicate?: boolean; error?: string }> {
  const cleanSlug = tenantSlug.toLowerCase().trim();

  // 1. Duplicate check
  try {
    const existing = await sql`
      SELECT id FROM hr_notification_logs
      WHERE LOWER(tenant_slug) = ${cleanSlug} AND dedup_key = ${params.dedupKey}
      LIMIT 1;
    `;
    if (existing && existing.length > 0) {
      return { sent: false, duplicate: true };
    }
  } catch {}

  let status = "logged";
  let errorMsg = "";

  // 2. Attempt tenant-aware SMTP delivery if recipientEmail is provided
  if (params.recipientEmail) {
    try {
      const tenantSmtp = await getTenantSmtpSettings(cleanSlug);
      const platformResult = !tenantSmtp ? await getPlatformAuthSmtp(cleanSlug) : null;
      const smtp = tenantSmtp || platformResult?.settings || null;
      if (smtp && smtp.host && smtp.fromEmail) {
        const transporter = createNodemailerTransporter(smtp);
        await transporter.sendMail({
          from: `"${(smtp.fromName || cleanSlug).replace(/"/g, "")}" <${smtp.fromEmail}>`,
          to: params.recipientEmail,
          subject: params.subject,
          text: params.message,
          html: params.html || `<div style="font-family:sans-serif;line-height:1.6;"><p>${params.message.replace(/\n/g, "<br/>")}</p></div>`,
        });
        status = "sent";
      } else {
        status = "in_app_only";
      }
    } catch (err: any) {
      status = "failed";
      errorMsg = err?.message || "SMTP delivery failed";
    }
  }

  // 3. Persist delivery log
  try {
    const id = `HRN-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    await sql`
      INSERT INTO hr_notification_logs (
        id, tenant_slug, dedup_key, notification_type, recipient_user_id,
        recipient_email, channel, subject, message, status, error_message
      ) VALUES (
        ${id}, ${cleanSlug}, ${params.dedupKey}, ${params.notificationType},
        ${params.recipientUserId || ""}, ${params.recipientEmail || ""},
        ${params.recipientEmail ? "both" : "in_app"}, ${params.subject}, ${params.message},
        ${status}, ${errorMsg}
      ) ON CONFLICT (tenant_slug, dedup_key) DO NOTHING;
    `;
  } catch (err: any) {
    return { sent: false, error: err?.message };
  }

  return { sent: status === "sent" || status === "in_app_only" || status === "logged", error: errorMsg || undefined };
}

/**
 * Counts working days between startDate and endDate (inclusive),
 * excluding weekends (Sat/Sun) and published tenant public holidays.
 */
export async function countWorkingDays(
  sql: any,
  tenantSlug: string,
  startDate: string,
  endDate: string
): Promise<{
  workingDays: number;
  calendarDays: number;
  excludedWeekends: number;
  excludedHolidays: number;
}> {
  const s = new Date(`${startDate}T00:00:00Z`);
  const e = new Date(`${endDate}T00:00:00Z`);
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) {
    return { workingDays: 0, calendarDays: 0, excludedWeekends: 0, excludedHolidays: 0 };
  }

  const cleanSlug = tenantSlug.toLowerCase().trim();
  const holidays = await sql`
    SELECT start_date, end_date
    FROM hr_calendar_events
    WHERE LOWER(tenant_slug) = ${cleanSlug}
      AND category = 'public_holiday'
      AND status IN ('published', 'completed')
      AND start_date <= ${endDate}::date
      AND end_date >= ${startDate}::date;
  `;

  const holidayDates = new Set<string>();
  for (const h of holidays || []) {
    const hs = new Date(`${toIsoDateString(h.start_date)}T00:00:00Z`);
    const he = new Date(`${toIsoDateString(h.end_date)}T00:00:00Z`);
    for (let d = new Date(hs); d <= he; d.setUTCDate(d.getUTCDate() + 1)) {
      holidayDates.add(d.toISOString().slice(0, 10));
    }
  }

  let calendarDays = 0;
  let workingDays = 0;
  let excludedWeekends = 0;
  let excludedHolidays = 0;

  for (let d = new Date(s); d <= e; d.setUTCDate(d.getUTCDate() + 1)) {
    calendarDays++;
    const dow = d.getUTCDay();
    const iso = d.toISOString().slice(0, 10);
    if (dow === 0 || dow === 6) {
      excludedWeekends++;
    } else if (holidayDates.has(iso)) {
      excludedHolidays++;
    } else {
      workingDays++;
    }
  }

  return { workingDays, calendarDays, excludedWeekends, excludedHolidays };
}

/**
 * Authoritatively computes an employee's leave entitlement, approved used days,
 * pending reservations, available balance, remaining balance, and unpaid leave days
 * directly from entitlement groups/adjustments and hr_leave_requests.
 */
export async function computeEmployeeLeaveBalances(
  sql: any,
  tenantSlug: string,
  employeeId: string,
  leaveYear: number
) {
  const cleanSlug = tenantSlug.toLowerCase().trim();

  const policies = await sql`
    SELECT * FROM hr_leave_policies
    WHERE LOWER(tenant_slug) = ${cleanSlug} AND is_active = TRUE
    ORDER BY display_name ASC;
  `;

  const groups = await sql`
    SELECT * FROM hr_entitlement_groups
    WHERE LOWER(tenant_slug) = ${cleanSlug}
    ORDER BY is_default DESC, name ASC;
  `;

  const empEntRows = await sql`
    SELECT * FROM hr_employee_entitlements
    WHERE LOWER(tenant_slug) = ${cleanSlug} AND employee_id = ${employeeId}
    LIMIT 1;
  `;
  const empEnt = empEntRows?.[0] || null;
  const assignedGroup =
    (empEnt ? groups.find((g: any) => g.id === empEnt.group_id) : null) ||
    groups.find((g: any) => g.is_default) ||
    groups[0] ||
    null;

  const annualPolicy = policies.find((p: any) => p.leave_type === "annual");
  const baseAnnualDays = assignedGroup
    ? Number(assignedGroup.base_annual_days)
    : Number(annualPolicy?.annual_entitlement_days ?? 20);
  const pctAdj = empEnt ? Number(empEnt.percentage_adjustment || 0) : 0;
  const fixedOverride = empEnt && empEnt.fixed_day_override !== null && empEnt.fixed_day_override !== undefined
    ? Number(empEnt.fixed_day_override)
    : null;

  const finalAnnualEntitlement =
    fixedOverride !== null
      ? fixedOverride
      : Math.max(0, Math.round(baseAnnualDays * (1 + pctAdj / 100)));

  const yearStart = `${leaveYear}-01-01`;
  const yearEnd = `${leaveYear}-12-31`;

  const reqRows = await sql`
    SELECT leave_type, days_count, status, leave_classification
    FROM hr_leave_requests
    WHERE LOWER(tenant_slug) = ${cleanSlug}
      AND employee_id = ${employeeId}
      AND start_date >= ${yearStart}::date
      AND start_date <= ${yearEnd}::date
      AND status NOT IN ('rejected', 'cancelled');
  `;

  const balances = policies.map((p: any) => {
    const lType = p.leave_type;
    const isPaid = p.is_paid_category !== false;
    const entitledDays = lType === "annual" ? finalAnnualEntitlement : Number(p.annual_entitlement_days);

    let usedDays = 0;
    let pendingDays = 0;
    let unpaidUsedDays = 0;

    for (const r of reqRows || []) {
      if (r.leave_type !== lType) continue;
      const days = Number(r.days_count || 0);
      if (r.status === "approved") {
        if (r.leave_classification === "unpaid" || !isPaid) {
          unpaidUsedDays += days;
        } else {
          usedDays += days;
        }
      } else if (["pending_line_manager", "pending_hr", "pending_md"].includes(r.status)) {
        if (r.leave_classification !== "unpaid" && isPaid) {
          pendingDays += days;
        }
      }
    }

    const remainingBalance = Math.max(0, entitledDays - usedDays);
    const availableBalance = Math.max(0, entitledDays - usedDays - pendingDays);

    return {
      leaveType: lType,
      displayName: p.display_name,
      leaveYear,
      entitledDays,
      usedDays,
      pendingDays,
      remainingBalance,
      availableBalance,
      remainingDays: availableBalance, // backwards-compatible alias
      unpaidUsedDays,
      isPaidCategory: isPaid,
      maxConsecutiveDays: Number(p.max_consecutive_days ?? 5),
      exemptFromMaxDuration: Boolean(p.exempt_from_max_duration),
      requiresDocument: Boolean(p.requires_document),
      blackoutMonths: Array.isArray(p.blackout_months) ? p.blackout_months : [1, 12],
    };
  });

  // Total unpaid leave across all categories (including excess annual leave classified as unpaid)
  let totalUnpaidUsedDays = 0;
  for (const r of reqRows || []) {
    if (r.status === "approved" && r.leave_classification === "unpaid") {
      totalUnpaidUsedDays += Number(r.days_count || 0);
    }
  }

  return {
    entitlementSummary: {
      employeeId,
      leaveYear,
      groupId: assignedGroup?.id || null,
      groupName: assignedGroup?.name || "Default Policy",
      baseAnnualDays,
      percentageAdjustment: pctAdj,
      fixedDayOverride: fixedOverride,
      finalAnnualEntitlement,
      totalUnpaidUsedDays,
    },
    balances,
  };
}
