import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";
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

    return NextResponse.json({
      success: true,
      policies: policies.map((p: any) => ({
        id: p.id,
        leaveType: p.leave_type,
        displayName: p.display_name,
        annualEntitlementDays: Number(p.annual_entitlement_days),
        requiresDocument: Boolean(p.requires_document),
        monthlyDeptQuota: Number(p.monthly_dept_quota),
        concurrentAbsenceLimit: Number(p.concurrent_absence_limit),
        minStaffingPercent: Number(p.min_staffing_percent),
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

    const leaveType = (body.leaveType || "").toLowerCase().trim().replace(/\s+/g, "_");
    const displayName = (body.displayName || "").trim();
    if (!leaveType || !displayName) {
      return NextResponse.json({ success: false, error: "leaveType and displayName are required" }, { status: 400 });
    }

    const id = body.id || `LPOL-${tenantSlug}-${leaveType}`;
    await sql`
      INSERT INTO hr_leave_policies (
        id, tenant_slug, leave_type, display_name, annual_entitlement_days,
        requires_document, monthly_dept_quota, concurrent_absence_limit,
        min_staffing_percent, restricted_periods, restricted_employee_ids,
        allow_hr_override, is_active
      ) VALUES (
        ${id}, ${tenantSlug}, ${leaveType}, ${displayName},
        ${Number(body.annualEntitlementDays ?? 15)},
        ${Boolean(body.requiresDocument)},
        ${Number(body.monthlyDeptQuota ?? 3)},
        ${Number(body.concurrentAbsenceLimit ?? 2)},
        ${Number(body.minStaffingPercent ?? 70)},
        ${JSON.stringify(Array.isArray(body.restrictedPeriods) ? body.restrictedPeriods : [])}::jsonb,
        ${JSON.stringify(Array.isArray(body.restrictedEmployeeIds) ? body.restrictedEmployeeIds : [])}::jsonb,
        ${body.allowHrOverride !== false},
        ${body.isActive !== false}
      )
      ON CONFLICT (id) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        annual_entitlement_days = EXCLUDED.annual_entitlement_days,
        requires_document = EXCLUDED.requires_document,
        monthly_dept_quota = EXCLUDED.monthly_dept_quota,
        concurrent_absence_limit = EXCLUDED.concurrent_absence_limit,
        min_staffing_percent = EXCLUDED.min_staffing_percent,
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
