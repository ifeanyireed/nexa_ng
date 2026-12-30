import crypto from "crypto";
import {
  getTenantSmtpSettings,
  createNodemailerTransporter,
  getPlatformAuthSmtp,
} from "@/lib/email-service";

export const CRM_ACTIVITY_TYPES = [
  "call",
  "meeting",
  "demo",
  "follow_up",
  "proposal_deadline",
  "site_visit",
  "email_campaign",
  "task",
] as const;

export const CRM_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const CRM_EVENT_STATUSES = [
  "scheduled",
  "in_progress",
  "completed",
  "rescheduled",
  "cancelled",
  "overdue",
] as const;

export const CRM_REMINDER_CHANNELS = ["in_app", "email", "whatsapp"] as const;

export type CrmActivityType = (typeof CRM_ACTIVITY_TYPES)[number];
export type CrmPriority = (typeof CRM_PRIORITIES)[number];
export type CrmEventStatus = (typeof CRM_EVENT_STATUSES)[number];
export type CrmReminderChannel = (typeof CRM_REMINDER_CHANNELS)[number];

export interface CrmCalendarActor {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  department: string;
}

export interface CrmCalendarEventRecord {
  id: string;
  tenant_slug: string;
  title: string;
  description: string;
  activity_type: string;
  priority: string;
  status: string;
  start_at: string | Date;
  end_at: string | Date;
  all_day: boolean;
  timezone: string;
  location: string;
  meeting_link: string;
  lead_id: string;
  deal_id: string;
  account_id: string;
  quotation_id: string;
  activity_id: string;
  contact_name: string;
  company_name: string;
  owner_id: string;
  owner_name: string;
  owner_email: string;
  owner_phone: string;
  attendee_ids: string[];
  visibility: string;
  recurrence: string;
  recurrence_until: string | Date | null;
  reminder_offsets: number[];
  reminder_channels: string[];
  snoozed_until: string | Date | null;
  completed_at: string | Date | null;
  outcome_notes: string;
  created_by: string;
  created_at: string | Date;
  updated_at: string | Date;
}

/**
 * Strict tenant slug resolver for CRM Calendar APIs.
 * Fails closed with "" instead of falling back to "default".
 */
export function requireStrictCrmTenantSlug(request: Request, body?: any): string {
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
    const querySlug =
      url.searchParams.get("tenant") ||
      url.searchParams.get("tenant_slug") ||
      url.searchParams.get("slug");
    if (querySlug && querySlug.trim()) return querySlug.trim().toLowerCase();
  } catch {}

  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  if (host) {
    const cleanHost = host.split(":")[0].toLowerCase().trim();
    const isPlatformSubdomain =
      cleanHost.endsWith(".ofia.ng") ||
      cleanHost.endsWith(".ofia.shop") ||
      cleanHost.endsWith(".localhost") ||
      cleanHost.endsWith(".nip.io") ||
      cleanHost.endsWith(".sslip.io");

    if (isPlatformSubdomain) {
      const sub = cleanHost.split(".")[0];
      if (sub && !["www", "admin", "app", "api", "localhost", "ofia", "vercel", "erp"].includes(sub)) {
        return sub;
      }
    }
  }

  return "";
}

export function isCrmManagerRole(role: string): boolean {
  const r = (role || "").toLowerCase().trim();
  return ["admin", "super_admin", "md", "general_manager", "gm", "manager", "marketer"].includes(r);
}

export async function resolveCrmCalendarActor(
  request: Request,
  sql: any,
  tenantSlug: string,
  body?: any
): Promise<CrmCalendarActor> {
  const cleanSlug = tenantSlug.toLowerCase().trim();
  const url = new URL(request.url);

  const rawId = request.headers.get("x-user-id") || body?.actorId || url.searchParams.get("userId") || "";
  const rawEmail = (
    request.headers.get("x-user-email") ||
    body?.actorEmail ||
    url.searchParams.get("userEmail") ||
    ""
  )
    .toLowerCase()
    .trim();
  const rawRole = (request.headers.get("x-user-role") || body?.actorRole || "").toLowerCase().trim();
  const rawName = request.headers.get("x-user-name") || body?.actorName || "";

  if (sql && (rawId || rawEmail)) {
    try {
      const rows = rawId
        ? await sql`
            SELECT id, name, email, role, department
            FROM "User"
            WHERE LOWER("tenantSlug") = ${cleanSlug}
              AND (id = ${rawId} OR LOWER(email) = ${rawEmail || "__none__"})
            LIMIT 1;
          `
        : await sql`
            SELECT id, name, email, role, department
            FROM "User"
            WHERE LOWER("tenantSlug") = ${cleanSlug}
              AND LOWER(email) = ${rawEmail}
            LIMIT 1;
          `;
      if (rows && rows.length > 0) {
        const u = rows[0];
        let phone = "";
        try {
          const phoneRows = await sql`
            SELECT COALESCE(phone, '') AS phone FROM "User"
            WHERE LOWER("tenantSlug") = ${cleanSlug} AND id = ${u.id} LIMIT 1;
          `;
          phone = String(phoneRows?.[0]?.phone || "");
        } catch {}
        return {
          id: String(u.id),
          name: String(u.name || rawName || "Sales Rep"),
          email: String(u.email || rawEmail || ""),
          phone,
          role: String(u.role || rawRole || "employee").toLowerCase().trim(),
          department: String(u.department || ""),
        };
      }
    } catch {}
  }

  return {
    id: rawId,
    name: rawName || "Sales Rep",
    email: rawEmail,
    phone: "",
    role: rawRole || "sales_closer",
    department: "",
  };
}

const ensuredCrmCalendarTenants = new Set<string>();

export async function ensureCrmCalendarTables(sql: any, tenantSlug: string): Promise<void> {
  if (!sql) return;
  const cleanSlug = tenantSlug.toLowerCase().trim();
  if (ensuredCrmCalendarTenants.has(cleanSlug)) return;

  const statements = [
    `CREATE TABLE IF NOT EXISTS crm_calendar_events (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      title VARCHAR(255) NOT NULL,
      description TEXT DEFAULT '',
      activity_type VARCHAR(48) NOT NULL DEFAULT 'call',
      priority VARCHAR(24) NOT NULL DEFAULT 'medium',
      status VARCHAR(32) NOT NULL DEFAULT 'scheduled',
      start_at TIMESTAMPTZ NOT NULL,
      end_at TIMESTAMPTZ NOT NULL,
      all_day BOOLEAN NOT NULL DEFAULT FALSE,
      timezone VARCHAR(64) NOT NULL DEFAULT 'Africa/Lagos',
      location VARCHAR(255) DEFAULT '',
      meeting_link VARCHAR(500) DEFAULT '',
      lead_id VARCHAR(191) DEFAULT '',
      deal_id VARCHAR(191) DEFAULT '',
      account_id VARCHAR(191) DEFAULT '',
      quotation_id VARCHAR(191) DEFAULT '',
      activity_id VARCHAR(191) DEFAULT '',
      contact_name VARCHAR(255) DEFAULT '',
      company_name VARCHAR(255) DEFAULT '',
      owner_id VARCHAR(191) NOT NULL DEFAULT '',
      owner_name VARCHAR(255) DEFAULT '',
      owner_email VARCHAR(255) DEFAULT '',
      owner_phone VARCHAR(64) DEFAULT '',
      attendee_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      visibility VARCHAR(32) NOT NULL DEFAULT 'team',
      recurrence VARCHAR(32) NOT NULL DEFAULT 'none',
      recurrence_until DATE DEFAULT NULL,
      reminder_offsets JSONB NOT NULL DEFAULT '[30]'::jsonb,
      reminder_channels JSONB NOT NULL DEFAULT '["in_app","email"]'::jsonb,
      snoozed_until TIMESTAMPTZ DEFAULT NULL,
      completed_at TIMESTAMPTZ DEFAULT NULL,
      outcome_notes TEXT DEFAULT '',
      created_by VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_crm_cal_evt_tenant_start ON crm_calendar_events (LOWER(tenant_slug), start_at ASC)`,
    `CREATE INDEX IF NOT EXISTS idx_crm_cal_evt_tenant_status ON crm_calendar_events (LOWER(tenant_slug), status)`,
    `CREATE INDEX IF NOT EXISTS idx_crm_cal_evt_tenant_owner_start ON crm_calendar_events (LOWER(tenant_slug), LOWER(owner_id), start_at ASC)`,

    `CREATE TABLE IF NOT EXISTS crm_calendar_reminders (
      id VARCHAR(100) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      event_id VARCHAR(100) NOT NULL,
      dedup_key VARCHAR(255) NOT NULL,
      offset_minutes INT NOT NULL DEFAULT 30,
      channel VARCHAR(32) NOT NULL DEFAULT 'in_app',
      recipient_user_id VARCHAR(191) NOT NULL DEFAULT '',
      recipient_email VARCHAR(255) DEFAULT '',
      recipient_phone VARCHAR(64) DEFAULT '',
      scheduled_for TIMESTAMPTZ NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'pending',
      sent_at TIMESTAMPTZ DEFAULT NULL,
      read_at TIMESTAMPTZ DEFAULT NULL,
      error_message TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (tenant_slug, dedup_key)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_crm_cal_rem_tenant_due ON crm_calendar_reminders (LOWER(tenant_slug), status, scheduled_for ASC)`,
    `CREATE INDEX IF NOT EXISTS idx_crm_cal_rem_tenant_user ON crm_calendar_reminders (LOWER(tenant_slug), LOWER(recipient_user_id), status)`,
    `CREATE INDEX IF NOT EXISTS idx_crm_cal_rem_tenant_event ON crm_calendar_reminders (LOWER(tenant_slug), event_id)`,

    `CREATE TABLE IF NOT EXISTS crm_whatsapp_settings (
      tenant_slug VARCHAR(191) PRIMARY KEY,
      tenant_id VARCHAR(191) DEFAULT '',
      enabled BOOLEAN NOT NULL DEFAULT FALSE,
      phone_number_id VARCHAR(191) DEFAULT '',
      waba_id VARCHAR(191) DEFAULT '',
      access_token_encrypted TEXT DEFAULT '',
      template_name VARCHAR(191) DEFAULT '',
      template_language VARCHAR(32) DEFAULT 'en_US',
      default_country_code VARCHAR(16) DEFAULT '234',
      updated_by VARCHAR(191) DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_crm_wa_settings_tenant ON crm_whatsapp_settings (LOWER(tenant_slug))`,
  ];

  for (const stmt of statements) {
    try {
      await sql.query(stmt);
    } catch {
      try {
        await sql(stmt);
      } catch {}
    }
  }

  ensuredCrmCalendarTenants.add(cleanSlug);
}

// ---------------------------------------------------------------------------
// Token Vault Encryption (AES-256-GCM)
// ---------------------------------------------------------------------------
function getVaultKey(): Buffer | null {
  const secret =
    process.env.WHATSAPP_VAULT_SECRET ||
    process.env.SOCIAL_VAULT_SECRET ||
    process.env.PAYMENT_VAULT_SECRET ||
    "";
  if (!secret) return null;
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptVaultToken(plaintext: string): string {
  const clean = (plaintext || "").trim();
  if (!clean) return "";
  const key = getVaultKey();
  if (!key) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Missing vault secret environment variable (WHATSAPP_VAULT_SECRET, SOCIAL_VAULT_SECRET, or PAYMENT_VAULT_SECRET)."
      );
    }
    return `dev_b64:${Buffer.from(clean, "utf8").toString("base64")}`;
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc_v1:${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
}

export function decryptVaultToken(stored: string): string {
  const clean = (stored || "").trim();
  if (!clean) return "";
  if (clean.startsWith("dev_b64:")) {
    return Buffer.from(clean.slice("dev_b64:".length), "base64").toString("utf8");
  }
  if (!clean.startsWith("enc_v1:")) return clean;

  const key = getVaultKey();
  if (!key) return "";
  const parts = clean.split(":");
  if (parts.length !== 4) return "";
  try {
    const iv = Buffer.from(parts[1], "base64");
    const tag = Buffer.from(parts[2], "base64");
    const data = Buffer.from(parts[3], "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

export function normalizeWhatsAppPhone(raw: string, defaultCountryCode = "234"): string {
  const cc = (defaultCountryCode || "234").replace(/\D/g, "") || "234";
  let digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0") && digits.length >= 10 && digits.length <= 12) {
    digits = cc + digits.slice(1);
  } else if (digits.length === 10 && !digits.startsWith(cc)) {
    digits = cc + digits;
  }
  if (digits.length < 10 || digits.length > 15) return "";
  return digits;
}

export interface EffectiveWhatsAppConfig {
  configured: boolean;
  source: "tenant_db" | "platform_env" | "none";
  enabled: boolean;
  phoneNumberId: string;
  wabaId: string;
  accessToken: string;
  templateName: string;
  templateLanguage: string;
  defaultCountryCode: string;
}

export async function getEffectiveWhatsAppConfig(
  sql: any,
  tenantSlug: string
): Promise<EffectiveWhatsAppConfig> {
  const cleanSlug = tenantSlug.toLowerCase().trim();
  let row: any = null;
  try {
    const rows = await sql`
      SELECT * FROM crm_whatsapp_settings
      WHERE LOWER(tenant_slug) = ${cleanSlug}
      LIMIT 1;
    `;
    row = rows?.[0] || null;
  } catch {}

  const tenantToken = row?.access_token_encrypted ? decryptVaultToken(String(row.access_token_encrypted)) : "";
  const tenantPhoneId = String(row?.phone_number_id || "").trim();
  const defaultCc = String(row?.default_country_code || "234").trim() || "234";
  const templateName = String(row?.template_name || "").trim();
  const templateLanguage = String(row?.template_language || "en_US").trim() || "en_US";

  if (row?.enabled && tenantPhoneId && tenantToken) {
    return {
      configured: true,
      source: "tenant_db",
      enabled: true,
      phoneNumberId: tenantPhoneId,
      wabaId: String(row?.waba_id || "").trim(),
      accessToken: tenantToken,
      templateName,
      templateLanguage,
      defaultCountryCode: defaultCc,
    };
  }

  const envToken = (
    process.env.WHATSAPP_CLOUD_TOKEN ||
    process.env.WHATSAPP_ACCESS_TOKEN ||
    ""
  ).trim();
  const envPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
  if (envToken && envPhoneId) {
    return {
      configured: true,
      source: "platform_env",
      enabled: true,
      phoneNumberId: envPhoneId,
      wabaId: (process.env.WHATSAPP_WABA_ID || "").trim(),
      accessToken: envToken,
      templateName:
        templateName ||
        (process.env.WHATSAPP_REMINDER_TEMPLATE || process.env.WHATSAPP_TEMPLATE_NAME || "").trim(),
      templateLanguage:
        templateLanguage || (process.env.WHATSAPP_TEMPLATE_LANG || "").trim() || "en_US",
      defaultCountryCode: defaultCc,
    };
  }

  return {
    configured: false,
    source: "none",
    enabled: Boolean(row?.enabled),
    phoneNumberId: tenantPhoneId,
    wabaId: String(row?.waba_id || "").trim(),
    accessToken: "",
    templateName,
    templateLanguage,
    defaultCountryCode: defaultCc,
  };
}

export async function sendCrmWhatsAppReminder(
  sql: any,
  tenantSlug: string,
  params: {
    toPhone: string;
    title: string;
    startAt: string | Date;
    companyOrContact?: string;
    notes?: string;
    meetingLink?: string;
    timezone?: string;
  }
): Promise<{ sent: boolean; messageId?: string; error?: string; notConfigured?: boolean }> {
  const cfg = await getEffectiveWhatsAppConfig(sql, tenantSlug);
  if (!cfg.configured) {
    return {
      sent: false,
      notConfigured: true,
      error: "WhatsApp Cloud API is not configured. Add credentials in WhatsApp Setup or set WHATSAPP_CLOUD_TOKEN & WHATSAPP_PHONE_NUMBER_ID.",
    };
  }

  const to = normalizeWhatsAppPhone(params.toPhone, cfg.defaultCountryCode);
  if (!to) {
    return { sent: false, error: `Invalid WhatsApp phone number: "${params.toPhone}"` };
  }

  const startDate = new Date(params.startAt);
  const formattedWhen = isNaN(startDate.getTime())
    ? String(params.startAt)
    : startDate.toLocaleString("en-NG", {
        timeZone: params.timezone || "Africa/Lagos",
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });

  const targetLabel = (params.companyOrContact || "General Sales Activity").trim();
  const noteSnippet = (params.notes || params.meetingLink || "Open CRM Sales Calendar for full details.").trim().slice(0, 180);

  const payload = cfg.templateName
    ? {
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: cfg.templateName,
          language: { code: cfg.templateLanguage || "en_US" },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: params.title.slice(0, 120) },
                { type: "text", text: formattedWhen },
                { type: "text", text: targetLabel.slice(0, 120) },
                { type: "text", text: noteSnippet },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: {
          preview_url: Boolean(params.meetingLink),
          body: [
            `📅 *CRM Sales Reminder*`,
            `*${params.title}*`,
            `🕒 ${formattedWhen}`,
            targetLabel ? `🏢 ${targetLabel}` : "",
            params.meetingLink ? `🔗 ${params.meetingLink}` : "",
            params.notes ? `📝 ${params.notes.slice(0, 280)}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        },
      };

  try {
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const apiErr = data?.error?.message || `Meta Graph API returned HTTP ${res.status}`;
      return { sent: false, error: apiErr };
    }
    return { sent: true, messageId: data?.messages?.[0]?.id || undefined };
  } catch (err: any) {
    return { sent: false, error: err?.message || "Failed to reach Meta WhatsApp Cloud API" };
  }
}

export async function sendCrmEmailReminder(
  tenantSlug: string,
  params: {
    toEmail: string;
    recipientName?: string;
    title: string;
    activityType: string;
    startAt: string | Date;
    companyOrContact?: string;
    location?: string;
    meetingLink?: string;
    notes?: string;
    timezone?: string;
  }
): Promise<{ sent: boolean; error?: string }> {
  const cleanSlug = tenantSlug.toLowerCase().trim();
  const to = (params.toEmail || "").trim();
  if (!to) return { sent: false, error: "Recipient email is empty" };

  try {
    const tenantSmtp = await getTenantSmtpSettings(cleanSlug);
    const platformResult = !tenantSmtp ? await getPlatformAuthSmtp(cleanSlug) : null;
    const smtp = tenantSmtp || platformResult?.settings || null;
    if (!smtp || !smtp.host || !smtp.fromEmail) {
      return { sent: false, error: "SMTP not configured for tenant or platform" };
    }

    const startDate = new Date(params.startAt);
    const formattedWhen = isNaN(startDate.getTime())
      ? String(params.startAt)
      : startDate.toLocaleString("en-NG", {
          timeZone: params.timezone || "Africa/Lagos",
          weekday: "long",
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });

    const subject = `Reminder: ${params.title} (${params.activityType.replace(/_/g, " ")})`;
    const textLines = [
      `Hello ${params.recipientName || "Team"},`,
      ``,
      `This is a reminder for your upcoming CRM sales activity:`,
      `Activity: ${params.title}`,
      `Type: ${params.activityType.replace(/_/g, " ")}`,
      `When: ${formattedWhen}`,
      params.companyOrContact ? `Account / Contact: ${params.companyOrContact}` : "",
      params.location ? `Location: ${params.location}` : "",
      params.meetingLink ? `Meeting Link: ${params.meetingLink}` : "",
      params.notes ? `Notes: ${params.notes}` : "",
      ``,
      `Open your Sales Calendar in Ofia ERP to mark this activity complete, snooze, or reschedule.`,
    ].filter(Boolean);

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
        <div style="padding: 20px 24px; border: 1px solid #e2e8f0; border-radius: 16px; background: #ffffff;">
          <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #1A56DB;">Ofia CRM Sales Reminder</p>
          <h2 style="margin: 0 0 12px; font-size: 20px; color: #0f172a;">${escapeHtml(params.title)}</h2>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 14px;">
            <tr><td style="padding: 4px 0; color: #64748b; width: 130px;">Type</td><td style="padding: 4px 0; font-weight: 600; text-transform: capitalize;">${escapeHtml(params.activityType.replace(/_/g, " "))}</td></tr>
            <tr><td style="padding: 4px 0; color: #64748b;">When</td><td style="padding: 4px 0; font-weight: 600;">${escapeHtml(formattedWhen)}</td></tr>
            ${params.companyOrContact ? `<tr><td style="padding: 4px 0; color: #64748b;">Account / Contact</td><td style="padding: 4px 0; font-weight: 600;">${escapeHtml(params.companyOrContact)}</td></tr>` : ""}
            ${params.location ? `<tr><td style="padding: 4px 0; color: #64748b;">Location</td><td style="padding: 4px 0;">${escapeHtml(params.location)}</td></tr>` : ""}
            ${params.meetingLink ? `<tr><td style="padding: 4px 0; color: #64748b;">Meeting Link</td><td style="padding: 4px 0;"><a href="${escapeHtml(params.meetingLink)}" style="color: #1A56DB;">${escapeHtml(params.meetingLink)}</a></td></tr>` : ""}
          </table>
          ${params.notes ? `<div style="padding: 12px 14px; background: #f8fafc; border-radius: 10px; font-size: 13px; color: #334155;">${escapeHtml(params.notes).replace(/\n/g, "<br/>")}</div>` : ""}
          <p style="margin: 16px 0 0; font-size: 12px; color: #64748b;">Open your Sales Calendar in Ofia ERP to complete, snooze, or reschedule this activity.</p>
        </div>
      </div>
    `;

    const transporter = createNodemailerTransporter(smtp);
    await transporter.sendMail({
      from: `"${(smtp.fromName || cleanSlug).replace(/"/g, "")}" <${smtp.fromEmail}>`,
      to,
      subject,
      text: textLines.join("\n"),
      html,
    });
    return { sent: true };
  } catch (err: any) {
    return { sent: false, error: err?.message || "SMTP delivery failed" };
  }
}

function escapeHtml(val: string): string {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------------------------------------------------------------------------
// Reminder Generation & Formatting Helpers
// ---------------------------------------------------------------------------
export function sanitizeOffsets(raw: any): number[] {
  if (!Array.isArray(raw)) return [30];
  const valid = Array.from(
    new Set(
      raw
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= 43200)
        .map((n) => Math.round(n))
    )
  ).sort((a, b) => a - b);
  return valid.length > 0 ? valid.slice(0, 6) : [30];
}

export function sanitizeChannels(raw: any): CrmReminderChannel[] {
  if (!Array.isArray(raw)) return ["in_app", "email"];
  const allowed = new Set<string>(CRM_REMINDER_CHANNELS);
  const clean = Array.from(
    new Set(raw.map((c) => String(c || "").toLowerCase().trim()).filter((c) => allowed.has(c)))
  ) as CrmReminderChannel[];
  return clean.length > 0 ? clean : ["in_app"];
}

export async function rebuildPendingRemindersForEvent(
  sql: any,
  tenantSlug: string,
  event: {
    id: string;
    start_at: string | Date;
    status: string;
    owner_id: string;
    owner_email: string;
    owner_phone: string;
    reminder_offsets: number[];
    reminder_channels: string[];
  }
): Promise<number> {
  const cleanSlug = tenantSlug.toLowerCase().trim();

  await sql`
    DELETE FROM crm_calendar_reminders
    WHERE LOWER(tenant_slug) = ${cleanSlug}
      AND event_id = ${event.id}
      AND status = 'pending';
  `;

  if (!["scheduled", "in_progress", "rescheduled"].includes(String(event.status || "").toLowerCase())) {
    return 0;
  }

  const startMs = new Date(event.start_at).getTime();
  if (!Number.isFinite(startMs)) return 0;

  const offsets = sanitizeOffsets(event.reminder_offsets);
  const channels = sanitizeChannels(event.reminder_channels);
  const recipientKey = (event.owner_id || event.owner_email || event.owner_phone || "owner")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 48);

  let created = 0;
  for (const offset of offsets) {
    const scheduledForMs = startMs - offset * 60_000;
    const scheduledForIso = new Date(scheduledForMs).toISOString();

    for (const channel of channels) {
      const dedupKey = `evt-${event.id}-${Math.floor(startMs / 1000)}-${offset}-${channel}-${recipientKey}`;
      const id = `CRMR-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      try {
        await sql`
          INSERT INTO crm_calendar_reminders (
            id, tenant_slug, tenant_id, event_id, dedup_key, offset_minutes,
            channel, recipient_user_id, recipient_email, recipient_phone,
            scheduled_for, status
          ) VALUES (
            ${id}, ${cleanSlug}, '', ${event.id}, ${dedupKey}, ${offset},
            ${channel}, ${event.owner_id || ""}, ${event.owner_email || ""}, ${event.owner_phone || ""},
            ${scheduledForIso}::timestamptz, 'pending'
          )
          ON CONFLICT (tenant_slug, dedup_key) DO NOTHING;
        `;
        created += 1;
      } catch {}
    }
  }

  return created;
}

export function serializeCrmCalendarEvent(r: any) {
  const parseArr = (val: any, fallback: any[]) => {
    if (Array.isArray(val)) return val;
    if (typeof val === "string") {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return fallback;
  };

  return {
    id: String(r.id),
    tenantSlug: String(r.tenant_slug || ""),
    title: String(r.title || ""),
    description: String(r.description || ""),
    activityType: String(r.activity_type || "call"),
    priority: String(r.priority || "medium"),
    status: String(r.status || "scheduled"),
    startAt: r.start_at ? new Date(r.start_at).toISOString() : new Date().toISOString(),
    endAt: r.end_at ? new Date(r.end_at).toISOString() : new Date().toISOString(),
    allDay: Boolean(r.all_day),
    timezone: String(r.timezone || "Africa/Lagos"),
    location: String(r.location || ""),
    meetingLink: String(r.meeting_link || ""),
    leadId: String(r.lead_id || ""),
    dealId: String(r.deal_id || ""),
    accountId: String(r.account_id || ""),
    quotationId: String(r.quotation_id || ""),
    activityId: String(r.activity_id || ""),
    contactName: String(r.contact_name || ""),
    companyName: String(r.company_name || ""),
    ownerId: String(r.owner_id || ""),
    ownerName: String(r.owner_name || ""),
    ownerEmail: String(r.owner_email || ""),
    ownerPhone: String(r.owner_phone || ""),
    attendeeIds: parseArr(r.attendee_ids, []),
    visibility: String(r.visibility || "team"),
    recurrence: String(r.recurrence || "none"),
    recurrenceUntil: r.recurrence_until ? String(r.recurrence_until).slice(0, 10) : null,
    reminderOffsets: sanitizeOffsets(parseArr(r.reminder_offsets, [30])),
    reminderChannels: sanitizeChannels(parseArr(r.reminder_channels, ["in_app", "email"])),
    snoozedUntil: r.snoozed_until ? new Date(r.snoozed_until).toISOString() : null,
    completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
    outcomeNotes: String(r.outcome_notes || ""),
    createdBy: String(r.created_by || ""),
    createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// RFC 5545 .ics Calendar Export
// ---------------------------------------------------------------------------
function formatIcsUtc(dateVal: string | Date): string {
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return "20260101T090000Z";
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeIcsText(val: string): string {
  return String(val || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

export function buildCrmEventIcs(event: ReturnType<typeof serializeCrmCalendarEvent>): string {
  const dtStamp = formatIcsUtc(new Date());
  const dtStart = formatIcsUtc(event.startAt);
  const dtEnd = formatIcsUtc(event.endAt);
  const descParts = [
    event.description,
    event.companyName ? `Company: ${event.companyName}` : "",
    event.contactName ? `Contact: ${event.contactName}` : "",
    event.meetingLink ? `Meeting Link: ${event.meetingLink}` : "",
  ].filter(Boolean);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ofia ERP//CRM Sales Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@ofia.ng`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
    event.location ? `LOCATION:${escapeIcsText(event.location)}` : "",
    event.meetingLink ? `URL:${event.meetingLink}` : "",
    `STATUS:${event.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
  ].filter(Boolean);

  for (const offset of event.reminderOffsets || [30]) {
    lines.push(
      "BEGIN:VALARM",
      `TRIGGER:-PT${Math.max(1, offset)}M`,
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(event.title)}`,
      "END:VALARM"
    );
  }

  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}
