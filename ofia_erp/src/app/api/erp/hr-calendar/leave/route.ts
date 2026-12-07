import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import {
  ensureHrCalendarTables,
  resolveHrActor,
  isHrOrAdmin,
  recordHrAuditLog,
  dispatchHrNotification,
  requireStrictTenantSlug,
  toIsoDateString,
  countWorkingDays,
  computeEmployeeLeaveBalances,
} from "@/lib/hr-calendar-db";

export const dynamic = "force-dynamic";

function getMonthsInRange(startDate: string, endDate: string): number[] {
  const s = new Date(`${startDate}T00:00:00Z`);
  const e = new Date(`${endDate}T00:00:00Z`);
  const months = new Set<number>();
  for (let d = new Date(s); d <= e; d.setUTCDate(d.getUTCDate() + 1)) {
    months.add(d.getUTCMonth() + 1);
  }
  return Array.from(months);
}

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
    const isFullViewer = isHrOrAdmin(role) || role === "md";
    const isManager = role === "manager";
    const year = Number(new URL(request.url).searchParams.get("year") || new Date().getUTCFullYear());

    const { entitlementSummary, balances } = await computeEmployeeLeaveBalances(
      sql,
      tenantSlug,
      actor.id,
      year
    );

    const policies = await sql`
      SELECT * FROM hr_leave_policies WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_active = TRUE ORDER BY display_name ASC;
    `;

    let requestRows: any[] = [];
    if (isFullViewer) {
      requestRows = await sql`
        SELECT * FROM hr_leave_requests WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;
      `;
    } else if (isManager) {
      requestRows = await sql`
        SELECT * FROM hr_leave_requests
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND (
            employee_id = ${actor.id}
            OR manager_id = ${actor.id}
            OR LOWER(department) = ${actor.department.toLowerCase() || "__none__"}
          )
        ORDER BY created_at DESC;
      `;
    } else {
      requestRows = await sql`
        SELECT * FROM hr_leave_requests
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND employee_id = ${actor.id}
        ORDER BY created_at DESC;
      `;
    }

    const approvalRows = requestRows.length > 0
      ? await sql`
          SELECT * FROM hr_leave_approvals
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY decided_at ASC;
        `
      : [];

    const approvalsByReq = new Map<string, any[]>();
    for (const a of approvalRows) {
      const arr = approvalsByReq.get(a.leave_request_id) || [];
      arr.push({
        id: a.id,
        stage: a.stage,
        decision: a.decision,
        approverId: a.approver_id,
        approverName: a.approver_name,
        approverRole: a.approver_role,
        comments: a.comments,
        decidedAt: a.decided_at,
      });
      approvalsByReq.set(a.leave_request_id, arr);
    }

    const requests = requestRows.map((r: any) => ({
      id: r.id,
      employeeId: r.employee_id,
      employeeName: r.employee_name,
      employeeEmail: r.employee_email,
      department: r.department,
      managerId: r.manager_id,
      managerName: r.manager_name,
      leaveType: r.leave_type,
      startDate: toIsoDateString(r.start_date),
      endDate: toIsoDateString(r.end_date),
      daysCount: Number(r.days_count),
      reason: r.reason,
      documentUrl: r.document_url || "",
      status: r.status,
      currentStage: r.current_stage,
      policyEvaluation: r.policy_evaluation || {},
      hasPolicyConflict: Boolean(r.has_policy_conflict),
      hrOverrideJustification: r.hr_override_justification || "",
      isExcessRequest: Boolean(r.is_excess_request),
      leaveClassification: r.leave_classification || "paid",
      hrClassificationNotes: r.hr_classification_notes || "",
      hrClassifiedBy: r.hr_classified_by || "",
      hrClassifiedAt: r.hr_classified_at || null,
      approvals: approvalsByReq.get(r.id) || [],
      createdAt: r.created_at,
    }));

    const leaveCalendar = requests
      .filter((r: any) => r.status === "approved")
      .map((r: any) => ({
        id: r.id,
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        department: r.department,
        leaveType: r.leaveType,
        leaveClassification: r.leaveClassification,
        startDate: r.startDate,
        endDate: r.endDate,
        daysCount: r.daysCount,
      }));

    return NextResponse.json({
      success: true,
      visibilityScope: isFullViewer ? "all" : isManager ? "team" : "self",
      entitlementSummary,
      requests,
      leaveCalendar,
      balances,
      policies,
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

    const leaveType = (body.leaveType || "annual").toLowerCase().trim();
    const startDate = (body.startDate || "").trim();
    const endDate = (body.endDate || "").trim();
    const reason = (body.reason || "").trim();

    if (!startDate || !endDate || !reason) {
      return NextResponse.json({ success: false, error: "startDate, endDate, and reason are required" }, { status: 400 });
    }
    if (endDate < startDate) {
      return NextResponse.json({ success: false, error: "endDate must be on or after startDate" }, { status: 400 });
    }

    // 1. Working-day calculation (excludes weekends & tenant public holidays)
    const dayCalc = await countWorkingDays(sql, tenantSlug, startDate, endDate);
    const daysCount = dayCalc.workingDays;
    if (daysCount <= 0) {
      return NextResponse.json(
        { success: false, error: "Selected date range contains 0 working days (weekends/public holidays only)" },
        { status: 400 }
      );
    }

    const leaveYear = Number(startDate.slice(0, 4));
    const policyRows = await sql`
      SELECT * FROM hr_leave_policies WHERE LOWER(tenant_slug) = ${tenantSlug} AND leave_type = ${leaveType} LIMIT 1;
    `;
    const policy = policyRows?.[0];
    if (policy?.requires_document && !body.documentUrl) {
      return NextResponse.json({ success: false, error: `Supporting document is required for ${policy.display_name}` }, { status: 400 });
    }

    const overrideJustification = (body.hrOverrideJustification || "").trim();
    const hrCanOverride = isHrOrAdmin(actor.role) && Boolean(overrideJustification);

    // 2. Maximum Consecutive Leave Days check (default 5 working days unless exempt)
    const maxConsec = policy ? Number(policy.max_consecutive_days ?? 5) : 5;
    const isExempt = Boolean(policy?.exempt_from_max_duration);
    if (!isExempt && daysCount > maxConsec && !hrCanOverride) {
      return NextResponse.json(
        {
          success: false,
          maxDurationExceeded: true,
          requestedWorkingDays: daysCount,
          maxConsecutiveDays: maxConsec,
          error: `Maximum consecutive leave duration is ${maxConsec} working days per application (you requested ${daysCount} working days). Please split into separate applications.`,
        },
        { status: 400 }
      );
    }

    // 3. Employee overlapping leave check
    const empOverlap = await sql`
      SELECT id FROM hr_leave_requests
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND employee_id = ${actor.id}
        AND status NOT IN ('rejected', 'cancelled')
        AND start_date <= ${endDate}::date
        AND end_date >= ${startDate}::date
      LIMIT 1;
    `;
    if (empOverlap && empOverlap.length > 0) {
      return NextResponse.json({ success: false, error: "You already have an overlapping leave application in this date range" }, { status: 409 });
    }

    // 4. Authoritative Balance Check & Excess Leave Workflow
    const { balances } = await computeEmployeeLeaveBalances(sql, tenantSlug, actor.id, leaveYear);
    const catBal = balances.find((b: any) => b.leaveType === leaveType);
    const availableBalance = catBal ? Number(catBal.availableBalance) : 0;
    const isPaidCategory = policy ? policy.is_paid_category !== false : leaveType !== "unpaid";

    let isExcessRequest = false;
    let leaveClassification = isPaidCategory ? "paid" : "unpaid";

    if (isPaidCategory && daysCount > availableBalance) {
      if (!body.confirmExcessRequest) {
        return NextResponse.json(
          {
            success: false,
            insufficientBalance: true,
            canSubmitAsExcess: true,
            availableBalance,
            requestedDays: daysCount,
            error: `Insufficient ${policy?.display_name || leaveType} balance: available ${availableBalance} working day(s), requested ${daysCount} working day(s). You may submit this as an Excess Leave Request for HR review (HR can approve as Unpaid Leave or reject).`,
          },
          { status: 409 }
        );
      }
      isExcessRequest = true;
      leaveClassification = "pending_hr_classification";
    }

    // 5. Availability Intelligence & Blackout Months
    const dept = (body.department || actor.department || "General").trim();

    const deptUsersRows = await sql`
      SELECT COUNT(*)::int AS cnt FROM "User"
      WHERE (LOWER("tenantSlug") = ${tenantSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
        AND LOWER(department) = ${dept.toLowerCase()};
    `;
    const deptSize = Math.max(1, Number(deptUsersRows?.[0]?.cnt || 1));

    const concurrentRows = await sql`
      SELECT COUNT(*)::int AS cnt FROM hr_leave_requests
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND LOWER(department) = ${dept.toLowerCase()}
        AND status NOT IN ('rejected', 'cancelled')
        AND start_date <= ${endDate}::date
        AND end_date >= ${startDate}::date;
    `;
    const concurrentCount = Number(concurrentRows?.[0]?.cnt || 0);

    const concurrentLimit = policy ? Number(policy.concurrent_absence_limit ?? 1) : 1;
    const minStaffPct = policy ? Number(policy.min_staffing_percent) : 70;
    const projectedStaffPct = Math.round(((deptSize - (concurrentCount + 1)) / deptSize) * 100);

    const conflicts: string[] = [];
    if (concurrentCount >= concurrentLimit) {
      conflicts.push(`Max concurrent staff on leave limit reached (${concurrentCount}/${concurrentLimit} overlapping in ${dept})`);
    }
    if (deptSize > 1 && projectedStaffPct < minStaffPct) {
      conflicts.push(`Projected staffing (${projectedStaffPct}%) falls below minimum ${minStaffPct}%`);
    }

    const globalRows = await sql`
      SELECT blackout_months FROM hr_leave_global_settings WHERE LOWER(tenant_slug) = ${tenantSlug} LIMIT 1;
    `;
    const blackoutMonths: number[] = Array.isArray(globalRows?.[0]?.blackout_months)
      ? globalRows[0].blackout_months.map(Number)
      : [1, 12];
    const reqMonths = getMonthsInRange(startDate, endDate);
    const hitBlackout = reqMonths.filter((m) => blackoutMonths.includes(m));
    if (hitBlackout.length > 0 && !body.allowBlackoutOverride) {
      conflicts.push(`Requested dates fall within restricted blackout month(s): ${hitBlackout.join(", ")}`);
    }

    const restrictedPeriods: any[] = Array.isArray(policy?.restricted_periods) ? policy.restricted_periods : [];
    for (const rp of restrictedPeriods) {
      if (rp?.startDate && rp?.endDate && startDate <= rp.endDate && endDate >= rp.startDate) {
        conflicts.push(`Overlaps restricted leave period (${rp.label || `${rp.startDate} to ${rp.endDate}`})`);
      }
    }

    const restrictedEmployees: string[] = Array.isArray(policy?.restricted_employee_ids) ? policy.restricted_employee_ids : [];
    if (restrictedEmployees.includes(actor.id)) {
      conflicts.push("Employee has a designated leave restriction under this policy");
    }

    const hasConflict = conflicts.length > 0;
    if (hasConflict && !hrCanOverride) {
      return NextResponse.json(
        {
          success: false,
          conflict: true,
          conflicts,
          evaluation: {
            workingDays: daysCount,
            calendarDays: dayCalc.calendarDays,
            excludedWeekends: dayCalc.excludedWeekends,
            excludedHolidays: dayCalc.excludedHolidays,
            concurrentCount,
            concurrentLimit,
            projectedStaffPct,
            minStaffPct,
          },
          error: `Leave policy conflict: ${conflicts.join("; ")}`,
        },
        { status: 409 }
      );
    }

    const id = `LVR-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const evaluation = {
      workingDays: daysCount,
      calendarDays: dayCalc.calendarDays,
      excludedWeekends: dayCalc.excludedWeekends,
      excludedHolidays: dayCalc.excludedHolidays,
      concurrentCount,
      concurrentLimit,
      projectedStaffPct,
      minStaffPct,
      conflicts,
      evaluatedAt: new Date().toISOString(),
    };

    await sql`
      INSERT INTO hr_leave_requests (
        id, tenant_slug, employee_id, employee_name, employee_email, department,
        manager_id, manager_name, leave_type, start_date, end_date, days_count,
        reason, document_url, status, current_stage, policy_evaluation,
        has_policy_conflict, hr_override_justification, is_excess_request, leave_classification
      ) VALUES (
        ${id}, ${tenantSlug}, ${actor.id}, ${actor.name}, ${actor.email}, ${dept},
        ${actor.managerId || ""}, ${actor.managerName || ""}, ${leaveType},
        ${startDate}::date, ${endDate}::date, ${daysCount},
        ${reason}, ${body.documentUrl || ""}, 'pending_line_manager', 'line_manager',
        ${JSON.stringify(evaluation)}::jsonb, ${hasConflict}, ${overrideJustification},
        ${isExcessRequest}, ${leaveClassification}
      );
    `;

    await recordHrAuditLog(
      sql,
      tenantSlug,
      actor,
      isExcessRequest ? "HR_EXCESS_LEAVE_SUBMITTED" : "HR_LEAVE_SUBMITTED",
      "hr_leave_requests",
      id,
      `Submitted ${daysCount} working day(s) ${leaveType} (${startDate} to ${endDate})${isExcessRequest ? " [EXCESS - PENDING HR CLASSIFICATION]" : ""}`
    );

    await dispatchHrNotification(sql, tenantSlug, {
      dedupKey: `leave-submit-${id}`,
      notificationType: "leave_submitted",
      recipientUserId: actor.managerId || "",
      subject: `Leave Request Submitted: ${actor.name} (${daysCount} working days)`,
      message: `${actor.name} (${dept}) requested ${leaveType} leave from ${startDate} to ${endDate}.${isExcessRequest ? " Flagged as excess leave for HR classification." : ""}`,
    });

    return NextResponse.json({
      success: true,
      request: {
        id,
        status: "pending_line_manager",
        currentStage: "line_manager",
        daysCount,
        dayBreakdown: dayCalc,
        isExcessRequest,
        leaveClassification,
        evaluation,
      },
    }, { status: 201 });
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

    const id = (body.id || "").trim();
    const action = (body.action || "").toLowerCase().trim();
    if (!id || !["approve", "reject", "cancel", "classify_unpaid"].includes(action)) {
      return NextResponse.json({ success: false, error: "id and valid action (approve|reject|cancel|classify_unpaid) are required" }, { status: 400 });
    }

    const rows = await sql`
      SELECT * FROM hr_leave_requests WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug} LIMIT 1;
    `;
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Leave request not found" }, { status: 404 });
    }
    const reqRow = rows[0];

    if (action === "cancel") {
      if (reqRow.employee_id !== actor.id && !isHrOrAdmin(actor.role)) {
        return NextResponse.json({ success: false, error: "Forbidden: Only the applicant or HR can cancel" }, { status: 403 });
      }
      if (!["pending_line_manager", "pending_hr"].includes(reqRow.status)) {
        return NextResponse.json({ success: false, error: "Only pending requests before MD stage can be cancelled" }, { status: 409 });
      }
      await sql`
        UPDATE hr_leave_requests SET status = 'cancelled', current_stage = 'cancelled', updated_at = CURRENT_TIMESTAMP
        WHERE id = ${id};
      `;
      await recordHrAuditLog(sql, tenantSlug, actor, "HR_LEAVE_CANCELLED", "hr_leave_requests", id, "Cancelled leave request (reserved days released)");
      return NextResponse.json({ success: true, id, status: "cancelled" });
    }

    // Explicit HR Unpaid Leave Classification
    if (action === "classify_unpaid") {
      if (!isHrOrAdmin(actor.role)) {
        return NextResponse.json({ success: false, error: "Forbidden: Only HR or Admin can classify leave as unpaid" }, { status: 403 });
      }
      if (["rejected", "cancelled"].includes(reqRow.status)) {
        return NextResponse.json({ success: false, error: `Cannot classify a ${reqRow.status} request` }, { status: 409 });
      }
      const notes = (body.comments || body.justification || "Classified as Unpaid Leave by HR").trim();
      const nextStatus = reqRow.current_stage === "hr" ? "pending_md" : reqRow.status;
      const nextStage = reqRow.current_stage === "hr" ? "md" : reqRow.current_stage;

      await sql`
        UPDATE hr_leave_requests
        SET leave_classification = 'unpaid',
            hr_classification_notes = ${notes},
            hr_classified_by = ${actor.id},
            hr_classified_at = CURRENT_TIMESTAMP,
            status = ${nextStatus},
            current_stage = ${nextStage},
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ${id};
      `;

      const appId = `LAPP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      await sql`
        INSERT INTO hr_leave_approvals (
          id, tenant_slug, leave_request_id, stage, decision, approver_id, approver_name, approver_role, comments
        ) VALUES (
          ${appId}, ${tenantSlug}, ${id}, 'hr_classification', 'classified_unpaid',
          ${actor.id}, ${actor.name}, ${actor.role}, ${notes}
        );
      `;

      await recordHrAuditLog(sql, tenantSlug, actor, "HR_LEAVE_CLASSIFIED_UNPAID", "hr_leave_requests", id, notes);
      await dispatchHrNotification(sql, tenantSlug, {
        dedupKey: `leave-unpaid-${id}`,
        notificationType: "leave_classified_unpaid",
        recipientUserId: reqRow.employee_id,
        recipientEmail: reqRow.employee_email,
        subject: "Leave Request Classified as Unpaid Leave",
        message: `Your excess leave request (${toIsoDateString(reqRow.start_date)} to ${toIsoDateString(reqRow.end_date)}) was classified as Unpaid Leave by ${actor.name}. Notes: ${notes}`,
      });

      return NextResponse.json({ success: true, id, leaveClassification: "unpaid", status: nextStatus, currentStage: nextStage });
    }

    // Sequential approval: line_manager -> hr -> md
    const stage = reqRow.current_stage;
    if (["approved", "rejected", "cancelled"].includes(reqRow.status)) {
      return NextResponse.json({ success: false, error: `Leave request is already ${reqRow.status}` }, { status: 409 });
    }

    const actorRole = actor.role.toLowerCase();
    const expectedStage = (body.expectedStage || "").toLowerCase().trim();
    if (expectedStage && expectedStage !== stage) {
      return NextResponse.json(
        { success: false, error: `Out-of-sequence approval: request is currently at '${stage}' stage, not '${expectedStage}'` },
        { status: 409 }
      );
    }

    const allowedForStage =
      (stage === "line_manager" && (actorRole === "manager" || actorRole === "admin")) ||
      (stage === "hr" && isHrOrAdmin(actorRole)) ||
      (stage === "md" && (actorRole === "md" || actorRole === "admin"));

    if (!allowedForStage) {
      return NextResponse.json(
        { success: false, error: `Forbidden: Stage '${stage}' requires the designated approver role` },
        { status: 403 }
      );
    }

    const appId = `LAPP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    await sql`
      INSERT INTO hr_leave_approvals (
        id, tenant_slug, leave_request_id, stage, decision, approver_id, approver_name, approver_role, comments
      ) VALUES (
        ${appId}, ${tenantSlug}, ${id}, ${stage}, ${action === "approve" ? "approved" : "rejected"},
        ${actor.id}, ${actor.name}, ${actor.role}, ${body.comments || ""}
      );
    `;

    let nextStatus = reqRow.status;
    let nextStage = stage;

    if (action === "reject") {
      nextStatus = "rejected";
      nextStage = "rejected";
    } else if (stage === "line_manager") {
      nextStatus = "pending_hr";
      nextStage = "hr";
    } else if (stage === "hr") {
      nextStatus = "pending_md";
      nextStage = "md";
    } else if (stage === "md") {
      nextStatus = "approved";
      nextStage = "completed";
    }

    await sql`
      UPDATE hr_leave_requests
      SET status = ${nextStatus}, current_stage = ${nextStage}, updated_at = CURRENT_TIMESTAMP
      WHERE id = ${id};
    `;

    await recordHrAuditLog(sql, tenantSlug, actor, `HR_LEAVE_${action.toUpperCase()}`, "hr_leave_requests", id, `Stage ${stage} -> ${nextStatus}`);

    await dispatchHrNotification(sql, tenantSlug, {
      dedupKey: `leave-${action}-${id}-${stage}`,
      notificationType: `leave_${action}`,
      recipientUserId: reqRow.employee_id,
      recipientEmail: reqRow.employee_email,
      subject: `Leave Request Update (${nextStatus.replace(/_/g, " ")})`,
      message: `Your leave request (${toIsoDateString(reqRow.start_date)} to ${toIsoDateString(reqRow.end_date)}) was ${action}d at stage '${stage}' by ${actor.name}. Current status: ${nextStatus}.`,
    });

    return NextResponse.json({ success: true, id, status: nextStatus, currentStage: nextStage });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
