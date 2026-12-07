import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";
import {
  ensureHrCalendarTables,
  dispatchHrNotification,
  requireStrictTenantSlug,
} from "@/lib/hr-calendar-db";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tenantSlug = requireStrictTenantSlug(request, body);
    if (!tenantSlug) {
      return NextResponse.json({ success: false, error: "tenant parameter is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureHrCalendarTables(sql, tenantSlug);

    // Allow safe testDate override (YYYY-MM-DD) for testing without altering live employee records
    const targetDateStr =
      (body.testDate && /^\d{4}-\d{2}-\d{2}$/.test(body.testDate) ? body.testDate : null) ||
      new Date().toISOString().slice(0, 10);
    const targetYear = targetDateStr.slice(0, 4);
    const targetMonth = Number(targetDateStr.slice(5, 7));
    const targetDay = Number(targetDateStr.slice(8, 10));
    const dryRun = Boolean(body.dryRun);

    // 1. Detect approved birthdays matching month & day (date-only comparison)
    const celebrants = await sql`
      SELECT id, name, email, department, date_of_birth
      FROM "User"
      WHERE (LOWER("tenantSlug") = ${tenantSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
        AND birthday_status = 'approved'
        AND date_of_birth IS NOT NULL
        AND EXTRACT(MONTH FROM date_of_birth) = ${targetMonth}
        AND EXTRACT(DAY FROM date_of_birth) = ${targetDay};
    `;

    const tplRows = await sql`
      SELECT * FROM hr_birthday_templates WHERE LOWER(tenant_slug) = ${tenantSlug} LIMIT 1;
    `;
    const companyName = tplRows?.[0]?.company_name || tenantSlug.toUpperCase();
    const subjectTpl = tplRows?.[0]?.subject_template || "Happy Birthday, {{employee_name}}! 🎉";
    const bodyTpl =
      tplRows?.[0]?.body_template ||
      "Dear {{employee_name}},\n\nEveryone at {{company_name}} wishes you a wonderful birthday!\n\nWarm regards,\nPeople & Culture";

    const hrUsers = await sql`
      SELECT id, email, name FROM "User"
      WHERE (LOWER("tenantSlug") = ${tenantSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
        AND LOWER(role) IN ('hr', 'admin')
      LIMIT 5;
    `;

    let birthdayEmailsSent = 0;
    let duplicatesSkipped = 0;
    const processedCelebrants: any[] = [];

    for (const c of celebrants) {
      const subject = subjectTpl
        .replace(/\{\{employee_name\}\}/g, c.name)
        .replace(/\{\{company_name\}\}/g, companyName);
      const message = bodyTpl
        .replace(/\{\{employee_name\}\}/g, c.name)
        .replace(/\{\{company_name\}\}/g, companyName)
        .replace(/\{\{department\}\}/g, c.department || "");

      if (dryRun) {
        processedCelebrants.push({ id: c.id, name: c.name, email: c.email, subject, preview: message });
        continue;
      }

      const res = await dispatchHrNotification(sql, tenantSlug, {
        dedupKey: `birthday-emp-${c.id}-${targetYear}`,
        notificationType: "employee_birthday",
        recipientUserId: c.id,
        recipientEmail: c.email,
        subject,
        message,
      });

      if (res.duplicate) duplicatesSkipped++;
      else if (res.sent) birthdayEmailsSent++;

      for (const hr of hrUsers) {
        await dispatchHrNotification(sql, tenantSlug, {
          dedupKey: `birthday-hr-${c.id}-${hr.id}-${targetYear}`,
          notificationType: "hr_birthday_alert",
          recipientUserId: hr.id,
          recipientEmail: hr.email,
          subject: `🎂 Birthday Today: ${c.name} (${c.department || "Staff"})`,
          message: `Today (${targetDateStr}) is ${c.name}'s birthday.`,
        });
      }

      processedCelebrants.push({ id: c.id, name: c.name, email: c.email, duplicate: Boolean(res.duplicate), sent: res.sent });
    }

    // 2. Upcoming HR Calendar Event Reminders
    const upcomingEvents = await sql`
      SELECT * FROM hr_calendar_events
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND status = 'published'
        AND start_date >= ${targetDateStr}::date
        AND (start_date - ${targetDateStr}::date) = reminder_days_before;
    `;

    let eventRemindersSent = 0;
    if (!dryRun) {
      for (const ev of upcomingEvents) {
        const res = await dispatchHrNotification(sql, tenantSlug, {
          dedupKey: `event-rem-${ev.id}-${targetDateStr}`,
          notificationType: "upcoming_hr_event",
          subject: `Upcoming HR Event: ${ev.title} (${String(ev.start_date).slice(0, 10)})`,
          message: `${ev.title} is scheduled for ${String(ev.start_date).slice(0, 10)}. ${ev.description || ""}`,
        });
        if (res.sent) eventRemindersSent++;
      }
    }

    const logs = await sql`
      SELECT * FROM hr_notification_logs WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC LIMIT 30;
    `;

    return NextResponse.json({
      success: true,
      targetDate: targetDateStr,
      dryRun,
      celebrantsFound: celebrants.length,
      birthdayEmailsSent,
      duplicatesSkipped,
      eventRemindersSent,
      celebrants: processedCelebrants,
      recentLogs: logs,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
