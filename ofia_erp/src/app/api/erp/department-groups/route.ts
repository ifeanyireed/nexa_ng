import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";

export const dynamic = "force-dynamic";

async function ensureDepartmentGroupsSchema(sql: any) {
  await sql`
    CREATE TABLE IF NOT EXISTS department_groups (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      name VARCHAR(191) NOT NULL,
      description TEXT DEFAULT '',
      color VARCHAR(32) DEFAULT '#1A56DB',
      head_name VARCHAR(255) DEFAULT '',
      sort_order INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(tenant_slug, name)
    );
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_dept_groups_tenant_created
    ON department_groups(LOWER(tenant_slug), created_at DESC);
  `;
  try {
    await sql`ALTER TABLE "Department" ADD COLUMN IF NOT EXISTS "departmentGroup" VARCHAR(191) DEFAULT '';`;
  } catch {
    // "Department" may not exist yet on fresh tenant
  }
}

export async function GET(request: NextRequest) {
  const tenantSlug = getValidatedTenantSlug(request);
  if (!tenantSlug) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureDepartmentGroupsSchema(sql);

    const groups = await sql`
      SELECT id, tenant_slug, name, description, color, head_name, sort_order, created_at
      FROM department_groups
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY sort_order ASC, name ASC;
    `;

    let depts: any[] = [];
    try {
      depts = await sql`
        SELECT code, name, COALESCE("departmentGroup", '') AS "departmentGroup"
        FROM "Department"
        WHERE LOWER("tenantSlug") = ${tenantSlug}
        ORDER BY name ASC;
      `;
    } catch {
      depts = [];
    }

    const enriched = groups.map((g: any) => {
      const members = depts.filter(
        (d: any) => String(d.departmentGroup || "").toLowerCase().trim() === String(g.name || "").toLowerCase().trim()
      );
      return {
        ...g,
        departmentCodes: members.map((m: any) => m.code),
        departments: members.map((m: any) => m.name),
      };
    });

    return NextResponse.json({ success: true, groups: enriched });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load department groups" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const tenantSlug = getValidatedTenantSlug(request, body);
  if (!tenantSlug) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  const name = String(body.name || "").trim();
  if (!name) {
    return NextResponse.json({ success: false, error: "Group name is required" }, { status: 400 });
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureDepartmentGroupsSchema(sql);

    const id = String(body.id || `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    const description = String(body.description || "").trim();
    const color = String(body.color || "#1A56DB").trim();
    const headName = String(body.headName || body.head_name || "").trim();
    const sortOrder = Number(body.sortOrder || 0);

    await sql`
      INSERT INTO department_groups (
        id, tenant_slug, name, description, color, head_name, sort_order, created_at, updated_at
      ) VALUES (
        ${id}, ${tenantSlug}, ${name}, ${description}, ${color}, ${headName}, ${sortOrder}, NOW(), NOW()
      )
      ON CONFLICT (tenant_slug, name) DO UPDATE SET
        description = EXCLUDED.description,
        color = EXCLUDED.color,
        head_name = EXCLUDED.head_name,
        sort_order = EXCLUDED.sort_order,
        updated_at = NOW();
    `;

    const departmentCodes: string[] = Array.isArray(body.departmentCodes) ? body.departmentCodes : [];
    if (body.replaceAssignments === true) {
      await sql`
        UPDATE "Department"
        SET "departmentGroup" = '', "updatedAt" = NOW()
        WHERE LOWER("departmentGroup") = ${name.toLowerCase()}
          AND LOWER("tenantSlug") = ${tenantSlug};
      `;
    }
    for (const code of departmentCodes) {
      await sql`
        UPDATE "Department"
        SET "departmentGroup" = ${name}, "updatedAt" = NOW()
        WHERE code = ${String(code)}
          AND LOWER("tenantSlug") = ${tenantSlug};
      `;
    }

    return NextResponse.json({ success: true, id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save department group" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const tenantSlug = getValidatedTenantSlug(request, body);
  if (!tenantSlug) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  const id = String(body.id || "").trim();
  const name = String(body.name || "").trim();
  if (!id || !name) {
    return NextResponse.json({ success: false, error: "id and name are required" }, { status: 400 });
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureDepartmentGroupsSchema(sql);

    const existing = await sql`
      SELECT name FROM department_groups WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
    `;
    const oldName = existing[0]?.name || name;

    await sql`
      UPDATE department_groups
      SET name = ${name},
          description = ${String(body.description || "").trim()},
          color = ${String(body.color || "#1A56DB").trim()},
          head_name = ${String(body.headName || body.head_name || "").trim()},
          updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;

    // Reassign department members cleanly
    try {
      await sql`
        UPDATE "Department"
        SET "departmentGroup" = '', "updatedAt" = NOW()
        WHERE (LOWER("departmentGroup") = ${oldName.toLowerCase()} OR LOWER("departmentGroup") = ${name.toLowerCase()})
          AND LOWER("tenantSlug") = ${tenantSlug};
      `;

      const departmentCodes: string[] = Array.isArray(body.departmentCodes) ? body.departmentCodes : [];
      for (const code of departmentCodes) {
        await sql`
          UPDATE "Department"
          SET "departmentGroup" = ${name}, "updatedAt" = NOW()
          WHERE code = ${String(code)}
            AND LOWER("tenantSlug") = ${tenantSlug};
        `;
      }
    } catch {
      // Ignore if "Department" table not initialized yet
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update department group" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const tenantSlug = getValidatedTenantSlug(request);
  if (!tenantSlug) {
    return NextResponse.json(
      { success: false, error: "tenant parameter is required for multi-tenant isolation" },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(request.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json({ success: false, error: "id parameter is required" }, { status: 400 });
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureDepartmentGroupsSchema(sql);

    const existing = await sql`
      SELECT name FROM department_groups WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id} LIMIT 1;
    `;
    const groupName = existing[0]?.name;

    await sql`
      DELETE FROM department_groups WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;

    if (groupName) {
      try {
        await sql`
          UPDATE "Department"
          SET "departmentGroup" = '', "updatedAt" = NOW()
          WHERE LOWER("departmentGroup") = ${String(groupName).toLowerCase()}
            AND LOWER("tenantSlug") = ${tenantSlug};
        `;
      } catch {}
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete department group" },
      { status: 500 }
    );
  }
}
