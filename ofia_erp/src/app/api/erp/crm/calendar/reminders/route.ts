import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import {
  ensureCrmCalendarTables,
  isCrmManagerRole,
  requireStrictCrmTenantSlug,
  resolveCrmCalendarActor,
} from "@/lib/crm-calendar-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tenantSlug = requireStrictCrmTenantSlug(request);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureCrmCalendarTables(sql, tenantSlug);
    const actor = await resolveCrmCalendarActor(request, sql, tenantSlug);
    const isManager = isCrmManagerRole(actor.role);

    // Promote due pending in_app reminders to 'sent' so they appear immediately in-app
    await sql`
      UPDATE crm_calendar_reminders
      SET status = 'sent', sent_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND channel = 'in_app'
        AND status = 'pending'
        AND scheduled_for <= NOW();
    `;

    // Flag overdue events lazily if past end_at
    await sql`
      UPDATE crm_calendar_events
      SET status = 'overdue', updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND status IN ('scheduled', 'rescheduled')
        AND end_at < NOW();
    `;

    const rows = await sql`
      SELECT
        r.id,
        r.event_id,
        r.offset_minutes,
        r.channel,
        r.recipient_user_id,
        r.recipient_email,
        r.recipient_phone,
        r.scheduled_for,
        r.status,
        r.sent_at,
        r.read_at,
        r.error_message,
        e.title AS event_title,
        e.activity_type,
        e.status AS event_status,
        e.start_at AS event_start_at,
        e.company_name,
        e.contact_name,
        e.meeting_link,
        e.owner_phone,
        e.priority,
        e.owner_id,
        e.owner_email
      FROM crm_calendar_reminders r
      INNER JOIN crm_calendar_events e ON e.id = r.event_id AND LOWER(e.tenant_slug) = LOWER(r.tenant_slug)
      WHERE LOWER(r.tenant_slug) = ${tenantSlug}
        AND r.status IN ('sent', 'pending', 'failed', 'read')
      ORDER BY r.scheduled_for DESC
      LIMIT 60;
    `;

    const actorIdLow = (actor.id || "").toLowerCase();
    const actorEmailLow = (actor.email || "").toLowerCase();

    const filtered = (rows || []).filter((r: any) => {
      if (isManager) return true;
      if (!actorIdLow && !actorEmailLow) return true;
      return (
        (actorIdLow && String(r.recipient_user_id || "").toLowerCase() === actorIdLow) ||
        (actorEmailLow && String(r.recipient_email || "").toLowerCase() === actorEmailLow) ||
        (actorIdLow && String(r.owner_id || "").toLowerCase() === actorIdLow) ||
        (actorEmailLow && String(r.owner_email || "").toLowerCase() === actorEmailLow)
      );
    });

    const reminders = filtered.map((r: any) => ({
      id: String(r.id),
      eventId: String(r.event_id),
      offsetMinutes: Number(r.offset_minutes || 0),
      channel: String(r.channel || "in_app"),
      recipientUserId: String(r.recipient_user_id || ""),
      recipientEmail: String(r.recipient_email || ""),
      recipientPhone: String(r.recipient_phone || ""),
      scheduledFor: r.scheduled_for ? new Date(r.scheduled_for).toISOString() : new Date().toISOString(),
      status: String(r.status || "pending"),
      sentAt: r.sent_at ? new Date(r.sent_at).toISOString() : null,
      readAt: r.read_at ? new Date(r.read_at).toISOString() : null,
      errorMessage: String(r.error_message || ""),
      eventTitle: String(r.event_title || ""),
      activityType: String(r.activity_type || "call"),
      eventStatus: String(r.event_status || "scheduled"),
      eventStartAt: r.event_start_at ? new Date(r.event_start_at).toISOString() : new Date().toISOString(),
      companyName: String(r.company_name || ""),
      contactName: String(r.contact_name || ""),
      meetingLink: String(r.meeting_link || ""),
      ownerPhone: String(r.owner_phone || ""),
      priority: String(r.priority || "medium"),
    }));

    const unreadCount = reminders.filter(
      (r: any) => r.channel === "in_app" && r.status === "sent"
    ).length;

    const countRows = await sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'overdue')::int AS overdue_count,
        COUNT(*) FILTER (
          WHERE status IN ('scheduled', 'rescheduled', 'in_progress')
            AND start_at >= DATE_TRUNC('day', NOW())
            AND start_at < DATE_TRUNC('day', NOW()) + INTERVAL '1 day'
        )::int AS today_count
      FROM crm_calendar_events
      WHERE LOWER(tenant_slug) = ${tenantSlug};
    `;

    return NextResponse.json({
      success: true,
      reminders,
      unreadCount,
      overdueCount: Number(countRows?.[0]?.overdue_count || 0),
      upcomingTodayCount: Number(countRows?.[0]?.today_count || 0),
    });
  } catch (err: any) {
    console.error("[CRM Calendar Reminders GET] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load reminders: " + err.message },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tenantSlug = requireStrictCrmTenantSlug(request, body);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureCrmCalendarTables(sql, tenantSlug);
    const action = String(body.action || "read").toLowerCase().trim();

    if (action === "read_all") {
      await sql`
        UPDATE crm_calendar_reminders
        SET status = 'read', read_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND channel = 'in_app'
          AND status = 'sent';
      `;
      return NextResponse.json({ success: true, action: "read_all" });
    }

    const reminderId = String(body.reminderId || "").trim();
    if (!reminderId) {
      return NextResponse.json({ success: false, error: "reminderId is required" }, { status: 400 });
    }

    if (action === "read") {
      await sql`
        UPDATE crm_calendar_reminders
        SET status = 'read', read_at = NOW()
        WHERE id = ${reminderId} AND LOWER(tenant_slug) = ${tenantSlug};
      `;
      return NextResponse.json({ success: true, reminderId, status: "read" });
    }

    if (action === "dismiss") {
      await sql`
        UPDATE crm_calendar_reminders
        SET status = 'dismissed'
        WHERE id = ${reminderId} AND LOWER(tenant_slug) = ${tenantSlug};
      `;
      return NextResponse.json({ success: true, reminderId, status: "dismissed" });
    }

    if (action === "snooze") {
      const snoozeMinutes = Math.max(5, Math.min(10080, Number(body.snoozeMinutes || 15)));
      const nextTime = new Date(Date.now() + snoozeMinutes * 60_000).toISOString();
      await sql`
        UPDATE crm_calendar_reminders
        SET status = 'pending', scheduled_for = ${nextTime}::timestamptz, read_at = NULL, sent_at = NULL
        WHERE id = ${reminderId} AND LOWER(tenant_slug) = ${tenantSlug};
      `;
      return NextResponse.json({ success: true, reminderId, status: "pending", scheduledFor: nextTime });
    }

    return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 });
  } catch (err: any) {
    console.error("[CRM Calendar Reminders PATCH] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to update reminder: " + err.message },
      { status: 500 }
    );
  }
}
