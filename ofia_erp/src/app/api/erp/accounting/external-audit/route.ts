import { NextResponse } from "next/server";
import {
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
          FROM accounting_external_auditors
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY created_at DESC;
        `
      : await sql`
          SELECT *
          FROM accounting_external_auditors
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND company_id = ${companyId}
          ORDER BY created_at DESC;
        `;
    return NextResponse.json({
      success: true,
      grants: rows.map((r: any) => ({
        id: r.id,
        companyId: r.company_id,
        auditorName: r.auditor_name,
        firmName: r.firm_name,
        email: r.email,
        companyScope: r.company_scope,
        periodWindow: r.period_window,
        expiresAt: r.expires_at,
        status: r.status,
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load auditor grants" },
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
    const compCtx = await resolveAccountingCompany(request, sql, tenantSlug, body);
    if (!compCtx.ok) return compCtx.response;
    const { companyId, isConsolidated, primaryCompany } = compCtx;
    const targetCompanyId = isConsolidated ? primaryCompany.id : companyId;

    const auditorName = String(body.auditorName || "").trim();
    const firmName = String(body.firmName || "").trim();
    const email = String(body.email || "").trim();
    const expiresAt = String(body.expiresAt || "").trim();

    if (!auditorName || !firmName || !email || !expiresAt) {
      return NextResponse.json(
        { success: false, error: "auditorName, firmName, email, and expiresAt are required" },
        { status: 400 }
      );
    }

    const id = `extaud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const actorName = String(body.actorName || "Chief Accountant");

    await sql`
      INSERT INTO accounting_external_auditors (
        id, tenant_slug, company_id, auditor_name, firm_name, email, company_scope, period_window, expires_at, status, granted_by
      ) VALUES (
        ${id}, ${tenantSlug}, ${targetCompanyId}, ${auditorName}, ${firmName}, ${email},
        ${String(body.companyScope || "Selected Company Only")},
        ${String(body.periodWindow || "FY 2026")},
        ${expiresAt}, 'Active', ${actorName}
      );
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId: targetCompanyId,
      actorName,
      action: `Granted Read-Only External Audit Access (${auditorName}, ${firmName})`,
      section: "External Audit",
      entityId: id,
      details: `Scope: ${body.companyScope}, Window: ${body.periodWindow}, Expires: ${expiresAt}`,
    });

    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to grant auditor access" },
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
    const actorName = String(body.actorName || "Chief Accountant");
    if (!id) {
      return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });
    }

    await sql`
      UPDATE accounting_external_auditors
      SET status = 'Revoked',
          revoked_by = ${actorName},
          revoked_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      actorName,
      action: `Revoked External Audit Access (${id})`,
      section: "External Audit",
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to revoke auditor access" },
      { status: 500 }
    );
  }
}
