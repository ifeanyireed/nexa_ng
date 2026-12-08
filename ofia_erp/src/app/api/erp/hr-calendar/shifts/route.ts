import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";
import {
  ensureHrCalendarTables,
  resolveHrActor,
  isHrOrAdmin,
  recordHrAuditLog,
  dispatchHrNotification,
  requireStrictTenantSlug,
  toIsoDateString,
} from "@/lib/hr-calendar-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tenantSlug = requireStrictTenantSlug(request);
    if (!tenantSlug) {
      return NextResponse.json({ success: false, error: "tenant parameter is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureHrCalendarTables(sql, tenantSlug);
    const actor = await resolveHrActor(request, sql, tenantSlug);

    const role = actor.role.toLowerCase();
    const canManage = isHrOrAdmin(actor) || role === "manager" || role === "md";

    const definitions = await sql`
      SELECT * FROM hr_shift_definitions WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_active = TRUE ORDER BY start_time ASC;
    `;

    const assignments = canManage
      ? await sql`SELECT * FROM hr_shift_assignments WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY effective_date DESC;`
      : await sql`SELECT * FROM hr_shift_assignments WHERE LOWER(tenant_slug) = ${tenantSlug} AND employee_id = ${actor.id} ORDER BY effective_date DESC;`;

    const requests = canManage
      ? await sql`SELECT * FROM hr_shift_requests WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`
      : await sql`
          SELECT * FROM hr_shift_requests
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND (employee_id = ${actor.id} OR swap_with_employee_id = ${actor.id})
          ORDER BY created_at DESC;
        `;

    return NextResponse.json({
      success: true,
      canManage,
      definitions: definitions.map((d: any) => ({
        id: d.id,
        name: d.name,
        startTime: d.start_time,
        endTime: d.end_time,
        department: d.department,
        minStaff: Number(d.min_staff),
      })),
      assignments: assignments.map((a: any) => ({
        id: a.id,
        employeeId: a.employee_id,
        employeeName: a.employee_name,
        department: a.department,
        shiftId: a.shift_id,
        shiftName: a.shift_name,
        effectiveDate: String(a.effective_date).slice(0, 10),
        status: a.status,
      })),
      requests: requests.map((r: any) => ({
        id: r.id,
        employeeId: r.employee_id,
        employeeName: r.employee_name,
        department: r.department,
        requestType: r.request_type,
        proposedDate: String(r.proposed_date).slice(0, 10),
        currentShiftId: r.current_shift_id,
        currentShiftName: r.current_shift_name,
        proposedShiftId: r.proposed_shift_id,
        proposedShiftName: r.proposed_shift_name,
        swapWithEmployeeId: r.swap_with_employee_id,
        swapWithEmployeeName: r.swap_with_employee_name,
        reason: r.reason,
        status: r.status,
        conflictNotes: r.conflict_notes,
        reviewedByName: r.reviewed_by_name,
        reviewComments: r.review_comments,
        reviewedAt: r.reviewed_at,
        createdAt: r.created_at,
      })),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tenantSlug = requireStrictTenantSlug(request, body);
    if (!tenantSlug) {
      return NextResponse.json({ success: false, error: "tenant parameter is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureHrCalendarTables(sql, tenantSlug);
    const actor = await resolveHrActor(request, sql, tenantSlug, body);
    const role = actor.role.toLowerCase();

    // Direct shift assignment by HR/Manager only
    if (body.action === "assign") {
      if (!isHrOrAdmin(actor) && role !== "manager") {
        return NextResponse.json({ success: false, error: "Forbidden: Only HR or Manager can assign shifts" }, { status: 403 });
      }
      const employeeId = (body.employeeId || "").trim();
      const shiftId = (body.shiftId || "").trim();
      const effectiveDate = (body.effectiveDate || new Date().toISOString().slice(0, 10)).trim();
      if (!employeeId || !shiftId) {
        return NextResponse.json({ success: false, error: "employeeId and shiftId are required" }, { status: 400 });
      }
      const shiftRows = await sql`SELECT * FROM hr_shift_definitions WHERE id = ${shiftId} AND LOWER(tenant_slug) = ${tenantSlug} LIMIT 1;`;
      const empRows = await sql`SELECT id, name, department FROM "User" WHERE id = ${employeeId} AND (LOWER("tenantSlug") = ${tenantSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL) LIMIT 1;`;
      if (!shiftRows?.length || !empRows?.length) {
        return NextResponse.json({ success: false, error: "Employee or shift definition not found" }, { status: 404 });
      }

      const assignId = `SHFA-${tenantSlug}-${employeeId}`;
      await sql`
        INSERT INTO hr_shift_assignments (id, tenant_slug, employee_id, employee_name, department, shift_id, shift_name, effective_date, status)
        VALUES (${assignId}, ${tenantSlug}, ${empRows[0].id}, ${empRows[0].name}, ${empRows[0].department || ""}, ${shiftRows[0].id}, ${shiftRows[0].name}, ${effectiveDate}::date, 'active')
        ON CONFLICT (id) DO UPDATE SET
          shift_id = EXCLUDED.shift_id,
          shift_name = EXCLUDED.shift_name,
          effective_date = EXCLUDED.effective_date,
          updated_at = CURRENT_TIMESTAMP;
      `;
      await recordHrAuditLog(sql, tenantSlug, actor, "HR_SHIFT_ASSIGNED", "hr_shift_assignments", assignId, `Assigned ${empRows[0].name} to ${shiftRows[0].name}`);
      return NextResponse.json({ success: true, id: assignId });
    }

    // Employee submits shift change or swap request (does NOT alter assignment until approved)
    const requestType = body.requestType === "swap" ? "swap" : "change";
    const proposedDate = (body.proposedDate || "").trim();
    const proposedShiftId = (body.proposedShiftId || "").trim();
    const reason = (body.reason || "").trim();

    if (!proposedDate || !proposedShiftId || !reason) {
      return NextResponse.json({ success: false, error: "proposedDate, proposedShiftId, and reason are required" }, { status: 400 });
    }

    const shiftRows = await sql`SELECT * FROM hr_shift_definitions WHERE id = ${proposedShiftId} AND LOWER(tenant_slug) = ${tenantSlug} LIMIT 1;`;
    if (!shiftRows || shiftRows.length === 0) {
      return NextResponse.json({ success: false, error: "Proposed shift not found" }, { status: 404 });
    }

    // Conflict check: employee already has a pending request for same date OR approved leave on that date
    const leaveConflict = await sql`
      SELECT id FROM hr_leave_requests
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND employee_id = ${actor.id} AND status = 'approved'
        AND start_date <= ${proposedDate}::date AND end_date >= ${proposedDate}::date
      LIMIT 1;
    `;
    const dupReq = await sql`
      SELECT id FROM hr_shift_requests
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND employee_id = ${actor.id}
        AND proposed_date = ${proposedDate}::date AND status = 'pending'
      LIMIT 1;
    `;
    if (dupReq && dupReq.length > 0) {
      return NextResponse.json({ success: false, error: "You already have a pending shift request for this date" }, { status: 409 });
    }

    const curAssign = await sql`
      SELECT * FROM hr_shift_assignments WHERE LOWER(tenant_slug) = ${tenantSlug} AND employee_id = ${actor.id} LIMIT 1;
    `;

    let swapEmpName = "";
    if (requestType === "swap") {
      if (!body.swapWithEmployeeId) {
        return NextResponse.json({ success: false, error: "swapWithEmployeeId is required for shift swaps" }, { status: 400 });
      }
      const swapRows = await sql`
        SELECT id, name FROM "User"
        WHERE (LOWER("tenantSlug") = ${tenantSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
          AND id = ${body.swapWithEmployeeId}
        LIMIT 1;
      `;
      if (!swapRows || swapRows.length === 0) {
        return NextResponse.json({ success: false, error: "Swap colleague not found in this tenant" }, { status: 404 });
      }
      swapEmpName = swapRows[0].name;
    }

    const conflictNotes = leaveConflict?.length ? "Employee has approved leave on proposed date" : "";
    const reqId = `SHFR-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    await sql`
      INSERT INTO hr_shift_requests (
        id, tenant_slug, employee_id, employee_name, department, request_type, proposed_date,
        current_shift_id, current_shift_name, proposed_shift_id, proposed_shift_name,
        swap_with_employee_id, swap_with_employee_name, reason, status, conflict_notes
      ) VALUES (
        ${reqId}, ${tenantSlug}, ${actor.id}, ${actor.name}, ${actor.department || ""},
        ${requestType}, ${proposedDate}::date,
        ${curAssign?.[0]?.shift_id || ""}, ${curAssign?.[0]?.shift_name || "Unassigned"},
        ${shiftRows[0].id}, ${shiftRows[0].name},
        ${body.swapWithEmployeeId || ""}, ${swapEmpName},
        ${reason}, 'pending', ${conflictNotes}
      );
    `;

    await recordHrAuditLog(sql, tenantSlug, actor, "HR_SHIFT_REQUEST_SUBMITTED", "hr_shift_requests", reqId, `Requested ${requestType} to ${shiftRows[0].name} on ${proposedDate}`);

    await dispatchHrNotification(sql, tenantSlug, {
      dedupKey: `shift-submit-${reqId}`,
      notificationType: "shift_request_submitted",
      recipientUserId: actor.managerId || "",
      subject: `Shift ${requestType} Request: ${actor.name}`,
      message: `${actor.name} requested a shift ${requestType} to ${shiftRows[0].name} on ${proposedDate}.`,
    });

    return NextResponse.json({ success: true, request: { id: reqId, status: "pending", conflictNotes } }, { status: 201 });
  } catch (err: any) {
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
    const role = actor.role.toLowerCase();

    const id = (body.id || "").trim();
    const action = (body.action || "").toLowerCase().trim();
    if (!id || !["approve", "reject", "withdraw"].includes(action)) {
      return NextResponse.json({ success: false, error: "id and valid action (approve|reject|withdraw) are required" }, { status: 400 });
    }

    const rows = await sql`SELECT * FROM hr_shift_requests WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug} LIMIT 1;`;
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Shift request not found" }, { status: 404 });
    }
    const reqRow = rows[0];
    if (reqRow.status !== "pending") {
      return NextResponse.json({ success: false, error: `Shift request is already ${reqRow.status}` }, { status: 409 });
    }

    if (action === "withdraw") {
      if (reqRow.employee_id !== actor.id && !isHrOrAdmin(actor)) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      await sql`UPDATE hr_shift_requests SET status = 'withdrawn', updated_at = CURRENT_TIMESTAMP WHERE id = ${id};`;
      return NextResponse.json({ success: true, id, status: "withdrawn" });
    }

    if (!isHrOrAdmin(actor) && role !== "manager") {
      return NextResponse.json({ success: false, error: "Forbidden: Only Manager or HR can approve/reject shift requests" }, { status: 403 });
    }

    const nextStatus = action === "approve" ? "approved" : "rejected";
    await sql`
      UPDATE hr_shift_requests
      SET status = ${nextStatus},
          reviewed_by = ${actor.id},
          reviewed_by_name = ${actor.name},
          review_comments = ${body.comments || ""},
          reviewed_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ${id};
    `;

    // ONLY mutate shift assignment after approval
    if (action === "approve") {
      const assignId = `SHFA-${tenantSlug}-${reqRow.employee_id}`;
      const effectiveIso = toIsoDateString(reqRow.proposed_date);
      await sql`
        INSERT INTO hr_shift_assignments (id, tenant_slug, employee_id, employee_name, department, shift_id, shift_name, effective_date, status)
        VALUES (${assignId}, ${tenantSlug}, ${reqRow.employee_id}, ${reqRow.employee_name}, ${reqRow.department || ""}, ${reqRow.proposed_shift_id}, ${reqRow.proposed_shift_name}, ${effectiveIso}::date, 'active')
        ON CONFLICT (id) DO UPDATE SET
          shift_id = EXCLUDED.shift_id,
          shift_name = EXCLUDED.shift_name,
          effective_date = EXCLUDED.effective_date,
          updated_at = CURRENT_TIMESTAMP;
      `;
    }

    await recordHrAuditLog(sql, tenantSlug, actor, `HR_SHIFT_REQUEST_${nextStatus.toUpperCase()}`, "hr_shift_requests", id, `Shift request ${nextStatus}`);

    await dispatchHrNotification(sql, tenantSlug, {
      dedupKey: `shift-${nextStatus}-${id}`,
      notificationType: `shift_request_${nextStatus}`,
      recipientUserId: reqRow.employee_id,
      subject: `Shift Request ${nextStatus.toUpperCase()}`,
      message: `Your shift ${reqRow.request_type} request for ${String(reqRow.proposed_date).slice(0, 10)} (${reqRow.proposed_shift_name}) has been ${nextStatus} by ${actor.name}.`,
    });

    return NextResponse.json({ success: true, id, status: nextStatus });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
