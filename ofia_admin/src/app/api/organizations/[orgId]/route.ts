import { NextResponse } from "next/server";
import { MASTER_CONNECTION_STRING, invalidateTenantDbCache } from "@/lib/tenant-db-resolver";
import { neon } from "@neondatabase/serverless";

export const dynamic = "force-dynamic";

const rawUserUrl =
  process.env.USER_SERVICE_URL ||
  process.env.NEXT_PUBLIC_USERS_API ||
  process.env.NEXT_PUBLIC_USER_SERVICE_URL ||
  "https://ofia-user-service.onrender.com";
const cleanUserUrl = rawUserUrl.replace(/\/+$/, "");
const USER_BASE = cleanUserUrl.endsWith("/api/v1") ? cleanUserUrl : `${cleanUserUrl}/api/v1`;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ orgId: string }> }
) {
  const { orgId } = await params;
  const rawOrg = (orgId || "").trim();

  if (!rawOrg) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(`${USER_BASE}/organizations/${encodeURIComponent(rawOrg)}`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        ...(request.headers.get("authorization") ? { authorization: request.headers.get("authorization")! } : {}),
        "x-tenant-slug": rawOrg.toLowerCase(),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const data = await res.json().catch(() => null);
    return NextResponse.json(data, { status: res.status });
  } catch (err: any) {
    return NextResponse.json(
      { error: "User microservice connection error: " + err.message },
      { status: 502 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ orgId: string }> }
) {
  const { orgId } = await params;
  const rawOrg = (orgId || "").trim();

  if (!rawOrg) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }
  try {
    const rawBody = await request.text();
    let forwardedBody = rawBody;

    // 1. Persist database/cloudinary URLs exclusively in Master platform_tenants (single source of truth)
    try {
      const parsed = JSON.parse(rawBody);
      const sql = neon(MASTER_CONNECTION_STRING);
      const dbUrl = (parsed.database_url || parsed.databaseUrl || "").trim();
      const cloudinaryUrl = (parsed.cloudinary_url || parsed.cloudinaryUrl || "").trim();
      const dbMode = "DEDICATED";
      const isCustom = true;

      const [updated] = await sql`
        UPDATE platform_tenants
        SET database_url = CASE WHEN ${Boolean(dbUrl)} THEN ${dbUrl} ELSE database_url END,
            cloudinary_url = CASE WHEN ${Boolean(cloudinaryUrl)} THEN ${cloudinaryUrl} ELSE cloudinary_url END,
            db_mode = ${dbMode},
            is_custom_db = ${isCustom},
            is_custom_storage = CASE WHEN ${Boolean(cloudinaryUrl)} THEN true ELSE is_custom_storage END,
            name = COALESCE(${parsed.name ?? null}, name),
            updated_at = NOW()
        WHERE id = ${rawOrg} OR LOWER(slug) = ${rawOrg.toLowerCase()}
        RETURNING slug;
      `;

      if (updated?.slug) {
        invalidateTenantDbCache(updated.slug);
      }

      // Strip infrastructure credentials before forwarding org profile updates to service_users
      delete parsed.database_url;
      delete parsed.databaseUrl;
      delete parsed.cloudinary_url;
      delete parsed.cloudinaryUrl;
      forwardedBody = JSON.stringify(parsed);
    } catch {}

    // 2. Forward org profile fields (without credentials) to service_users
    const res = await fetch(`${USER_BASE}/organizations/${encodeURIComponent(orgId)}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...(request.headers.get("authorization") ? { authorization: request.headers.get("authorization")! } : {}),
      },
      body: forwardedBody,
      signal: AbortSignal.timeout(10000),
    });

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (err: any) {
    return NextResponse.json(
      { error: "User microservice connection error: " + err.message },
      { status: 502 }
    );
  }
}
