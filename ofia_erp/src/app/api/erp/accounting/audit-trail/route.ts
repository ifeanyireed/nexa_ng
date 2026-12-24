import { NextResponse } from "next/server";
import { resolveAccountingCompany, resolveAccountingTenant } from "@/lib/accounting-db";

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
          FROM accounting_audit_logs
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY created_at DESC
          LIMIT 300;
        `
      : await sql`
          SELECT *
          FROM accounting_audit_logs
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND company_id = ${companyId}
          ORDER BY created_at DESC
          LIMIT 300;
        `;
    return NextResponse.json({
      success: true,
      logs: rows.map((r: any) => ({
        id: r.id,
        companyId: r.company_id,
        timestamp: r.created_at,
        user: r.actor_name,
        action: r.action,
        section: r.section,
        ip: r.ip_address || "—",
        details: r.details || "",
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load audit trail" },
      { status: 500 }
    );
  }
}
