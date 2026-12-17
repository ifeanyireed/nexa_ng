import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { MASTER_REGISTRY_URL } from "@/lib/tenant-db-resolver";
import { cleanDomainInput, isCustomDomain } from "@/lib/domain-utils";

export const dynamic = "force-dynamic";

function extractCandidateSlug(clean: string): string {
  const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "ofia.ng")
    .toLowerCase()
    .trim()
    .replace(/^erp\./, "");

  const suffixes = [`.${rootDomain}`, ".ofia.ng", ".ofia.shop", ".localhost"];
  for (const suffix of suffixes) {
    if (clean.endsWith(suffix)) {
      return clean.slice(0, -suffix.length).split(".")[0];
    }
  }
  return clean;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawInput =
      searchParams.get("domain") ||
      searchParams.get("slug") ||
      searchParams.get("tenant") ||
      request.headers.get("x-tenant-custom-domain") ||
      request.headers.get("x-tenant-slug") ||
      request.headers.get("x-forwarded-host") ||
      request.headers.get("host") ||
      "";

    const clean = cleanDomainInput(rawInput);
    if (!clean) {
      return NextResponse.json(
        { success: false, error: "domain or slug parameter is required" },
        { status: 400 }
      );
    }

    if (!MASTER_REGISTRY_URL) {
      return NextResponse.json(
        { success: false, error: "Registry database is not configured" },
        { status: 503 }
      );
    }

    const stripped = clean.replace(/^www\./, "");
    const wwwVariant = `www.${stripped}`;
    const slugCandidate = extractCandidateSlug(clean);

    const sql = neon(MASTER_REGISTRY_URL);
    const rows = await sql`
      SELECT
        id,
        name,
        slug,
        domain,
        owner_name,
        owner_email,
        plan_tier,
        status,
        vertical,
        logo,
        login_image,
        hero_title,
        hero_subtitle,
        erp_modules,
        shop_sub_modules
      FROM platform_tenants
      WHERE LOWER(slug) = ${slugCandidate}
         OR REPLACE(LOWER(slug), '-', '') = REPLACE(${slugCandidate}, '-', '')
         OR LOWER(domain) = ${clean}
         OR LOWER(domain) = ${stripped}
         OR LOWER(domain) = ${wwwVariant}
         OR REPLACE(REPLACE(LOWER(domain), 'https://', ''), 'http://', '') = ${stripped}
      LIMIT 1;
    `;

    if (!rows || rows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Tenant not found" },
        { status: 404 }
      );
    }

    const row = rows[0];
    return NextResponse.json({
      success: true,
      tenant: {
        id: row.id,
        name: row.name,
        slug: row.slug,
        domain: row.domain || `${row.slug}.ofia.ng`,
        isCustomDomain: isCustomDomain(row.domain),
        ownerName: row.owner_name || "",
        ownerEmail: row.owner_email || "",
        planTier: row.plan_tier || "GROWTH",
        status: row.status || "Active",
        vertical: row.vertical || "retail",
        logo: row.logo || "",
        favicon: row.logo || "",
        loginImage: row.login_image || "",
        heroTitle: row.hero_title || "",
        heroSubtitle: row.hero_subtitle || "",
        erpModules: row.erp_modules || {},
        shopSubModules: row.shop_sub_modules || {},
      },
    });
  } catch (err: any) {
    console.error("[Tenant Resolve API] Error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to resolve tenant: " + err.message },
      { status: 500 }
    );
  }
}
