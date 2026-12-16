import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";

export const dynamic = "force-dynamic";

async function ensureDepartmentSchema(sql: any) {
  await sql`
    CREATE TABLE IF NOT EXISTS "Department" (
      code VARCHAR(191) NOT NULL,
      name VARCHAR(255) NOT NULL,
      head VARCHAR(255) DEFAULT '',
      "headCount" INT DEFAULT 0,
      budget VARCHAR(128) DEFAULT '',
      "costCenter" VARCHAR(128) DEFAULT '',
      "departmentGroup" VARCHAR(191) DEFAULT '',
      "tenantSlug" VARCHAR(191) NOT NULL DEFAULT '',
      "accessiblePages" JSONB DEFAULT '[]'::jsonb,
      "accessibleTabs" JSONB DEFAULT '{}'::jsonb,
      "createdAt" TIMESTAMPTZ DEFAULT NOW(),
      "updatedAt" TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (code, "tenantSlug")
    );
  `;
  await sql`ALTER TABLE "Department" ADD COLUMN IF NOT EXISTS "departmentGroup" VARCHAR(191) DEFAULT '';`;
  await sql`ALTER TABLE "Department" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ DEFAULT NOW();`;
  await sql`ALTER TABLE "Department" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMPTZ DEFAULT NOW();`;
}

export async function GET(request: NextRequest) {
  const tenantSlug = getValidatedTenantSlug(request);
  if (!tenantSlug || tenantSlug === "default") {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureDepartmentSchema(sql);

    const rows = await sql`
      SELECT
        code,
        name,
        COALESCE(head, '') AS head,
        COALESCE("headCount", 0) AS "headCount",
        COALESCE(budget, '') AS budget,
        COALESCE("costCenter", '') AS "costCenter",
        COALESCE("departmentGroup", '') AS "departmentGroup",
        COALESCE("tenantSlug", '') AS "tenantSlug"
      FROM "Department"
      WHERE LOWER("tenantSlug") = ${tenantSlug}
      ORDER BY name ASC;
    `;

    return NextResponse.json(
      rows.map((d: any) => ({
        code: d.code,
        name: d.name,
        head: d.head,
        headCount: Number(d.headCount || 0),
        budget: d.budget,
        costCenter: d.costCenter,
        departmentGroup: d.departmentGroup || "",
        tenantSlug: d.tenantSlug || tenantSlug,
      }))
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load departments" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const tenantSlug = getValidatedTenantSlug(request, body);
  if (!tenantSlug || tenantSlug === "default") {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  const code = String(body.code || "").toUpperCase().trim();
  const name = String(body.name || "").trim();
  if (!code || !name) {
    return NextResponse.json(
      { success: false, error: "code and name are required" },
      { status: 400 }
    );
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureDepartmentSchema(sql);

    const head = String(body.head || "Pending Appointment").trim();
    const headCount = Number(body.headCount || 1);
    const budget = String(body.budget || "₦10,000,000").trim();
    const costCenter = String(body.costCenter || "").trim();
    const departmentGroup = String(body.departmentGroup || "").trim();

    const existing = await sql`
      SELECT code FROM "Department"
      WHERE code = ${code}
        AND LOWER("tenantSlug") = ${tenantSlug}
      LIMIT 1;
    `;

    if (existing.length > 0) {
      await sql`
        UPDATE "Department"
        SET name = ${name},
            head = ${head},
            "headCount" = ${headCount},
            budget = ${budget},
            "costCenter" = ${costCenter},
            "departmentGroup" = ${departmentGroup},
            "updatedAt" = NOW()
        WHERE code = ${code}
          AND LOWER("tenantSlug") = ${tenantSlug};
      `;
    } else {
      await sql`
        INSERT INTO "Department" (
          code, name, head, "headCount", budget, "costCenter", "departmentGroup", "tenantSlug", "createdAt", "updatedAt"
        ) VALUES (
          ${code}, ${name}, ${head}, ${headCount}, ${budget}, ${costCenter}, ${departmentGroup}, ${tenantSlug}, NOW(), NOW()
        );
      `;
    }

    return NextResponse.json({
      success: true,
      department: { code, name, head, headCount, budget, costCenter, departmentGroup, tenantSlug },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save department" },
      { status: 500 }
    );
  }
}

export const PUT = POST;

export async function DELETE(request: NextRequest) {
  const tenantSlug = getValidatedTenantSlug(request);
  if (!tenantSlug || tenantSlug === "default") {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(request.url);
  const code = (searchParams.get("code") || "").trim();
  if (!code) {
    return NextResponse.json({ success: false, error: "code parameter is required" }, { status: 400 });
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureDepartmentSchema(sql);

    await sql`
      DELETE FROM "Department"
      WHERE code = ${code}
        AND LOWER("tenantSlug") = ${tenantSlug};
    `;

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete department" },
      { status: 500 }
    );
  }
}
