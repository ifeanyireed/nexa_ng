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

function isValidPastDob(dobStr: string): { valid: boolean; reason?: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) {
    return { valid: false, reason: "Date of birth must be in YYYY-MM-DD format" };
  }
  const [y, m, d] = dobStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return { valid: false, reason: "Invalid calendar date" };
  }
  const now = new Date();
  const age = now.getUTCFullYear() - y;
  if (dt.getTime() > now.getTime()) {
    return { valid: false, reason: "Date of birth cannot be in the future" };
  }
  if (age < 14 || age > 100) {
    return { valid: false, reason: "Employee age must be between 14 and 100 years" };
  }
  return { valid: true };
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

    // Ordinary employees can ONLY view their own birthday record & change history
    if (!isHrOrAdmin(actor.role) && actor.role !== "md") {
      const ownRows = await sql`
        SELECT id, name, email, department, date_of_birth, birthday_status, birthday_verified_by, birthday_verified_at
        FROM "User"
        WHERE (LOWER("tenantSlug") = ${tenantSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
          AND (id = ${actor.id} OR LOWER(email) = ${actor.email || "__none__"})
        LIMIT 1;
      `;
      const ownLogs = await sql`
        SELECT * FROM hr_birthday_change_logs
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND employee_id = ${ownRows?.[0]?.id || actor.id}
        ORDER BY created_at DESC LIMIT 20;
      `;
      const u = ownRows?.[0];
      return NextResponse.json({
        success: true,
        restrictedToSelf: true,
        self: u
          ? {
              id: u.id,
              name: u.name,
              email: u.email,
              department: u.department,
              dateOfBirth: u.date_of_birth ? String(u.date_of_birth).slice(0, 10) : null,
              birthdayStatus: u.birthday_status || (u.date_of_birth ? "approved" : "missing"),
              verifiedBy: u.birthday_verified_by,
              verifiedAt: u.birthday_verified_at,
            }
          : null,
        changeLogs: ownLogs,
      });
    }

    // HR / Admin / MD: Full Birthday Calendar & Verification Queue
    const users = await sql`
      SELECT id, name, email, department, designation, avatar, date_of_birth, birthday_status, birthday_verified_by, birthday_verified_at
      FROM "User"
      WHERE (LOWER("tenantSlug") = ${tenantSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
      ORDER BY name ASC;
    `;

    const tplRows = await sql`
      SELECT * FROM hr_birthday_templates WHERE LOWER(tenant_slug) = ${tenantSlug} LIMIT 1;
    `;
    const logs = await sql`
      SELECT * FROM hr_birthday_change_logs
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY created_at DESC LIMIT 50;
    `;

    const currentMonth = new Date().getUTCMonth() + 1;
    const records = users.map((u: any) => {
      const dob = u.date_of_birth ? toIsoDateString(u.date_of_birth) : null;
      const month = dob ? Number(dob.slice(5, 7)) : null;
      const day = dob ? Number(dob.slice(8, 10)) : null;
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        department: u.department || "",
        designation: u.designation || "",
        avatar: u.avatar || "",
        dateOfBirth: dob,
        birthMonth: month,
        birthDay: day,
        isCurrentMonth: month === currentMonth,
        birthdayStatus: u.birthday_status || (dob ? "approved" : "missing"),
        verifiedBy: u.birthday_verified_by,
        verifiedAt: u.birthday_verified_at,
      };
    });

    const template = tplRows?.[0]
      ? {
          companyName: tplRows[0].company_name,
          subjectTemplate: tplRows[0].subject_template,
          bodyTemplate: tplRows[0].body_template,
        }
      : {
          companyName: tenantSlug.toUpperCase(),
          subjectTemplate: "Happy Birthday, {{employee_name}}! 🎉",
          bodyTemplate:
            "Dear {{employee_name}},\n\nEveryone at {{company_name}} wishes you a wonderful birthday and a great year ahead!\n\nWarm regards,\nPeople & Culture Team",
        };

    return NextResponse.json({
      success: true,
      restrictedToSelf: false,
      canManage: isHrOrAdmin(actor.role),
      records,
      pendingCount: records.filter((r: any) => r.birthdayStatus === "pending_verification").length,
      template,
      changeLogs: logs,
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

    if (body.action === "save_template") {
      if (!isHrOrAdmin(actor.role)) {
        return NextResponse.json({ success: false, error: "Forbidden: HR or Admin required" }, { status: 403 });
      }
      await sql`
        INSERT INTO hr_birthday_templates (tenant_slug, company_name, subject_template, body_template, updated_by)
        VALUES (${tenantSlug}, ${body.companyName || tenantSlug}, ${body.subjectTemplate || "Happy Birthday, {{employee_name}}!"}, ${body.bodyTemplate || ""}, ${actor.id})
        ON CONFLICT (tenant_slug) DO UPDATE SET
          company_name = EXCLUDED.company_name,
          subject_template = EXCLUDED.subject_template,
          body_template = EXCLUDED.body_template,
          updated_by = EXCLUDED.updated_by,
          updated_at = CURRENT_TIMESTAMP;
      `;
      await recordHrAuditLog(sql, tenantSlug, actor, "HR_BIRTHDAY_TEMPLATE_SAVED", "hr_birthday_templates", tenantSlug, "Updated birthday email template");
      return NextResponse.json({ success: true });
    }

    // Employee submits own birthday (or targets another only if HR)
    const targetId = body.employeeId && isHrOrAdmin(actor.role) ? String(body.employeeId) : actor.id;
    const dob = (body.dateOfBirth || "").trim();
    const check = isValidPastDob(dob);
    if (!check.valid) {
      return NextResponse.json({ success: false, error: check.reason }, { status: 400 });
    }

    const userRows = await sql`
      SELECT id, name, email, date_of_birth, birthday_status
      FROM "User"
      WHERE (LOWER("tenantSlug") = ${tenantSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
        AND (id = ${targetId} OR LOWER(email) = ${actor.email || "__none__"})
      LIMIT 1;
    `;
    if (!userRows || userRows.length === 0) {
      return NextResponse.json({ success: false, error: "Employee record not found in this tenant" }, { status: 404 });
    }
    const targetUser = userRows[0];

    if (targetUser.id !== actor.id && !isHrOrAdmin(actor.role)) {
      return NextResponse.json({ success: false, error: "Forbidden: You can only submit your own birthday" }, { status: 403 });
    }

    const newStatus = isHrOrAdmin(actor.role) && body.autoApprove ? "approved" : "pending_verification";
    await sql`
      UPDATE "User"
      SET date_of_birth = ${dob}::date,
          birthday_status = ${newStatus},
          birthday_verified_by = ${newStatus === "approved" ? actor.id : null},
          birthday_verified_at = ${newStatus === "approved" ? new Date().toISOString() : null}
      WHERE id = ${targetUser.id};
    `;

    const logId = `BDL-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    await sql`
      INSERT INTO hr_birthday_change_logs (
        id, tenant_slug, employee_id, employee_name, previous_dob, new_dob,
        previous_status, new_status, actor_id, actor_name, actor_role, notes
      ) VALUES (
        ${logId}, ${tenantSlug}, ${targetUser.id}, ${targetUser.name},
        ${targetUser.date_of_birth ? String(targetUser.date_of_birth).slice(0, 10) : null}::date,
        ${dob}::date,
        ${targetUser.birthday_status || "missing"},
        ${newStatus},
        ${actor.id}, ${actor.name}, ${actor.role},
        ${body.notes || "Birthday submitted for verification"}
      );
    `;

    // Notify HR if pending verification
    if (newStatus === "pending_verification") {
      const hrRows = await sql`
        SELECT id, email FROM "User"
        WHERE (LOWER("tenantSlug") = ${tenantSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
          AND LOWER(role) IN ('hr', 'admin')
        LIMIT 3;
      `;
      for (const hr of hrRows) {
        await dispatchHrNotification(sql, tenantSlug, {
          dedupKey: `bday-verify-${targetUser.id}-${dob}-${Date.now()}`,
          notificationType: "birthday_verification_request",
          recipientUserId: hr.id,
          recipientEmail: hr.email,
          subject: `[HR Action] Birthday Verification Requested: ${targetUser.name}`,
          message: `${targetUser.name} submitted their date of birth (${dob}) for HR verification.`,
        });
      }
    }

    return NextResponse.json({
      success: true,
      employeeId: targetUser.id,
      dateOfBirth: dob,
      birthdayStatus: newStatus,
    });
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

    if (!isHrOrAdmin(actor.role)) {
      return NextResponse.json({ success: false, error: "Forbidden: Only HR or Admin can verify or edit employee birthdays" }, { status: 403 });
    }

    const employeeId = (body.employeeId || "").trim();
    if (!employeeId) {
      return NextResponse.json({ success: false, error: "employeeId is required" }, { status: 400 });
    }

    const userRows = await sql`
      SELECT id, name, email, date_of_birth, birthday_status
      FROM "User"
      WHERE (LOWER("tenantSlug") = ${tenantSlug} OR "tenantSlug" = '' OR "tenantSlug" IS NULL)
        AND id = ${employeeId}
      LIMIT 1;
    `;
    if (!userRows || userRows.length === 0) {
      return NextResponse.json({ success: false, error: "Employee not found in this tenant" }, { status: 404 });
    }
    const targetUser = userRows[0];

    let nextDob = targetUser.date_of_birth ? String(targetUser.date_of_birth).slice(0, 10) : null;
    if (body.dateOfBirth) {
      const check = isValidPastDob(String(body.dateOfBirth).trim());
      if (!check.valid) {
        return NextResponse.json({ success: false, error: check.reason }, { status: 400 });
      }
      nextDob = String(body.dateOfBirth).trim();
    }

    const decision = body.decision === "rejected" ? "rejected" : "approved";
    if (decision === "approved" && !nextDob) {
      return NextResponse.json({ success: false, error: "Cannot approve without a valid dateOfBirth" }, { status: 400 });
    }

    await sql`
      UPDATE "User"
      SET date_of_birth = ${nextDob}::date,
          birthday_status = ${decision},
          birthday_verified_by = ${actor.id},
          birthday_verified_at = CURRENT_TIMESTAMP
      WHERE id = ${targetUser.id};
    `;

    const logId = `BDL-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    await sql`
      INSERT INTO hr_birthday_change_logs (
        id, tenant_slug, employee_id, employee_name, previous_dob, new_dob,
        previous_status, new_status, actor_id, actor_name, actor_role, notes
      ) VALUES (
        ${logId}, ${tenantSlug}, ${targetUser.id}, ${targetUser.name},
        ${targetUser.date_of_birth ? String(targetUser.date_of_birth).slice(0, 10) : null}::date,
        ${nextDob}::date,
        ${targetUser.birthday_status || "missing"},
        ${decision},
        ${actor.id}, ${actor.name}, ${actor.role},
        ${body.comments || `HR marked birthday as ${decision}`}
      );
    `;

    await recordHrAuditLog(sql, tenantSlug, actor, "HR_BIRTHDAY_VERIFIED", "User", targetUser.id, `Birthday ${decision} for ${targetUser.name}`);

    return NextResponse.json({
      success: true,
      employeeId: targetUser.id,
      dateOfBirth: nextDob,
      birthdayStatus: decision,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
