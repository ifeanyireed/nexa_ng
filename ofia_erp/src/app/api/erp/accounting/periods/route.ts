import { NextResponse } from "next/server";
import {
  normalizeIsoDate,
  recordAccountingAudit,
  resolveAccountingCompany,
  resolveAccountingTenant,
} from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAccountingTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const compCtx = await resolveAccountingCompany(request, sql, tenantSlug);
    if (!compCtx.ok) return compCtx.response;
    const { companyId, isConsolidated } = compCtx;

    const rows = isConsolidated
      ? await sql`
          SELECT *
          FROM accounting_periods
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY start_date DESC;
        `
      : await sql`
          SELECT *
          FROM accounting_periods
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND company_id = ${companyId}
          ORDER BY start_date DESC;
        `;
    return NextResponse.json({
      success: true,
      periods: rows.map((r: any) => ({
        id: r.id,
        companyId: r.company_id,
        name: r.name,
        startDate: r.start_date,
        endDate: r.end_date,
        closedOn: r.closed_at ? String(r.closed_at).slice(0, 10) : "",
        closedBy: r.closed_by,
        reopenedBy: r.reopened_by || "",
        reopenReason: r.reopen_reason || "",
        status: r.status,
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load periods" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAccountingTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const compCtx = await resolveAccountingCompany(request, sql, tenantSlug, body, {
      requireSpecificCompany: true,
    });
    if (!compCtx.ok) return compCtx.response;
    const { companyId } = compCtx;

    const name = String(body.name || "").trim();
    const startDate = normalizeIsoDate(String(body.startDate || ""));
    const endDate = normalizeIsoDate(String(body.endDate || ""));
    const closedBy = String(body.closedBy || body.actorName || "Chief Accountant").trim();

    if (!name || !startDate || !endDate) {
      return NextResponse.json(
        { success: false, error: "name, startDate, and endDate are required" },
        { status: 400 }
      );
    }
    if (startDate > endDate) {
      return NextResponse.json(
        { success: false, error: "startDate cannot be after endDate" },
        { status: 400 }
      );
    }

    const id = `pc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await sql`
      INSERT INTO accounting_periods (
        id, tenant_slug, company_id, name, start_date, end_date, status, closed_by
      ) VALUES (
        ${id}, ${tenantSlug}, ${companyId},
        ${name}, ${startDate}, ${endDate}, 'Locked', ${closedBy}
      );
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId,
      actorName: closedBy,
      action: `Locked Accounting Period (${name})`,
      section: "Period Close",
      entityId: id,
      details: `${startDate} to ${endDate}`,
    });

    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to close period" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAccountingTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const id = String(body.id || "").trim();
    const reason = String(body.reason || "").trim();
    const actorName = String(body.actorName || "Chief Accountant").trim();

    if (!id || !reason) {
      return NextResponse.json(
        { success: false, error: "Period id and reopen reason are required" },
        { status: 400 }
      );
    }

    await sql`
      UPDATE accounting_periods
      SET status = 'Reopened',
          reopened_by = ${actorName},
          reopened_at = NOW(),
          reopen_reason = ${reason}
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      actorName,
      action: `Reopened Accounting Period (${id})`,
      section: "Period Close",
      entityId: id,
      details: `Reason: ${reason}`,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to reopen period" },
      { status: 500 }
    );
  }
}
