import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import {
  ensureHrCalendarTables,
  resolveHrActor,
  isHrOrAdmin,
  recordHrAuditLog,
  requireStrictTenantSlug,
  computeEmployeeLeaveBalances,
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

    const { searchParams } = new URL(request.url);
    const year = Number(searchParams.get("year") || new Date().getUTCFullYear());
    const requestedEmpId = (searchParams.get("employeeId") || "").trim();
    const hrView = isHrOrAdmin(actor.role) || actor.role === "md";

    // Ordinary employees can only inspect their own entitlement
    const targetEmpId = hrView && requestedEmpId ? requestedEmpId : actor.id;

    const { entitlementSummary, balances } = await computeEmployeeLeaveBalances(
      sql,
      tenantSlug,
      targetEmpId,
      year
    );

    const historyRows = await sql`
      SELECT id, leave_type, start_date, end_date, days_count, status, leave_classification, created_at
      FROM hr_leave_requests
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND employee_id = ${targetEmpId}
      ORDER BY start_date DESC LIMIT 25;
    `;

    if (!hrView) {
      return NextResponse.json({
        success: true,
        canManage: false,
        entitlementSummary,
        balances,
        history: historyRows,
      });
    }

    const groups = await sql`
      SELECT * FROM hr_entitlement_groups WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY is_default DESC, name ASC;
    `;
    const assignments = await sql`
      SELECT e.*, u.name AS employee_name, u.department
      FROM hr_employee_entitlements e
      LEFT JOIN "User" u ON u.id = e.employee_id
      WHERE LOWER(e.tenant_slug) = ${tenantSlug}
      ORDER BY u.name ASC;
    `;

    return NextResponse.json({
      success: true,
      canManage: isHrOrAdmin(actor.role),
      entitlementSummary,
      balances,
      history: historyRows,
      groups: groups.map((g: any) => ({
        id: g.id,
        name: g.name,
        baseAnnualDays: Number(g.base_annual_days),
        description: g.description || "",
        isDefault: Boolean(g.is_default),
      })),
      assignments: assignments.map((a: any) => ({
        id: a.id,
        employeeId: a.employee_id,
        employeeName: a.employee_name || a.employee_id,
        department: a.department || "",
        groupId: a.group_id,
        percentageAdjustment: Number(a.percentage_adjustment || 0),
        fixedDayOverride: a.fixed_day_override !== null ? Number(a.fixed_day_override) : null,
        notes: a.notes || "",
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
      return NextResponse.json({ success: false, error: "Forbidden: Only HR or Admin can modify leave entitlements" }, { status: 403 });
    }

    if (body.action === "save_group") {
      const name = (body.name || "").trim();
      const baseAnnualDays = Number(body.baseAnnualDays ?? 20);
      if (!name || baseAnnualDays < 0) {
        return NextResponse.json({ success: false, error: "Valid group name and baseAnnualDays are required" }, { status: 400 });
      }
      const id = body.id || `ENTG-${tenantSlug}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      if (body.isDefault) {
        await sql`UPDATE hr_entitlement_groups SET is_default = FALSE WHERE LOWER(tenant_slug) = ${tenantSlug};`;
      }
      await sql`
        INSERT INTO hr_entitlement_groups (id, tenant_slug, name, base_annual_days, description, is_default)
        VALUES (${id}, ${tenantSlug}, ${name}, ${baseAnnualDays}, ${body.description || ""}, ${Boolean(body.isDefault)})
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          base_annual_days = EXCLUDED.base_annual_days,
          description = EXCLUDED.description,
          is_default = EXCLUDED.is_default,
          updated_at = CURRENT_TIMESTAMP;
      `;
      await recordHrAuditLog(sql, tenantSlug, actor, "HR_ENTITLEMENT_GROUP_SAVED", "hr_entitlement_groups", id, `Saved group ${name} (${baseAnnualDays}d)`);
      return NextResponse.json({ success: true, id });
    }

    if (body.action === "assign_employee") {
      const employeeId = (body.employeeId || "").trim();
      const groupId = (body.groupId || "").trim();
      if (!employeeId || !groupId) {
        return NextResponse.json({ success: false, error: "employeeId and groupId are required" }, { status: 400 });
      }
      const id = `EMPE-${tenantSlug}-${employeeId}`;
      const fixedOverride = body.fixedDayOverride !== undefined && body.fixedDayOverride !== "" && body.fixedDayOverride !== null
        ? Number(body.fixedDayOverride)
        : null;
      const pctAdj = Number(body.percentageAdjustment ?? 0);

      await sql`
        INSERT INTO hr_employee_entitlements (
          id, tenant_slug, employee_id, group_id, percentage_adjustment, fixed_day_override, notes, updated_by
        ) VALUES (
          ${id}, ${tenantSlug}, ${employeeId}, ${groupId}, ${pctAdj}, ${fixedOverride}, ${body.notes || ""}, ${actor.id}
        )
        ON CONFLICT (tenant_slug, employee_id) DO UPDATE SET
          group_id = EXCLUDED.group_id,
          percentage_adjustment = EXCLUDED.percentage_adjustment,
          fixed_day_override = EXCLUDED.fixed_day_override,
          notes = EXCLUDED.notes,
          updated_by = EXCLUDED.updated_by,
          updated_at = CURRENT_TIMESTAMP;
      `;
      await recordHrAuditLog(sql, tenantSlug, actor, "HR_EMPLOYEE_ENTITLEMENT_ASSIGNED", "hr_employee_entitlements", employeeId, `Group ${groupId}, adj ${pctAdj}%, override ${fixedOverride ?? "none"}`);
      return NextResponse.json({ success: true, id });
    }

    return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
