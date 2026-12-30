import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { MASTER_CONNECTION_STRING, getTenantSql } from "@/lib/tenant-db-resolver";
import { requireStrictCrmTenantSlug } from "@/lib/crm-calendar-db";
import { dispatchBlastEmails } from "@/lib/crm-blast-dispatcher";

export const dynamic = "force-dynamic";

interface TenantBlastRunResult {
  dispatched: number;
  resumed: number;
  blastIds: string[];
}

async function processTenantDueBlasts(tenantSlug: string): Promise<TenantBlastRunResult> {
  const cleanSlug = tenantSlug.toLowerCase().trim();
  const sql = await getTenantSql(cleanSlug);

  let dueBlasts: any[] = [];
  let activeBlasts: any[] = [];

  try {
    dueBlasts = await sql`
      SELECT id FROM crm_email_blasts
      WHERE LOWER(tenant_slug) = ${cleanSlug}
        AND status = 'SCHEDULED'
        AND scheduled_at <= NOW();
    `;

    // Also resume any active SENDING blasts that stalled
    activeBlasts = await sql`
      SELECT id FROM crm_email_blasts
      WHERE LOWER(tenant_slug) = ${cleanSlug}
        AND status = 'SENDING'
        AND updated_at <= NOW() - INTERVAL '30 seconds';
    `;
  } catch {
    // Tenant database may not have crm_email_blasts provisioned yet
    return { dispatched: 0, resumed: 0, blastIds: [] };
  }

  for (const b of dueBlasts) {
    dispatchBlastEmails(cleanSlug, b.id).catch((err) =>
      console.error(`[CRM Cron Blasts] Error dispatching scheduled blast ${b.id} (${cleanSlug}):`, err)
    );
  }

  for (const b of activeBlasts) {
    dispatchBlastEmails(cleanSlug, b.id).catch((err) =>
      console.error(`[CRM Cron Blasts] Error resuming stalled blast ${b.id} (${cleanSlug}):`, err)
    );
  }

  return {
    dispatched: dueBlasts.length,
    resumed: activeBlasts.length,
    blastIds: [...dueBlasts.map((b: any) => String(b.id)), ...activeBlasts.map((b: any) => String(b.id))],
  };
}

async function runBlastsCron(request: NextRequest) {
  let body: any = {};
  if (request.method === "POST") {
    body = await request.json().catch(() => ({}));
  }

  const url = new URL(request.url);
  const runAll = url.searchParams.get("all") === "true" || body?.all === true;

  // All-tenant sweep mode (protected by CRON_SECRET)
  if (runAll) {
    const cronSecret = (process.env.CRON_SECRET || "").trim();
    if (!cronSecret) {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json(
          { success: false, error: "CRON_SECRET is not configured on the server." },
          { status: 503 }
        );
      }
    } else {
      const authHeader = request.headers.get("authorization") || "";
      if (authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
      }
    }

    if (!MASTER_CONNECTION_STRING) {
      return NextResponse.json(
        { success: false, error: "Master tenant registry database is not configured." },
        { status: 500 }
      );
    }

    try {
      const masterSql = neon(MASTER_CONNECTION_STRING);
      const rows = await masterSql`
        SELECT slug
        FROM platform_tenants
        WHERE COALESCE(TRIM(database_url), '') <> ''
          AND (erp_modules IS NULL OR (erp_modules->>'crm') IS DISTINCT FROM 'false');
      `;
      const tenantSlugs = rows
        .map((r: any) => String(r.slug || "").toLowerCase().trim())
        .filter(Boolean);

      let dispatched = 0;
      let resumed = 0;
      const blastIds: string[] = [];
      const errors: { tenantSlug: string; error: string }[] = [];

      for (const slug of tenantSlugs) {
        try {
          const res = await processTenantDueBlasts(slug);
          dispatched += res.dispatched;
          resumed += res.resumed;
          blastIds.push(...res.blastIds);
        } catch (err: any) {
          if (errors.length < 20) {
            errors.push({
              tenantSlug: slug,
              error: err?.message || "Failed to sweep tenant email blasts",
            });
          }
        }
      }

      return NextResponse.json({
        success: true,
        mode: "all_tenants",
        tenantsScanned: tenantSlugs.length,
        dispatched,
        resumed,
        blastIds,
        errors,
      });
    } catch (err: any) {
      console.error("[CRM Cron Blasts All-Tenant] Error:", err);
      return NextResponse.json(
        { success: false, error: "All-tenant blast sweep failed: " + err.message },
        { status: 500 }
      );
    }
  }

  // Single-tenant mode (fails fast when tenant context is missing)
  try {
    const tenantSlug = requireStrictCrmTenantSlug(request, body);
    if (!tenantSlug) {
      return NextResponse.json(
        { success: false, error: "tenant parameter is required for multi-tenant isolation" },
        { status: 400 }
      );
    }

    const res = await processTenantDueBlasts(tenantSlug);
    return NextResponse.json({
      success: true,
      dispatched: res.dispatched,
      resumed: res.resumed,
      blastIds: res.blastIds,
    });
  } catch (err: any) {
    console.error("[CRM Cron Blasts] Error:", err);
    return NextResponse.json(
      { success: false, error: "Cron blast execution error: " + err.message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  return runBlastsCron(request);
}

export async function GET(request: NextRequest) {
  return runBlastsCron(request);
}
