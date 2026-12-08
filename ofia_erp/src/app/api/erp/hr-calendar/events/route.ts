import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";
import {
  ensureHrCalendarTables,
  resolveHrActor,
  isHrOrAdmin,
  recordHrAuditLog,
  requireStrictTenantSlug,
  toIsoDateString,
} from "@/lib/hr-calendar-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tenantSlug = requireStrictTenantSlug(request);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureHrCalendarTables(sql, tenantSlug);

    const actor = await resolveHrActor(request, sql, tenantSlug);
    const { searchParams } = new URL(request.url);
    const yearParam = searchParams.get("year");
    const year = yearParam ? parseInt(yearParam, 10) : new Date().getFullYear();

    const rows = await sql`
      SELECT *,
             TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date_iso,
             TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date_iso
      FROM hr_calendar_events
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND plan_year = ${year}
      ORDER BY start_date ASC, start_time ASC;
    `;

    const catRows = await sql`
      SELECT id, key, label, color FROM hr_calendar_categories
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_active = TRUE
      ORDER BY label ASC;
    `;
    const tagRows = await sql`
      SELECT id, name, color FROM hr_calendar_tags
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_active = TRUE
      ORDER BY name ASC;
    `;
    const catMap = new Map<string, any>(catRows.map((c: any) => [c.key, c]));
    const tagMap = new Map<string, any>(tagRows.map((t: any) => [t.name.toLowerCase(), t]));

    const hrAdmin = isHrOrAdmin(actor) || actor.role === "md";
    const events = rows
      .filter((ev: any) => {
        if (hrAdmin) return true;
        if (ev.status !== "published" && ev.status !== "completed") return false;
        const vis = (ev.visibility || "company_wide").toLowerCase();
        if (vis === "company_wide" || vis === "public_holiday") return true;
        if (vis === "department" && ev.target_department && actor.department) {
          return ev.target_department.toLowerCase() === actor.department.toLowerCase();
        }
        if (vis === "assigned") {
          const ids: string[] = Array.isArray(ev.assigned_employee_ids) ? ev.assigned_employee_ids : [];
          return ids.includes(actor.id);
        }
        return false;
      })
      .map((ev: any) => {
        const rawTags: string[] = Array.isArray(ev.tags) ? ev.tags : [];
        const catInfo = catMap.get(ev.category);
        return {
          id: ev.id,
          title: ev.title,
          description: ev.description,
          startDate: ev.start_date_iso || toIsoDateString(ev.start_date),
          endDate: ev.end_date_iso || toIsoDateString(ev.end_date),
          startTime: ev.start_time || "",
          endTime: ev.end_time || "",
          category: ev.category,
          categoryLabel: catInfo?.label || ev.category,
          categoryColor: catInfo?.color || "#2563EB",
          tags: rawTags,
          resolvedTags: rawTags.map((tName) => {
            const found = tagMap.get(String(tName).toLowerCase());
            return { name: tName, color: found?.color || "#7C3AED" };
          }),
          targetDepartment: ev.target_department || "",
          assignedEmployeeIds: Array.isArray(ev.assigned_employee_ids) ? ev.assigned_employee_ids : [],
          visibility: ev.visibility,
          recurrence: ev.recurrence,
          reminderDaysBefore: Number(ev.reminder_days_before ?? 1),
          status: ev.status,
          planYear: Number(ev.plan_year),
          templateSourceYear: ev.template_source_year,
          createdBy: ev.created_by,
          createdByName: ev.created_by_name,
          createdAt: ev.created_at,
        };
      });

    return NextResponse.json({
      success: true,
      year,
      canManage: isHrOrAdmin(actor),
      categories: catRows,
      tags: tagRows,
      events,
    });
  } catch (err: any) {
    console.error("[HR Calendar Events GET]", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tenantSlug = requireStrictTenantSlug(request, body);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureHrCalendarTables(sql, tenantSlug);
    const actor = await resolveHrActor(request, sql, tenantSlug, body);

    if (!isHrOrAdmin(actor)) {
      return NextResponse.json(
        { success: false, error: "Forbidden: Only HR or Admin can manage HR calendar events" },
        { status: 403 }
      );
    }

    // Clone previous year's calendar into targetYear as draft
    if (body.action === "clone_year") {
      const sourceYear = Number(body.sourceYear);
      const targetYear = Number(body.targetYear);
      if (!sourceYear || !targetYear || sourceYear === targetYear) {
        return NextResponse.json({ success: false, error: "Valid sourceYear and targetYear are required" }, { status: 400 });
      }
      const sourceEvents = await sql`
        SELECT * FROM hr_calendar_events
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND plan_year = ${sourceYear} AND status != 'cancelled';
      `;
      let clonedCount = 0;
      for (const src of sourceEvents) {
        const sDate = String(src.start_date).slice(0, 10);
        const eDate = String(src.end_date).slice(0, 10);
        const newStart = `${targetYear}${sDate.slice(4)}`;
        const newEnd = `${targetYear}${eDate.slice(4)}`;
        const newId = `HCE-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        await sql`
          INSERT INTO hr_calendar_events (
            id, tenant_slug, title, description, start_date, end_date, start_time, end_time,
            category, target_department, assigned_employee_ids, visibility, recurrence,
            reminder_days_before, status, plan_year, template_source_year, created_by, created_by_name
          ) VALUES (
            ${newId}, ${tenantSlug}, ${src.title}, ${src.description || ""}, ${newStart}, ${newEnd},
            ${src.start_time || ""}, ${src.end_time || ""}, ${src.category}, ${src.target_department || ""},
            ${JSON.stringify(src.assigned_employee_ids || [])}::jsonb, ${src.visibility}, ${src.recurrence},
            ${Number(src.reminder_days_before ?? 1)}, 'draft', ${targetYear}, ${sourceYear},
            ${actor.id}, ${actor.name}
          );
        `;
        clonedCount++;
      }
      await recordHrAuditLog(sql, tenantSlug, actor, "HR_CALENDAR_CLONE_YEAR", "hr_calendar_events", String(targetYear), `Cloned ${clonedCount} events from ${sourceYear} to ${targetYear}`);
      return NextResponse.json({ success: true, clonedCount, targetYear });
    }

    // Publish all draft events for a year
    if (body.action === "publish_year") {
      const targetYear = Number(body.planYear || body.year);
      if (!targetYear) {
        return NextResponse.json({ success: false, error: "planYear is required" }, { status: 400 });
      }
      await sql`
        UPDATE hr_calendar_events
        SET status = 'published', updated_at = CURRENT_TIMESTAMP
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND plan_year = ${targetYear} AND status = 'draft';
      `;
      await recordHrAuditLog(sql, tenantSlug, actor, "HR_CALENDAR_PUBLISH_YEAR", "hr_calendar_events", String(targetYear), `Published annual HR calendar for ${targetYear}`);
      return NextResponse.json({ success: true, publishedYear: targetYear });
    }

    // Create new event
    const title = (body.title || "").trim();
    const startDate = (body.startDate || "").trim();
    const endDate = (body.endDate || startDate).trim();
    if (!title || !startDate) {
      return NextResponse.json({ success: false, error: "title and startDate are required" }, { status: 400 });
    }
    if (endDate < startDate) {
      return NextResponse.json({ success: false, error: "endDate cannot be before startDate" }, { status: 400 });
    }

    const planYear = Number(body.planYear || startDate.slice(0, 4));
    const id = `HCE-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const assignedIds = Array.isArray(body.assignedEmployeeIds) ? body.assignedEmployeeIds : [];
    const tags = Array.isArray(body.tags) ? body.tags.map(String) : [];
    const status = body.status === "draft" ? "draft" : "published";

    await sql`
      INSERT INTO hr_calendar_events (
        id, tenant_slug, title, description, start_date, end_date, start_time, end_time,
        category, target_department, assigned_employee_ids, visibility, recurrence,
        reminder_days_before, status, plan_year, tags, created_by, created_by_name
      ) VALUES (
        ${id}, ${tenantSlug}, ${title}, ${body.description || ""}, ${startDate}, ${endDate},
        ${body.startTime || ""}, ${body.endTime || ""}, ${body.category || "company_event"},
        ${body.targetDepartment || ""}, ${JSON.stringify(assignedIds)}::jsonb,
        ${body.visibility || "company_wide"}, ${body.recurrence || "none"},
        ${Number(body.reminderDaysBefore ?? 1)}, ${status}, ${planYear}, ${JSON.stringify(tags)}::jsonb,
        ${actor.id}, ${actor.name}
      );
    `;

    await recordHrAuditLog(sql, tenantSlug, actor, "HR_CALENDAR_EVENT_CREATED", "hr_calendar_events", id, `Created event "${title}" (${startDate})`);

    return NextResponse.json({
      success: true,
      event: {
        id,
        title,
        description: body.description || "",
        startDate,
        endDate,
        startTime: body.startTime || "",
        endTime: body.endTime || "",
        category: body.category || "company_event",
        targetDepartment: body.targetDepartment || "",
        assignedEmployeeIds: assignedIds,
        visibility: body.visibility || "company_wide",
        recurrence: body.recurrence || "none",
        reminderDaysBefore: Number(body.reminderDaysBefore ?? 1),
        status,
        planYear,
        tags,
      },
    }, { status: 201 });
  } catch (err: any) {
    console.error("[HR Calendar Events POST]", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tenantSlug = requireStrictTenantSlug(request, body);
    if (!tenantSlug) {
      return NextResponse.json({ success: false, error: "tenant parameter is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureHrCalendarTables(sql, tenantSlug);
    const actor = await resolveHrActor(request, sql, tenantSlug, body);

    if (!isHrOrAdmin(actor)) {
      return NextResponse.json({ success: false, error: "Forbidden: HR or Admin required" }, { status: 403 });
    }

    const id = (body.id || "").trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "Event id is required" }, { status: 400 });
    }

    const existing = await sql`
      SELECT *,
             TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date_iso,
             TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date_iso
      FROM hr_calendar_events
      WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    if (!existing || existing.length === 0) {
      return NextResponse.json({ success: false, error: "Event not found" }, { status: 404 });
    }
    const cur = existing[0];
    const rawStart = body.startDate ? String(body.startDate).trim().slice(0, 10) : (cur.start_date_iso || toIsoDateString(cur.start_date));
    const rawEnd = body.endDate ? String(body.endDate).trim().slice(0, 10) : (cur.end_date_iso || toIsoDateString(cur.end_date));
    const startDate = rawStart;
    const endDate = rawEnd < rawStart ? rawStart : rawEnd;

    const updated = await sql`
      UPDATE hr_calendar_events
      SET title = ${body.title ?? cur.title},
          description = ${body.description ?? cur.description},
          start_date = ${startDate}::date,
          end_date = ${endDate}::date,
          start_time = ${body.startTime ?? cur.start_time},
          end_time = ${body.endTime ?? cur.end_time},
          category = ${body.category ?? cur.category},
          target_department = ${body.targetDepartment ?? cur.target_department},
          assigned_employee_ids = ${JSON.stringify(body.assignedEmployeeIds ?? cur.assigned_employee_ids ?? [])}::jsonb,
          visibility = ${body.visibility ?? cur.visibility},
          recurrence = ${body.recurrence ?? cur.recurrence},
          reminder_days_before = ${Number(body.reminderDaysBefore ?? cur.reminder_days_before ?? 1)},
          status = ${body.status ?? cur.status},
          plan_year = ${Number(startDate.slice(0, 4)) || cur.plan_year},
          tags = ${JSON.stringify(body.tags ?? cur.tags ?? [])}::jsonb,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug}
      RETURNING id, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date_iso, TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date_iso;
    `;

    await recordHrAuditLog(sql, tenantSlug, actor, "HR_CALENDAR_EVENT_UPDATED", "hr_calendar_events", id, `Updated event ${id}`);
    return NextResponse.json({
      success: true,
      id,
      startDate: updated?.[0]?.start_date_iso || startDate,
      endDate: updated?.[0]?.end_date_iso || endDate,
    });
  } catch (err: any) {
    console.error("[HR Calendar Events PATCH]", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const tenantSlug = requireStrictTenantSlug(request);
    if (!tenantSlug) {
      return NextResponse.json({ success: false, error: "tenant parameter is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureHrCalendarTables(sql, tenantSlug);
    const actor = await resolveHrActor(request, sql, tenantSlug);

    if (!isHrOrAdmin(actor)) {
      return NextResponse.json({ success: false, error: "Forbidden: HR or Admin required" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });
    }

    await sql`
      DELETE FROM hr_calendar_events WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug};
    `;
    await recordHrAuditLog(sql, tenantSlug, actor, "HR_CALENDAR_EVENT_DELETED", "hr_calendar_events", id, `Deleted event ${id}`);
    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
