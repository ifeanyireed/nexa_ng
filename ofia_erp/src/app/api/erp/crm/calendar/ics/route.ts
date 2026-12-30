import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import {
  buildCrmEventIcs,
  ensureCrmCalendarTables,
  requireStrictCrmTenantSlug,
  serializeCrmCalendarEvent,
} from "@/lib/crm-calendar-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tenantSlug = requireStrictCrmTenantSlug(request);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "Event id is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureCrmCalendarTables(sql, tenantSlug);

    const rows = await sql`
      SELECT * FROM crm_calendar_events
      WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Calendar event not found" }, { status: 404 });
    }

    const event = serializeCrmCalendarEvent(rows[0]);
    const ics = buildCrmEventIcs(event);
    const safeName = event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48) || "crm-activity";

    return new NextResponse(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeName}.ics"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: any) {
    console.error("[CRM Calendar ICS] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to generate calendar file: " + err.message },
      { status: 500 }
    );
  }
}
