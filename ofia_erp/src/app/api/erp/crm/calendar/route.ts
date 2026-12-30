import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import {
  CRM_ACTIVITY_TYPES,
  CRM_EVENT_STATUSES,
  CRM_PRIORITIES,
  ensureCrmCalendarTables,
  getEffectiveWhatsAppConfig,
  isCrmManagerRole,
  rebuildPendingRemindersForEvent,
  requireStrictCrmTenantSlug,
  resolveCrmCalendarActor,
  sanitizeChannels,
  sanitizeOffsets,
  serializeCrmCalendarEvent,
} from "@/lib/crm-calendar-db";

export const dynamic = "force-dynamic";

function mapActivityTypeToLogType(activityType: string): string {
  switch (activityType) {
    case "call":
    case "follow_up":
      return "CALL";
    case "meeting":
    case "demo":
    case "site_visit":
      return "MEETING";
    case "email_campaign":
      return "EMAIL";
    case "proposal_deadline":
      return "PROPOSAL";
    default:
      return "NOTE";
  }
}

async function syncToCrmActivities(
  sql: any,
  tenantSlug: string,
  params: {
    id?: string;
    type: string;
    title: string;
    company: string;
    rep: string;
    dateTime: string;
    status: string;
    notes: string;
    dealId?: string | null;
    accountId?: string | null;
    leadId?: string | null;
  }
): Promise<string> {
  try {
    await sql`
      CREATE TABLE IF NOT EXISTS crm_activities (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        type VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        company VARCHAR(191) DEFAULT '',
        rep VARCHAR(191) DEFAULT '',
        date_time VARCHAR(100) DEFAULT '',
        status VARCHAR(50) DEFAULT 'UPCOMING',
        notes TEXT DEFAULT '',
        deal_id VARCHAR(191),
        account_id VARCHAR(191),
        lead_id VARCHAR(191),
        scheduled_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `;

    if (params.id) {
      await sql`
        UPDATE crm_activities
        SET title = ${params.title},
            status = ${params.status},
            notes = ${params.notes},
            date_time = ${params.dateTime},
            completed_at = ${params.status === "COMPLETED" ? new Date().toISOString() : null}::timestamptz
        WHERE id = ${params.id} AND LOWER(tenant_slug) = ${tenantSlug};
      `;
      return params.id;
    }

    const actId = `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    await sql`
      INSERT INTO crm_activities (
        id, tenant_slug, tenant_id, type, title, company, rep, date_time, status, notes, deal_id, account_id, lead_id, scheduled_at, created_at
      ) VALUES (
        ${actId}, ${tenantSlug}, '', ${params.type}, ${params.title}, ${params.company}, ${params.rep},
        ${params.dateTime}, ${params.status}, ${params.notes},
        ${params.dealId || null}, ${params.accountId || null}, ${params.leadId || null},
        ${params.dateTime}::timestamptz, NOW()
      );
    `;
    return actId;
  } catch {
    return params.id || "";
  }
}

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

    const { searchParams } = new URL(request.url);
    const fromParam = (searchParams.get("from") || "").trim();
    const toParam = (searchParams.get("to") || "").trim();
    const ownerIdFilter = (searchParams.get("ownerId") || "").trim().toLowerCase();
    const activityTypeFilter = (searchParams.get("activityType") || "").trim().toLowerCase();
    const statusFilter = (searchParams.get("status") || "").trim().toLowerCase();
    const leadIdFilter = (searchParams.get("leadId") || "").trim();
    const dealIdFilter = (searchParams.get("dealId") || "").trim();
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const includeOverlays = searchParams.get("includeOverlays") === "true";
    const includePickers = searchParams.get("includePickers") === "true";

    const rows =
      fromParam && toParam
        ? await sql`
            SELECT * FROM crm_calendar_events
            WHERE LOWER(tenant_slug) = ${tenantSlug}
              AND start_at <= ${toParam}::timestamptz
              AND end_at >= ${fromParam}::timestamptz
            ORDER BY start_at ASC;
          `
        : await sql`
            SELECT * FROM crm_calendar_events
            WHERE LOWER(tenant_slug) = ${tenantSlug}
            ORDER BY start_at ASC
            LIMIT 400;
          `;

    let events = rows.map(serializeCrmCalendarEvent);

    // Role-based visibility guard
    if (!isManager) {
      const actorIdLow = (actor.id || "").toLowerCase();
      const actorEmailLow = (actor.email || "").toLowerCase();
      events = events.filter((e: any) => {
        if (e.visibility !== "private") return true;
        if (actorIdLow && e.ownerId.toLowerCase() === actorIdLow) return true;
        if (actorEmailLow && e.ownerEmail.toLowerCase() === actorEmailLow) return true;
        if (actorIdLow && Array.isArray(e.attendeeIds) && e.attendeeIds.map((x: any) => String(x).toLowerCase()).includes(actorIdLow)) {
          return true;
        }
        return false;
      });
    }

    if (ownerIdFilter && ownerIdFilter !== "all") {
      events = events.filter(
        (e: any) =>
          e.ownerId.toLowerCase() === ownerIdFilter ||
          e.ownerEmail.toLowerCase() === ownerIdFilter
      );
    }
    if (activityTypeFilter && activityTypeFilter !== "all") {
      events = events.filter((e: any) => e.activityType.toLowerCase() === activityTypeFilter);
    }
    if (statusFilter && statusFilter !== "all") {
      events = events.filter((e: any) => e.status.toLowerCase() === statusFilter);
    }
    if (leadIdFilter) {
      events = events.filter((e: any) => e.leadId === leadIdFilter);
    }
    if (dealIdFilter) {
      events = events.filter((e: any) => e.dealId === dealIdFilter);
    }
    if (search) {
      events = events.filter((e: any) =>
        [e.title, e.description, e.companyName, e.contactName, e.ownerName, e.location]
          .join(" ")
          .toLowerCase()
          .includes(search)
      );
    }

    // Optional Overlays (Scheduled Email Blasts & Deal Expected Close Dates)
    const overlays: any[] = [];
    if (includeOverlays) {
      try {
        const blastRows = await sql`
          SELECT id, name, subject, status, scheduled_at
          FROM crm_email_blasts
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND scheduled_at IS NOT NULL
            AND status IN ('SCHEDULED', 'SENDING', 'SENT')
          ORDER BY scheduled_at ASC
          LIMIT 100;
        `;
        for (const b of blastRows || []) {
          overlays.push({
            id: `blast-${b.id}`,
            type: "email_blast",
            title: b.name || b.subject || "Email Blast",
            date: new Date(b.scheduled_at).toISOString(),
            subtitle: `Status: ${b.status}`,
            href: "/erp/admin/crm/marketing",
          });
        }
      } catch {}

      try {
        const dealRows = await sql`
          SELECT id, title, company, value, stage, expected_close
          FROM crm_deals
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND stage NOT IN ('WON', 'LOST')
            AND expected_close IS NOT NULL
            AND TRIM(expected_close) <> ''
          LIMIT 100;
        `;
        for (const d of dealRows || []) {
          const parsed = new Date(d.expected_close);
          if (!isNaN(parsed.getTime())) {
            overlays.push({
              id: `deal-${d.id}`,
              type: "deal_close",
              title: `Close: ${d.title}`,
              date: parsed.toISOString(),
              subtitle: `${d.company || "Account"} • ${d.value || ""}`,
              href: "/erp/admin/crm/pipeline",
            });
          }
        }
      } catch {}
    }

    // Optional Pickers for Schedule Modal
    let pickers: any = undefined;
    if (includePickers) {
      const [reps, leads, deals, accounts] = await Promise.all([
        sql`
          SELECT id, name, email, role FROM "User"
          WHERE LOWER("tenantSlug") = ${tenantSlug}
          ORDER BY name ASC
          LIMIT 100;
        `.catch(() => []),
        sql`
          SELECT id, COALESCE(company_name, '') AS company_name, COALESCE(contact_name, '') AS contact_name,
                 COALESCE(contact_phone, '') AS phone, COALESCE(contact_email, '') AS email
          FROM crm_leads
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY created_at DESC
          LIMIT 150;
        `.catch(() => []),
        sql`
          SELECT id, title, COALESCE(company, '') AS company, COALESCE(contact_name, '') AS contact_name, COALESCE(value, '') AS value
          FROM crm_deals
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY created_at DESC
          LIMIT 150;
        `.catch(() => []),
        sql`
          SELECT id, COALESCE(company_name, '') AS company_name, COALESCE(contact_name, '') AS contact_name
          FROM crm_accounts
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY created_at DESC
          LIMIT 150;
        `.catch(() => []),
      ]);

      pickers = {
        reps: (reps || []).map((u: any) => ({
          id: String(u.id),
          name: String(u.name || u.email || "Staff"),
          email: String(u.email || ""),
          role: String(u.role || "employee"),
        })),
        leads: (leads || []).map((l: any) => ({
          id: String(l.id),
          companyName: String(l.company_name || ""),
          contactName: String(l.contact_name || ""),
          phone: String(l.phone || ""),
          email: String(l.email || ""),
        })),
        deals: (deals || []).map((d: any) => ({
          id: String(d.id),
          title: String(d.title || ""),
          company: String(d.company || ""),
          contactName: String(d.contact_name || ""),
          value: String(d.value || ""),
        })),
        accounts: (accounts || []).map((a: any) => ({
          id: String(a.id),
          companyName: String(a.company_name || ""),
          contactName: String(a.contact_name || ""),
        })),
      };
    }

    const waConfig = await getEffectiveWhatsAppConfig(sql, tenantSlug);

    return NextResponse.json({
      success: true,
      events,
      overlays,
      pickers,
      whatsappConfigured: waConfig.configured,
      whatsappSource: waConfig.source,
    });
  } catch (err: any) {
    console.error("[CRM Calendar GET] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load CRM calendar: " + err.message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tenantSlug = requireStrictCrmTenantSlug(request, body);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const title = String(body.title || "").trim();
    const startAtRaw = String(body.startAt || "").trim();
    if (!title || !startAtRaw) {
      return NextResponse.json(
        { success: false, error: "title and startAt are required" },
        { status: 400 }
      );
    }

    const startDate = new Date(startAtRaw);
    if (isNaN(startDate.getTime())) {
      return NextResponse.json(
        { success: false, error: "startAt must be a valid ISO date/time" },
        { status: 400 }
      );
    }

    const endDate = body.endAt ? new Date(body.endAt) : new Date(startDate.getTime() + 30 * 60_000);
    const validEndDate = isNaN(endDate.getTime()) || endDate <= startDate
      ? new Date(startDate.getTime() + 30 * 60_000)
      : endDate;

    const sql = await getTenantSql(tenantSlug);
    await ensureCrmCalendarTables(sql, tenantSlug);
    const actor = await resolveCrmCalendarActor(request, sql, tenantSlug, body);

    const id = `CRME-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const rawType = String(body.activityType || "call").toLowerCase().trim();
    const activityType = (CRM_ACTIVITY_TYPES as readonly string[]).includes(rawType) ? rawType : "call";
    const rawPriority = String(body.priority || "medium").toLowerCase().trim();
    const priority = (CRM_PRIORITIES as readonly string[]).includes(rawPriority) ? rawPriority : "medium";

    const description = String(body.description || "").trim();
    const allDay = Boolean(body.allDay);
    const timezone = String(body.timezone || "Africa/Lagos").trim();
    const location = String(body.location || "").trim();
    const meetingLink = String(body.meetingLink || "").trim();
    const leadId = String(body.leadId || "").trim();
    const dealId = String(body.dealId || "").trim();
    const accountId = String(body.accountId || "").trim();
    const quotationId = String(body.quotationId || "").trim();
    const contactName = String(body.contactName || "").trim();
    const companyName = String(body.companyName || "").trim();
    const ownerId = String(body.ownerId || actor.id || "").trim();
    const ownerName = String(body.ownerName || actor.name || "Sales Rep").trim();
    const ownerEmail = String(body.ownerEmail || actor.email || "").trim();
    const ownerPhone = String(body.ownerPhone || actor.phone || "").trim();
    const attendeeIds = Array.isArray(body.attendeeIds) ? body.attendeeIds.map(String) : [];
    const visibility = body.visibility === "private" ? "private" : "team";
    const recurrence = ["none", "daily", "weekly", "monthly"].includes(String(body.recurrence || "none"))
      ? String(body.recurrence || "none")
      : "none";
    const recurrenceUntil = body.recurrenceUntil && /^\d{4}-\d{2}-\d{2}$/.test(String(body.recurrenceUntil))
      ? String(body.recurrenceUntil)
      : null;
    const reminderOffsets = sanitizeOffsets(body.reminderOffsets);
    const reminderChannels = sanitizeChannels(body.reminderChannels);

    // Optional sync to crm_activities timeline
    let activityId = "";
    if (body.syncToActivityLog !== false && (leadId || dealId || accountId || companyName)) {
      activityId = await syncToCrmActivities(sql, tenantSlug, {
        type: mapActivityTypeToLogType(activityType),
        title,
        company: companyName || contactName,
        rep: ownerName,
        dateTime: startDate.toISOString(),
        status: "UPCOMING",
        notes: description,
        dealId: dealId || null,
        accountId: accountId || null,
        leadId: leadId || null,
      });
    }

    const inserted = await sql`
      INSERT INTO crm_calendar_events (
        id, tenant_slug, tenant_id, title, description, activity_type, priority, status,
        start_at, end_at, all_day, timezone, location, meeting_link,
        lead_id, deal_id, account_id, quotation_id, activity_id,
        contact_name, company_name, owner_id, owner_name, owner_email, owner_phone,
        attendee_ids, visibility, recurrence, recurrence_until,
        reminder_offsets, reminder_channels, created_by, created_at, updated_at
      ) VALUES (
        ${id}, ${tenantSlug}, '', ${title}, ${description}, ${activityType}, ${priority}, 'scheduled',
        ${startDate.toISOString()}::timestamptz, ${validEndDate.toISOString()}::timestamptz, ${allDay}, ${timezone},
        ${location}, ${meetingLink},
        ${leadId}, ${dealId}, ${accountId}, ${quotationId}, ${activityId},
        ${contactName}, ${companyName}, ${ownerId}, ${ownerName}, ${ownerEmail}, ${ownerPhone},
        ${JSON.stringify(attendeeIds)}::jsonb, ${visibility}, ${recurrence}, ${recurrenceUntil}::date,
        ${JSON.stringify(reminderOffsets)}::jsonb, ${JSON.stringify(reminderChannels)}::jsonb,
        ${actor.id || actor.email || ""}, NOW(), NOW()
      )
      RETURNING *;
    `;

    const row = inserted[0];
    const remindersCreated = await rebuildPendingRemindersForEvent(sql, tenantSlug, {
      id: row.id,
      start_at: row.start_at,
      status: row.status,
      owner_id: row.owner_id,
      owner_email: row.owner_email,
      owner_phone: row.owner_phone,
      reminder_offsets: reminderOffsets,
      reminder_channels: reminderChannels,
    });

    return NextResponse.json({
      success: true,
      event: serializeCrmCalendarEvent(row),
      remindersCreated,
    });
  } catch (err: any) {
    console.error("[CRM Calendar POST] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to schedule activity: " + err.message },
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

    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "Event id is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureCrmCalendarTables(sql, tenantSlug);
    const actor = await resolveCrmCalendarActor(request, sql, tenantSlug, body);
    const isManager = isCrmManagerRole(actor.role);

    const existingRows = await sql`
      SELECT * FROM crm_calendar_events
      WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    if (!existingRows || existingRows.length === 0) {
      return NextResponse.json({ success: false, error: "Calendar event not found" }, { status: 404 });
    }
    const existing = existingRows[0];

    const isOwner =
      (actor.id && String(existing.owner_id || "").toLowerCase() === actor.id.toLowerCase()) ||
      (actor.email && String(existing.owner_email || "").toLowerCase() === actor.email.toLowerCase()) ||
      (actor.id && String(existing.created_by || "").toLowerCase() === actor.id.toLowerCase());

    if (!isManager && !isOwner) {
      return NextResponse.json(
        { success: false, error: "You do not have permission to modify this sales activity" },
        { status: 403 }
      );
    }

    const action = String(body.action || "").toLowerCase().trim();

    // 1. Mark Completed
    if (action === "complete") {
      const outcomeNotes = String(body.outcomeNotes || existing.outcome_notes || "").trim();
      const updated = await sql`
        UPDATE crm_calendar_events
        SET status = 'completed',
            completed_at = NOW(),
            outcome_notes = ${outcomeNotes},
            updated_at = NOW()
        WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug}
        RETURNING *;
      `;
      await sql`
        UPDATE crm_calendar_reminders
        SET status = 'dismissed'
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND event_id = ${id}
          AND status = 'pending';
      `;
      if (existing.activity_id) {
        await syncToCrmActivities(sql, tenantSlug, {
          id: existing.activity_id,
          type: mapActivityTypeToLogType(existing.activity_type),
          title: existing.title,
          company: existing.company_name || existing.contact_name,
          rep: existing.owner_name,
          dateTime: new Date(existing.start_at).toISOString(),
          status: "COMPLETED",
          notes: outcomeNotes || existing.description,
        });
      }
      return NextResponse.json({
        success: true,
        event: serializeCrmCalendarEvent(updated[0]),
      });
    }

    // 2. Snooze Reminder
    if (action === "snooze") {
      const snoozeMinutes = Math.max(5, Math.min(10080, Number(body.snoozeMinutes || 15)));
      const snoozeTarget = body.snoozeUntil
        ? new Date(body.snoozeUntil)
        : new Date(Date.now() + snoozeMinutes * 60_000);
      const validSnooze = isNaN(snoozeTarget.getTime())
        ? new Date(Date.now() + 15 * 60_000)
        : snoozeTarget;

      const updated = await sql`
        UPDATE crm_calendar_events
        SET snoozed_until = ${validSnooze.toISOString()}::timestamptz,
            updated_at = NOW()
        WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug}
        RETURNING *;
      `;

      const channels = sanitizeChannels(existing.reminder_channels);
      for (const ch of channels) {
        const remId = `CRMR-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
        const dedupKey = `snooze-${id}-${Math.floor(validSnooze.getTime() / 1000)}-${ch}`;
        await sql`
          INSERT INTO crm_calendar_reminders (
            id, tenant_slug, tenant_id, event_id, dedup_key, offset_minutes,
            channel, recipient_user_id, recipient_email, recipient_phone,
            scheduled_for, status
          ) VALUES (
            ${remId}, ${tenantSlug}, '', ${id}, ${dedupKey}, 0,
            ${ch}, ${existing.owner_id || ""}, ${existing.owner_email || ""}, ${existing.owner_phone || ""},
            ${validSnooze.toISOString()}::timestamptz, 'pending'
          )
          ON CONFLICT (tenant_slug, dedup_key) DO NOTHING;
        `;
      }

      return NextResponse.json({
        success: true,
        event: serializeCrmCalendarEvent(updated[0]),
        snoozedUntil: validSnooze.toISOString(),
      });
    }

    // 3. Full Update / Reschedule
    const nextTitle = body.title !== undefined ? String(body.title).trim() : existing.title;
    const nextDescription = body.description !== undefined ? String(body.description).trim() : existing.description;
    const rawType = body.activityType !== undefined ? String(body.activityType).toLowerCase().trim() : existing.activity_type;
    const nextType = (CRM_ACTIVITY_TYPES as readonly string[]).includes(rawType) ? rawType : existing.activity_type;
    const rawPriority = body.priority !== undefined ? String(body.priority).toLowerCase().trim() : existing.priority;
    const nextPriority = (CRM_PRIORITIES as readonly string[]).includes(rawPriority) ? rawPriority : existing.priority;
    const nextStart = body.startAt ? new Date(body.startAt) : new Date(existing.start_at);
    const nextEndRaw = body.endAt ? new Date(body.endAt) : new Date(existing.end_at);
    const nextEnd = nextEndRaw <= nextStart ? new Date(nextStart.getTime() + 30 * 60_000) : nextEndRaw;
    const startChanged = Math.abs(nextStart.getTime() - new Date(existing.start_at).getTime()) > 1000;

    let nextStatus = body.status !== undefined ? String(body.status).toLowerCase().trim() : existing.status;
    if (!(CRM_EVENT_STATUSES as readonly string[]).includes(nextStatus)) {
      nextStatus = existing.status;
    } else if (startChanged && body.status === undefined && existing.status === "overdue") {
      nextStatus = "rescheduled";
    }

    const nextAllDay = body.allDay !== undefined ? Boolean(body.allDay) : Boolean(existing.all_day);
    const nextLocation = body.location !== undefined ? String(body.location).trim() : existing.location;
    const nextMeetingLink = body.meetingLink !== undefined ? String(body.meetingLink).trim() : existing.meeting_link;
    const nextLeadId = body.leadId !== undefined ? String(body.leadId).trim() : existing.lead_id;
    const nextDealId = body.dealId !== undefined ? String(body.dealId).trim() : existing.deal_id;
    const nextAccountId = body.accountId !== undefined ? String(body.accountId).trim() : existing.account_id;
    const nextCompanyName = body.companyName !== undefined ? String(body.companyName).trim() : existing.company_name;
    const nextContactName = body.contactName !== undefined ? String(body.contactName).trim() : existing.contact_name;
    const nextOwnerId = body.ownerId !== undefined ? String(body.ownerId).trim() : existing.owner_id;
    const nextOwnerName = body.ownerName !== undefined ? String(body.ownerName).trim() : existing.owner_name;
    const nextOwnerEmail = body.ownerEmail !== undefined ? String(body.ownerEmail).trim() : existing.owner_email;
    const nextOwnerPhone = body.ownerPhone !== undefined ? String(body.ownerPhone).trim() : existing.owner_phone;
    const nextVisibility = body.visibility !== undefined ? (body.visibility === "private" ? "private" : "team") : existing.visibility;
    const nextRecurrence = body.recurrence !== undefined ? String(body.recurrence).trim() : existing.recurrence;
    const nextRecurrenceUntil = body.recurrenceUntil !== undefined
      ? (body.recurrenceUntil && /^\d{4}-\d{2}-\d{2}$/.test(String(body.recurrenceUntil)) ? String(body.recurrenceUntil) : null)
      : existing.recurrence_until;
    const nextOffsets = body.reminderOffsets !== undefined ? sanitizeOffsets(body.reminderOffsets) : sanitizeOffsets(existing.reminder_offsets);
    const nextChannels = body.reminderChannels !== undefined ? sanitizeChannels(body.reminderChannels) : sanitizeChannels(existing.reminder_channels);
    const nextOutcomeNotes = body.outcomeNotes !== undefined ? String(body.outcomeNotes).trim() : existing.outcome_notes;

    const updated = await sql`
      UPDATE crm_calendar_events
      SET title = ${nextTitle},
          description = ${nextDescription},
          activity_type = ${nextType},
          priority = ${nextPriority},
          status = ${nextStatus},
          start_at = ${nextStart.toISOString()}::timestamptz,
          end_at = ${nextEnd.toISOString()}::timestamptz,
          all_day = ${nextAllDay},
          location = ${nextLocation},
          meeting_link = ${nextMeetingLink},
          lead_id = ${nextLeadId},
          deal_id = ${nextDealId},
          account_id = ${nextAccountId},
          company_name = ${nextCompanyName},
          contact_name = ${nextContactName},
          owner_id = ${nextOwnerId},
          owner_name = ${nextOwnerName},
          owner_email = ${nextOwnerEmail},
          owner_phone = ${nextOwnerPhone},
          visibility = ${nextVisibility},
          recurrence = ${nextRecurrence},
          recurrence_until = ${nextRecurrenceUntil}::date,
          reminder_offsets = ${JSON.stringify(nextOffsets)}::jsonb,
          reminder_channels = ${JSON.stringify(nextChannels)}::jsonb,
          outcome_notes = ${nextOutcomeNotes},
          updated_at = NOW()
      WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug}
      RETURNING *;
    `;

    const row = updated[0];
    if (
      startChanged ||
      body.reminderOffsets !== undefined ||
      body.reminderChannels !== undefined ||
      body.ownerEmail !== undefined ||
      body.ownerPhone !== undefined ||
      body.status !== undefined
    ) {
      await rebuildPendingRemindersForEvent(sql, tenantSlug, {
        id: row.id,
        start_at: row.start_at,
        status: row.status,
        owner_id: row.owner_id,
        owner_email: row.owner_email,
        owner_phone: row.owner_phone,
        reminder_offsets: nextOffsets,
        reminder_channels: nextChannels,
      });
    }

    return NextResponse.json({
      success: true,
      event: serializeCrmCalendarEvent(row),
    });
  } catch (err: any) {
    console.error("[CRM Calendar PATCH] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to update calendar event: " + err.message },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const tenantSlug = requireStrictCrmTenantSlug(request);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "Event id is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureCrmCalendarTables(sql, tenantSlug);
    const actor = await resolveCrmCalendarActor(request, sql, tenantSlug);
    const isManager = isCrmManagerRole(actor.role);

    const existingRows = await sql`
      SELECT id, owner_id, owner_email, created_by
      FROM crm_calendar_events
      WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    if (!existingRows || existingRows.length === 0) {
      return NextResponse.json({ success: false, error: "Calendar event not found" }, { status: 404 });
    }
    const existing = existingRows[0];
    const isOwner =
      (actor.id && String(existing.owner_id || "").toLowerCase() === actor.id.toLowerCase()) ||
      (actor.email && String(existing.owner_email || "").toLowerCase() === actor.email.toLowerCase()) ||
      (actor.id && String(existing.created_by || "").toLowerCase() === actor.id.toLowerCase());

    if (!isManager && !isOwner) {
      return NextResponse.json(
        { success: false, error: "You do not have permission to delete this sales activity" },
        { status: 403 }
      );
    }

    await sql`DELETE FROM crm_calendar_reminders WHERE LOWER(tenant_slug) = ${tenantSlug} AND event_id = ${id};`;
    await sql`DELETE FROM crm_calendar_events WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: any) {
    console.error("[CRM Calendar DELETE] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to delete calendar event: " + err.message },
      { status: 500 }
    );
  }
}
