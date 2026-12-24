import { NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { ensureSocialTables } from "@/lib/social-db";
import { buildUtmUrl } from "@/lib/social-automation";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ tenantSlug: string; code: string }> }
) {
  const { tenantSlug: rawTenant, code: rawCode } = await params;
  const tenantSlug = (rawTenant || "").toLowerCase().trim();
  const code = (rawCode || "").trim();

  if (!tenantSlug || tenantSlug === "default" || !code) {
    return NextResponse.json(
      { success: false, error: "Invalid advocacy tracking link" },
      { status: 400 }
    );
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureSocialTables(sql, tenantSlug);

    const rows = await sql`
      SELECT
        s.id AS share_id,
        s.channel,
        s.tracking_code,
        k.id AS kit_id,
        k.target_url,
        k.utm_campaign
      FROM social_advocacy_shares s
      JOIN social_advocacy_kits k
        ON k.id = s.kit_id AND LOWER(k.tenant_slug) = LOWER(s.tenant_slug)
      WHERE LOWER(s.tenant_slug) = ${tenantSlug}
        AND s.tracking_code = ${code}
      LIMIT 1;
    `;

    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Tracking link not found" }, { status: 404 });
    }

    const row = rows[0];
    await sql`
      UPDATE social_advocacy_shares
      SET clicks_count = clicks_count + 1, updated_at = NOW()
      WHERE id = ${String(row.share_id)}
        AND LOWER(tenant_slug) = ${tenantSlug};
    `;

    const rawTarget = String(row.target_url || "").trim();
    const utmUrl = buildUtmUrl(rawTarget, {
      source: "employee_advocacy",
      medium: String(row.channel || "whatsapp_status"),
      campaign: String(row.utm_campaign || row.kit_id || "advocacy"),
      content: String(row.tracking_code),
    });

    const parsed = new URL(utmUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return NextResponse.json({ success: false, error: "Unsupported target URL" }, { status: 400 });
    }

    return NextResponse.redirect(parsed.toString(), 302);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Advocacy redirect failed" },
      { status: 500 }
    );
  }
}
