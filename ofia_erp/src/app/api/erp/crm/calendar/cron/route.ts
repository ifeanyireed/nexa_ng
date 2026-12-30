import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { MASTER_CONNECTION_STRING, getTenantSql } from "@/lib/tenant-db-resolver";
import { buildTenantKey, getRedisClient } from "@/lib/redis";
import {
  ensureCrmCalendarTables,
  requireStrictCrmTenantSlug,
  sendCrmEmailReminder,
  sendCrmWhatsAppReminder,
} from "@/lib/crm-calendar-db";

export const dynamic = "force-dynamic";

interface TenantReminderRunResult {
  skipped?: boolean;
  reason?: string;
  overdueFlagged: number;
  processed: number;
  inAppActivated: number;
  emailsSent: number;
  whatsappsSent: number;
  failed: number;
  skippedReminders: number;
  errors: { tenantSlug: string; reminderId: string; channel: string; error: string }[];
}

async function processTenantCrmReminders(tenantSlug: string): Promise<TenantReminderRunResult> {
  const cleanSlug = tenantSlug.toLowerCase().trim();
  const lockKey = buildTenantKey("erp", cleanSlug, "crm_calendar_cron");
  const redis = getRedisClient();

  if (redis) {
    try {
      const acquired = await redis.set(lockKey, "1", { nx: true, ex: 45 });
      if (!acquired) {
        return {
          skipped: true,
          reason: "Another reminder cron run is already in progress for this tenant",
          overdueFlagged: 0,
          processed: 0,
          inAppActivated: 0,
          emailsSent: 0,
          whatsappsSent: 0,
          failed: 0,
          skippedReminders: 0,
          errors: [],
        };
      }
    } catch {}
  }

  try {
    const sql = await getTenantSql(cleanSlug);
    await ensureCrmCalendarTables(sql, cleanSlug);

    // 1. Flag overdue open activities
    const overdueRows = await sql`
      UPDATE crm_calendar_events
      SET status = 'overdue', updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${cleanSlug}
        AND status IN ('scheduled', 'rescheduled')
        AND end_at < NOW()
      RETURNING id;
    `;

    // 2. Fetch due pending reminders
    const dueReminders = await sql`
      SELECT
        r.id,
        r.event_id,
        r.channel,
        r.recipient_email,
        r.recipient_phone,
        e.title,
        e.activity_type,
        e.start_at,
        e.timezone,
        e.location,
        e.meeting_link,
        e.description,
        e.company_name,
        e.contact_name,
        e.owner_name,
        e.owner_email,
        e.owner_phone,
        e.status AS event_status
      FROM crm_calendar_reminders r
      INNER JOIN crm_calendar_events e ON e.id = r.event_id AND LOWER(e.tenant_slug) = LOWER(r.tenant_slug)
      WHERE LOWER(r.tenant_slug) = ${cleanSlug}
        AND r.status = 'pending'
        AND r.scheduled_for <= NOW()
      ORDER BY r.scheduled_for ASC
      LIMIT 100;
    `;

    let inAppActivated = 0;
    let emailsSent = 0;
    let whatsappsSent = 0;
    let failed = 0;
    let skippedReminders = 0;
    const errors: { tenantSlug: string; reminderId: string; channel: string; error: string }[] = [];

    for (const rem of dueReminders || []) {
      if (["completed", "cancelled"].includes(String(rem.event_status || "").toLowerCase())) {
        await sql`
          UPDATE crm_calendar_reminders SET status = 'dismissed'
          WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${cleanSlug};
        `;
        skippedReminders += 1;
        continue;
      }

      const channel = String(rem.channel || "in_app").toLowerCase();
      const companyOrContact = [rem.company_name, rem.contact_name].filter(Boolean).join(" — ");

      if (channel === "in_app") {
        await sql`
          UPDATE crm_calendar_reminders
          SET status = 'sent', sent_at = NOW()
          WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${cleanSlug};
        `;
        inAppActivated += 1;
        continue;
      }

      if (channel === "email") {
        const toEmail = String(rem.recipient_email || rem.owner_email || "").trim();
        const res = await sendCrmEmailReminder(cleanSlug, {
          toEmail,
          recipientName: rem.owner_name,
          title: rem.title,
          activityType: rem.activity_type,
          startAt: rem.start_at,
          companyOrContact,
          location: rem.location,
          meetingLink: rem.meeting_link,
          notes: rem.description,
          timezone: rem.timezone,
        });
        if (res.sent) {
          await sql`
            UPDATE crm_calendar_reminders
            SET status = 'sent', sent_at = NOW(), error_message = ''
            WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${cleanSlug};
          `;
          emailsSent += 1;
        } else {
          await sql`
            UPDATE crm_calendar_reminders
            SET status = 'failed', error_message = ${res.error || "Email delivery failed"}
            WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${cleanSlug};
          `;
          failed += 1;
          errors.push({
            tenantSlug: cleanSlug,
            reminderId: rem.id,
            channel: "email",
            error: res.error || "Email delivery failed",
          });
        }
        continue;
      }

      if (channel === "whatsapp") {
        const toPhone = String(rem.recipient_phone || rem.owner_phone || "").trim();
        const res = await sendCrmWhatsAppReminder(sql, cleanSlug, {
          toPhone,
          title: rem.title,
          startAt: rem.start_at,
          companyOrContact,
          notes: rem.description,
          meetingLink: rem.meeting_link,
          timezone: rem.timezone,
        });
        if (res.sent) {
          await sql`
            UPDATE crm_calendar_reminders
            SET status = 'sent', sent_at = NOW(), error_message = ''
            WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${cleanSlug};
          `;
          whatsappsSent += 1;
        } else {
          await sql`
            UPDATE crm_calendar_reminders
            SET status = 'failed', error_message = ${res.error || "WhatsApp delivery failed"}
            WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${cleanSlug};
          `;
          failed += 1;
          errors.push({
            tenantSlug: cleanSlug,
            reminderId: rem.id,
            channel: "whatsapp",
            error: res.error || "WhatsApp delivery failed",
          });
        }
        continue;
      }

      skippedReminders += 1;
    }

    return {
      overdueFlagged: overdueRows?.length || 0,
      processed: dueReminders?.length || 0,
      inAppActivated,
      emailsSent,
      whatsappsSent,
      failed,
      skippedReminders,
      errors: errors.slice(0, 10),
    };
  } finally {
    if (redis) {
      try {
        await redis.del(lockKey);
      } catch {}
    }
  }
}

async function runCrmReminderCron(request: NextRequest) {
  let body: any = {};
  if (request.method === "POST") {
    body = await request.json().catch(() => ({}));
  }

  const url = new URL(request.url);
  const runAll = url.searchParams.get("all") === "true" || body?.all === true;

  // All-tenant scheduled sweep mode (protected by CRON_SECRET)
  if (runAll) {
    const cronSecret = (process.env.CRON_SECRET || "").trim();
    if (!cronSecret) {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { success: false, error: "CRON_SECRET is not configured on the server." },
          { status: 503 }
        );
      }
    } else {
      const authHeader = request.headers.get("authorization") || "";
      if (authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
      }
    }

    if (!MASTER_CONNECTION_STRING) {
      return NextResponse.json(
        { success: false, error: "Master tenant registry database is not configured." },
        { status: 500 }
      );
    }

    try {
      const masterSql = neon(MASTER_CONNECTION_STRING);
      const rows = await masterSql`
        SELECT slug
        FROM platform_tenants
        WHERE COALESCE(TRIM(database_url), '') <> ''
          AND (erp_modules IS NULL OR (erp_modules->>'crm') IS DISTINCT FROM 'false');
      `;
      const tenantSlugs = rows
        .map((r: any) => String(r.slug || "").toLowerCase().trim())
        .filter(Boolean);

      let overdueFlagged = 0;
      let processed = 0;
      let inAppActivated = 0;
      let emailsSent = 0;
      let whatsappsSent = 0;
      let failed = 0;
      let skipped = 0;
      const errors: { tenantSlug: string; reminderId: string; channel: string; error: string }[] = [];

      for (const slug of tenantSlugs) {
        try {
          const res = await processTenantCrmReminders(slug);
          overdueFlagged += res.overdueFlagged;
          processed += res.processed;
          inAppActivated += res.inAppActivated;
          emailsSent += res.emailsSent;
          whatsappsSent += res.whatsappsSent;
          failed += res.failed;
          skipped += res.skipped ? 1 : res.skippedReminders;
          if (res.errors.length > 0 && errors.length < 20) {
            errors.push(...res.errors.slice(0, 20 - errors.length));
          }
        } catch (err: any) {
          failed += 1;
          if (errors.length < 20) {
            errors.push({
              tenantSlug: slug,
              reminderId: "",
              channel: "system",
              error: err?.message || "Failed to process tenant reminders",
            });
          }
        }
      }

      return NextResponse.json({
        success: true,
        mode: "all_tenants",
        tenantsScanned: tenantSlugs.length,
        overdueFlagged,
        processed,
        inAppActivated,
        emailsSent,
        whatsappsSent,
        failed,
        skipped,
        errors,
      });
    } catch (err: any) {
      console.error("[CRM Calendar Cron All-Tenant] Error:", err);
      return NextResponse.json(
        { success: false, error: "All-tenant reminder sweep failed: " + err.message },
        { status: 500 }
      );
    }
  }

  // Single-tenant mode (requires explicit tenant context)
  const tenantSlug = requireStrictCrmTenantSlug(request, body);
  if (!tenantSlug) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  try {
    const res = await processTenantCrmReminders(tenantSlug);
    if (res.skipped) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: res.reason,
      });
    }

    return NextResponse.json({
      success: true,
      overdueFlagged: res.overdueFlagged,
      processed: res.processed,
      inAppActivated: res.inAppActivated,
      emailsSent: res.emailsSent,
      whatsappsSent: res.whatsappsSent,
      failed: res.failed,
      skipped: res.skippedReminders,
      errors: res.errors.map(({ reminderId, channel, error }) => ({ reminderId, channel, error })),
    });
  } catch (err: any) {
    console.error("[CRM Calendar Cron] Error:", err);
    return NextResponse.json(
      { success: false, error: "Reminder cron failed: " + err.message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  return runCrmReminderCron(request);
}

export async function GET(request: NextRequest) {
  return runCrmReminderCron(request);
}
