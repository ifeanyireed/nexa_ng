import { NextResponse } from "next/server";
import { resolveAccountingTenant } from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAccountingTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const rows = await sql`
      SELECT *
      FROM accounting_audit_logs
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY created_at DESC
      LIMIT 300;
    `;
    return NextResponse.json({
      success: true,
      logs: rows.map((r: any) => ({
        id: r.id,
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
