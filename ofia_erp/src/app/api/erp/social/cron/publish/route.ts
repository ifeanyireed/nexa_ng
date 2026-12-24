import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { MASTER_CONNECTION_STRING, getTenantSql } from "@/lib/tenant-db-resolver";
import { ensureSocialTables } from "@/lib/social-db";
import { publishSocialPost } from "@/lib/social-publisher";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  if (!cronSecret) {
    return NextResponse.json(
      { success: false, error: "CRON_SECRET is not configured on the server." },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const targetTenant = (url.searchParams.get("tenant") || "").toLowerCase().trim();

  let tenantSlugs: string[] = [];
  if (targetTenant) {
    tenantSlugs = [targetTenant];
  } else if (MASTER_CONNECTION_STRING) {
    const masterSql = neon(MASTER_CONNECTION_STRING);
    const rows = await masterSql`
      SELECT slug
      FROM platform_tenants
      WHERE (erp_modules->>'social') = 'true';
    `;
    tenantSlugs = rows.map((r: any) => String(r.slug).toLowerCase().trim()).filter(Boolean);
  }

  let processed = 0;
  let published = 0;
  let pausedOutOfStock = 0;
  let failed = 0;
  let skippedLocked = 0;

  for (const tenantSlug of tenantSlugs) {
    try {
      const sql = await getTenantSql(tenantSlug);
      await ensureSocialTables(sql, tenantSlug);

      const duePosts = await sql`
        SELECT id
        FROM social_posts
        WHERE LOWER(tenant_slug) = ${tenantSlug}
          AND status = 'scheduled'
          AND scheduled_at IS NOT NULL
          AND scheduled_at <= NOW()
          AND retry_count < 3
        ORDER BY scheduled_at ASC
        LIMIT 25;
      `;

      for (const p of duePosts || []) {
        processed++;
        const res = await publishSocialPost(sql, tenantSlug, String(p.id));
        if (res.skipped && res.reason === "already_locked") {
          skippedLocked++;
        } else if (res.pausedOutOfStock) {
          pausedOutOfStock++;
        } else if (res.published) {
          published++;
        } else {
          failed++;
        }
      }
    } catch {
      failed++;
    }
  }

  return NextResponse.json({
    success: true,
    tenantsScanned: tenantSlugs.length,
    processed,
    published,
    pausedOutOfStock,
    failed,
    skippedLocked,
  });
}
