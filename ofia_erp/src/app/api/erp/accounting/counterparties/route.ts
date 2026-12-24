import { NextResponse } from "next/server";
import {
  recordAccountingAudit,
  resolveAccountingCompany,
  resolveAccountingTenant,
} from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAccountingTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const compCtx = await resolveAccountingCompany(request, sql, tenantSlug);
    if (!compCtx.ok) return compCtx.response;
    const { companyId, isConsolidated } = compCtx;

    const url = new URL(request.url);
    const kind = url.searchParams.get("kind");
    const rows = isConsolidated
      ? kind
        ? await sql`
            SELECT * FROM accounting_counterparties
            WHERE LOWER(tenant_slug) = ${tenantSlug} AND kind = ${kind}
            ORDER BY created_at DESC;
          `
        : await sql`
            SELECT * FROM accounting_counterparties
            WHERE LOWER(tenant_slug) = ${tenantSlug}
            ORDER BY created_at DESC;
          `
      : kind
      ? await sql`
          SELECT * FROM accounting_counterparties
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${companyId} AND kind = ${kind}
          ORDER BY created_at DESC;
        `
      : await sql`
          SELECT * FROM accounting_counterparties
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${companyId}
          ORDER BY created_at DESC;
        `;

    return NextResponse.json({
      success: true,
      counterparties: rows.map((r: any) => ({
        id: r.id,
        companyId: r.company_id,
        kind: r.kind,
        name: r.name,
        subName: r.sub_name,
        email: r.email,
        phone: r.phone,
        category: r.category,
        companyName: r.company_name,
        website: r.website,
        vat: r.vat,
        status: r.status,
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load counterparties" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAccountingTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const compCtx = await resolveAccountingCompany(request, sql, tenantSlug, body, {
      requireSpecificCompany: true,
    });
    if (!compCtx.ok) return compCtx.response;
    const { companyId } = compCtx;

    const id = `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const kind = String(body.kind || "client");
    const actorName = String(body.actorName || "Accountant");
    await sql`
      INSERT INTO accounting_counterparties (
        id, tenant_slug, company_id, kind, name, sub_name, email, phone, category, company_name, website, vat, status
      ) VALUES (
        ${id}, ${tenantSlug}, ${companyId}, ${kind}, ${String(body.name || "").trim()},
        ${String(body.subName || "")}, ${String(body.email || "")},
        ${String(body.phone || "")}, ${String(body.category || "")},
        ${String(body.companyName || "")}, ${String(body.website || "")},
        ${String(body.vat || "")}, 'Active'
      );
    `;
    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId,
      actorName,
      action: `Created ${kind} (${body.name})`,
      section: kind === "vendor" ? "Vendors" : "Clients",
      entityId: id,
    });
    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create counterparty" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAccountingTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });
    }
    await sql`
      UPDATE accounting_counterparties
      SET name = ${String(body.name || "").trim()},
          sub_name = ${String(body.subName || "")},
          email = ${String(body.email || "")},
          phone = ${String(body.phone || "")},
          category = ${String(body.category || "")},
          company_name = ${String(body.companyName || "")},
          website = ${String(body.website || "")},
          vat = ${String(body.vat || "")},
          status = ${String(body.status || "Active")},
          updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update counterparty" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const ctx = await resolveAccountingTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const url = new URL(request.url);
    const id = (url.searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });
    }
    await sql`DELETE FROM accounting_counterparties WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete counterparty" },
      { status: 500 }
    );
  }
}
