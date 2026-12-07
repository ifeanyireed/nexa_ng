import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import {
  ensureHrCalendarTables,
  resolveHrActor,
  isHrOrAdmin,
  recordHrAuditLog,
  requireStrictTenantSlug,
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

    const policies = await sql`
      SELECT * FROM hr_leave_policies
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY display_name ASC;
    `;

    const globalRows = await sql`
      SELECT blackout_months FROM hr_leave_global_settings
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    const globalBlackoutMonths = Array.isArray(globalRows?.[0]?.blackout_months)
      ? globalRows[0].blackout_months.map(Number)
      : [1, 12];

    return NextResponse.json({
      success: true,
      globalSettings: {
        blackoutMonths: globalBlackoutMonths,
      },
      policies: policies.map((p: any) => ({
        id: p.id,
        leaveType: p.leave_type,
        displayName: p.display_name,
        annualEntitlementDays: Number(p.annual_entitlement_days),
        requiresDocument: Boolean(p.requires_document),
        concurrentAbsenceLimit: Number(p.concurrent_absence_limit ?? 1),
        minStaffingPercent: Number(p.min_staffing_percent),
        maxConsecutiveDays: Number(p.max_consecutive_days ?? 5),
        exemptFromMaxDuration: Boolean(p.exempt_from_max_duration),
        isPaidCategory: p.is_paid_category !== false,
        restrictedPeriods: Array.isArray(p.restricted_periods) ? p.restricted_periods : [],
        restrictedEmployeeIds: Array.isArray(p.restricted_employee_ids) ? p.restricted_employee_ids : [],
        allowHrOverride: Boolean(p.allow_hr_override),
        isActive: Boolean(p.is_active),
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

    if (!isHrOrAdmin(actor.role)) {
      return NextResponse.json({ success: false, error: "Forbidden: HR or Admin required" }, { status: 403 });
    }

    if (body.action === "save_global_settings") {
      const blackoutMonths = Array.isArray(body.blackoutMonths) ? body.blackoutMonths.map(Number) : [];
      await sql`
        INSERT INTO hr_leave_global_settings (tenant_slug, blackout_months, updated_by)
        VALUES (${tenantSlug}, ${JSON.stringify(blackoutMonths)}::jsonb, ${actor.id})
        ON CONFLICT (tenant_slug) DO UPDATE SET
          blackout_months = EXCLUDED.blackout_months,
          updated_by = EXCLUDED.updated_by,
          updated_at = CURRENT_TIMESTAMP;
      `;
      await recordHrAuditLog(sql, tenantSlug, actor, "HR_LEAVE_GLOBAL_BLACKOUT_UPDATED", "hr_leave_global_settings", tenantSlug, `Blackout months: ${blackoutMonths.join(", ")}`);
      return NextResponse.json({ success: true, blackoutMonths });
    }

    const leaveType = (body.leaveType || "").toLowerCase().trim().replace(/\s+/g, "_");
    const displayName = (body.displayName || "").trim();
    if (!leaveType || !displayName) {
      return NextResponse.json({ success: false, error: "leaveType and displayName are required" }, { status: 400 });
    }

    const id = body.id || `LPOL-${tenantSlug}-${leaveType}`;
    const blackoutMonths = Array.isArray(body.blackoutMonths) ? body.blackoutMonths.map(Number) : [1, 12];

    await sql`
      INSERT INTO hr_leave_policies (
        id, tenant_slug, leave_type, display_name, annual_entitlement_days,
        requires_document, concurrent_absence_limit,
        min_staffing_percent, max_consecutive_days, exempt_from_max_duration,
        is_paid_category, blackout_months, restricted_periods, restricted_employee_ids,
        allow_hr_override, is_active
      ) VALUES (
        ${id}, ${tenantSlug}, ${leaveType}, ${displayName},
        ${Number(body.annualEntitlementDays ?? 15)},
        ${Boolean(body.requiresDocument)},
        ${Number(body.concurrentAbsenceLimit ?? 1)},
        ${Number(body.minStaffingPercent ?? 70)},
        ${Number(body.maxConsecutiveDays ?? 5)},
        ${Boolean(body.exemptFromMaxDuration)},
        ${body.isPaidCategory !== false},
        ${JSON.stringify(blackoutMonths)}::jsonb,
        ${JSON.stringify(Array.isArray(body.restrictedPeriods) ? body.restrictedPeriods : [])}::jsonb,
        ${JSON.stringify(Array.isArray(body.restrictedEmployeeIds) ? body.restrictedEmployeeIds : [])}::jsonb,
        ${body.allowHrOverride !== false},
        ${body.isActive !== false}
      )
      ON CONFLICT (id) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        annual_entitlement_days = EXCLUDED.annual_entitlement_days,
        requires_document = EXCLUDED.requires_document,
        concurrent_absence_limit = EXCLUDED.concurrent_absence_limit,
        min_staffing_percent = EXCLUDED.min_staffing_percent,
        max_consecutive_days = EXCLUDED.max_consecutive_days,
        exempt_from_max_duration = EXCLUDED.exempt_from_max_duration,
        is_paid_category = EXCLUDED.is_paid_category,
        blackout_months = EXCLUDED.blackout_months,
        restricted_periods = EXCLUDED.restricted_periods,
        restricted_employee_ids = EXCLUDED.restricted_employee_ids,
        allow_hr_override = EXCLUDED.allow_hr_override,
        is_active = EXCLUDED.is_active,
        updated_at = CURRENT_TIMESTAMP;
    `;

    await recordHrAuditLog(sql, tenantSlug, actor, "HR_LEAVE_POLICY_UPDATED", "hr_leave_policies", id, `Saved policy ${displayName}`);
    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
