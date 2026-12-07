import { NextRequest, NextResponse } from "next/server";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import {
  ensureHrCalendarTables,
  resolveHrActor,
  isHrOrAdmin,
  recordHrAuditLog,
  requireStrictTenantSlug,
} from "@/lib/hr-calendar-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const tenantSlug = requireStrictTenantSlug(request);
    if (!tenantSlug) {
      return NextResponse.json({ success: false, error: "tenant parameter is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureHrCalendarTables(sql, tenantSlug);

    const categories = await sql`
      SELECT * FROM hr_calendar_categories
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_active = TRUE
      ORDER BY label ASC;
    `;
    const tags = await sql`
      SELECT * FROM hr_calendar_tags
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND is_active = TRUE
      ORDER BY name ASC;
    `;

    return NextResponse.json({
      success: true,
      categories: categories.map((c: any) => ({
        id: c.id,
        key: c.key,
        label: c.label,
        color: c.color,
      })),
      tags: tags.map((t: any) => ({
        id: t.id,
        name: t.name,
        color: t.color,
      })),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const tenantSlug = requireStrictTenantSlug(request, body);
    if (!tenantSlug) {
      return NextResponse.json({ success: false, error: "tenant parameter is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureHrCalendarTables(sql, tenantSlug);
    const actor = await resolveHrActor(request, sql, tenantSlug, body);

    if (!isHrOrAdmin(actor.role)) {
      return NextResponse.json({ success: false, error: "Forbidden: Only HR or Admin can configure categories and tags" }, { status: 403 });
    }

    if (body.action === "save_category") {
      const label = (body.label || "").trim();
      const key = (body.key || label).toLowerCase().trim().replace(/[^a-z0-9]+/g, "_");
      const color = (body.color || "#2563EB").trim();
      if (!label || !key) {
        return NextResponse.json({ success: false, error: "Category label is required" }, { status: 400 });
      }
      const id = body.id || `HCAT-${tenantSlug}-${key}`;
      await sql`
        INSERT INTO hr_calendar_categories (id, tenant_slug, key, label, color, is_active)
        VALUES (${id}, ${tenantSlug}, ${key}, ${label}, ${color}, TRUE)
        ON CONFLICT (tenant_slug, key) DO UPDATE SET
          label = EXCLUDED.label,
          color = EXCLUDED.color,
          is_active = TRUE;
      `;
      await recordHrAuditLog(sql, tenantSlug, actor, "HR_CALENDAR_CATEGORY_SAVED", "hr_calendar_categories", id, `${label} (${color})`);
      return NextResponse.json({ success: true, category: { id, key, label, color } }, { status: 201 });
    }

    if (body.action === "save_tag") {
      const name = (body.name || "").trim();
      const color = (body.color || "#7C3AED").trim();
      if (!name) {
        return NextResponse.json({ success: false, error: "Tag name is required" }, { status: 400 });
      }
      const id = body.id || `HTAG-${tenantSlug}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      await sql`
        INSERT INTO hr_calendar_tags (id, tenant_slug, name, color, is_active)
        VALUES (${id}, ${tenantSlug}, ${name}, ${color}, TRUE)
        ON CONFLICT (tenant_slug, name) DO UPDATE SET
          color = EXCLUDED.color,
          is_active = TRUE;
      `;
      await recordHrAuditLog(sql, tenantSlug, actor, "HR_CALENDAR_TAG_SAVED", "hr_calendar_tags", id, `${name} (${color})`);
      return NextResponse.json({ success: true, tag: { id, name, color } }, { status: 201 });
    }

    return NextResponse.json({ success: false, error: "Unsupported action (save_category|save_tag)" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const tenantSlug = requireStrictTenantSlug(request);
    if (!tenantSlug) {
      return NextResponse.json({ success: false, error: "tenant parameter is required" }, { status: 400 });
    }

    const sql = await getTenantSql(tenantSlug);
    await ensureHrCalendarTables(sql, tenantSlug);
    const actor = await resolveHrActor(request, sql, tenantSlug);

    if (!isHrOrAdmin(actor.role)) {
      return NextResponse.json({ success: false, error: "Forbidden: HR or Admin required" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const id = searchParams.get("id");
    if (!id || !["category", "tag"].includes(type || "")) {
      return NextResponse.json({ success: false, error: "type (category|tag) and id are required" }, { status: 400 });
    }

    if (type === "category") {
      await sql`DELETE FROM hr_calendar_categories WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug};`;
    } else {
      await sql`DELETE FROM hr_calendar_tags WHERE id = ${id} AND LOWER(tenant_slug) = ${tenantSlug};`;
    }

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
