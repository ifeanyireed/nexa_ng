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
  managerId?: string | null;
  managerName?: string | null;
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
      created_by VARCHAR(191) DEFAULT '',
      created_by_name VARCHAR(255) DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_cal_events_tenant_date ON hr_calendar_events(LOWER(tenant_slug), start_date)`,
    `CREATE INDEX IF NOT EXISTS idx_hr_cal_events_tenant_year ON hr_calendar_events(LOWER(tenant_slug), plan_year, status)`,

    // 2. Leave Policies (distinguishes monthly_dept_quota vs concurrent_absence_limit)
    `CREATE TABLE IF NOT EXISTS hr_leave_policies (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      leave_type VARCHAR(64) NOT NULL,
      display_name VARCHAR(120) NOT NULL,
      annual_entitlement_days INT NOT NULL DEFAULT 15,
      requires_document BOOLEAN NOT NULL DEFAULT FALSE,
      monthly_dept_quota INT NOT NULL DEFAULT 3,
      concurrent_absence_limit INT NOT NULL DEFAULT 2,
      min_staffing_percent INT NOT NULL DEFAULT 70,
      restricted_periods JSONB DEFAULT '[]'::jsonb,
      restricted_employee_ids JSONB DEFAULT '[]'::jsonb,
      allow_hr_override BOOLEAN NOT NULL DEFAULT TRUE,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_hr_leave_policies_tenant ON hr_leave_policies(LOWER(tenant_slug), leave_type)`,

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
        { type: "annual", name: "Annual Leave", days: 20, doc: false, mq: 3, conc: 2, minPct: 70 },
        { type: "sick", name: "Sick Leave", days: 10, doc: true, mq: 5, conc: 3, minPct: 60 },
        { type: "casual", name: "Casual Leave", days: 5, doc: false, mq: 3, conc: 2, minPct: 75 },
        { type: "maternity", name: "Maternity Leave", days: 84, doc: true, mq: 2, conc: 2, minPct: 60 },
        { type: "paternity", name: "Paternity Leave", days: 10, doc: false, mq: 2, conc: 2, minPct: 70 },
        { type: "compassionate", name: "Compassionate Leave", days: 5, doc: false, mq: 4, conc: 2, minPct: 65 },
        { type: "unpaid", name: "Unpaid Leave", days: 30, doc: false, mq: 2, conc: 2, minPct: 75 },
      ];
      for (const d of defaults) {
        await sql`
          INSERT INTO hr_leave_policies (
            id, tenant_slug, leave_type, display_name, annual_entitlement_days,
            requires_document, monthly_dept_quota, concurrent_absence_limit, min_staffing_percent
          ) VALUES (
            ${`LPOL-${cleanSlug}-${d.type}`}, ${cleanSlug}, ${d.type}, ${d.name}, ${d.days},
            ${d.doc}, ${d.mq}, ${d.conc}, ${d.minPct}
          ) ON CONFLICT (id) DO NOTHING;
        `;
      }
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

  if (sql && (rawId || rawEmail)) {
    try {
      const rows = rawId
        ? await sql`
            SELECT id, name, email, role, department, "managerId", "managerName"
            FROM "User"
            WHERE (LOWER("tenantSlug") = ${cleanSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
              AND (id = ${rawId} OR LOWER(email) = ${rawEmail || "__none__"})
            LIMIT 1;
          `
        : await sql`
            SELECT id, name, email, role, department, "managerId", "managerName"
            FROM "User"
            WHERE (LOWER("tenantSlug") = ${cleanSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
              AND LOWER(email) = ${rawEmail}
            LIMIT 1;
          `;
      if (rows && rows.length > 0) {
        const u = rows[0];
        return {
          id: u.id,
          name: u.name || rawName || "Staff Member",
          email: u.email || rawEmail,
          role: (u.role || rawRole || "employee").toLowerCase().trim(),
          department: u.department || "",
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
    managerId: null,
    managerName: null,
  };
}

export function isHrOrAdmin(role: string): boolean {
  const r = (role || "").toLowerCase().trim();
  return r === "hr" || r === "admin" || r === "super_admin";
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
