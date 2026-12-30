import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { buildTenantKey, getRedisClient } from "@/lib/redis";
import {
  ensureCrmCalendarTables,
  requireStrictCrmTenantSlug,
  sendCrmEmailReminder,
  sendCrmWhatsAppReminder,
} from "@/lib/crm-calendar-db";

export const dynamic = "force-dynamic";

async function runCrmReminderCron(request: NextRequest) {
  let body: any = {};
  if (request.method === "POST") {
    body = await request.json().catch(() => ({}));
  }

  const tenantSlug = requireStrictCrmTenantSlug(request, body);
  if (!tenantSlug) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  // Acquire short Redis lock (fail-open if Redis is not configured)
  const lockKey = buildTenantKey("erp", tenantSlug, "crm_calendar_cron");
  const redis = getRedisClient();
  if (redis) {
    try {
      const acquired = await redis.set(lockKey, "1", { nx: true, ex: 45 });
      if (!acquired) {
        return NextResponse.json({
          success: true,
          skipped: true,
          reason: "Another reminder cron run is already in progress for this tenant",
        });
      }
    } catch {}
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureCrmCalendarTables(sql, tenantSlug);

    // 1. Flag overdue open activities
    const overdueRows = await sql`
      UPDATE crm_calendar_events
      SET status = 'overdue', updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug}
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
      WHERE LOWER(r.tenant_slug) = ${tenantSlug}
        AND r.status = 'pending'
        AND r.scheduled_for <= NOW()
      ORDER BY r.scheduled_for ASC
      LIMIT 100;
    `;

    let inAppActivated = 0;
    let emailsSent = 0;
    let whatsappsSent = 0;
    let failed = 0;
    let skipped = 0;
    const errors: { reminderId: string; channel: string; error: string }[] = [];

    for (const rem of dueReminders || []) {
      // Skip reminders for completed/cancelled events
      if (["completed", "cancelled"].includes(String(rem.event_status || "").toLowerCase())) {
        await sql`
          UPDATE crm_calendar_reminders SET status = 'dismissed'
          WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${tenantSlug};
        `;
        skipped += 1;
        continue;
      }

      const channel = String(rem.channel || "in_app").toLowerCase();
      const companyOrContact = [rem.company_name, rem.contact_name].filter(Boolean).join(" — ");

      if (channel === "in_app") {
        await sql`
          UPDATE crm_calendar_reminders
          SET status = 'sent', sent_at = NOW()
          WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${tenantSlug};
        `;
        inAppActivated += 1;
        continue;
      }

      if (channel === "email") {
        const toEmail = String(rem.recipient_email || rem.owner_email || "").trim();
        const res = await sendCrmEmailReminder(tenantSlug, {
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
            WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${tenantSlug};
          `;
          emailsSent += 1;
        } else {
          await sql`
            UPDATE crm_calendar_reminders
            SET status = 'failed', error_message = ${res.error || "Email delivery failed"}
            WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${tenantSlug};
          `;
          failed += 1;
          errors.push({ reminderId: rem.id, channel: "email", error: res.error || "Email delivery failed" });
        }
        continue;
      }

      if (channel === "whatsapp") {
        const toPhone = String(rem.recipient_phone || rem.owner_phone || "").trim();
        const res = await sendCrmWhatsAppReminder(sql, tenantSlug, {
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
            WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${tenantSlug};
          `;
          whatsappsSent += 1;
        } else {
          await sql`
            UPDATE crm_calendar_reminders
            SET status = 'failed', error_message = ${res.error || "WhatsApp delivery failed"}
            WHERE id = ${rem.id} AND LOWER(tenant_slug) = ${tenantSlug};
          `;
          failed += 1;
          errors.push({ reminderId: rem.id, channel: "whatsapp", error: res.error || "WhatsApp delivery failed" });
        }
        continue;
      }

      skipped += 1;
    }

    return NextResponse.json({
      success: true,
      overdueFlagged: overdueRows?.length || 0,
      processed: dueReminders?.length || 0,
      inAppActivated,
      emailsSent,
      whatsappsSent,
      failed,
      skipped,
      errors: errors.slice(0, 10),
    });
  } catch (err: any) {
    console.error("[CRM Calendar Cron] Error:", err);
    return NextResponse.json(
      { success: false, error: "Reminder cron failed: " + err.message },
      { status: 500 }
    );
  } finally {
    if (redis) {
      try {
        await redis.del(lockKey);
      } catch {}
    }
  }
}

export async function POST(request: NextRequest) {
  return runCrmReminderCron(request);
}

export async function GET(request: NextRequest) {
  return runCrmReminderCron(request);
}
