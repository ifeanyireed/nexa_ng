import { NextResponse } from "next/server";
import {
  recordAccountingAudit,
  resolveAccountingTenant,
} from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveAccountingTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const url = new URL(request.url);
    const companyId = url.searchParams.get("companyId") || "default";

    const accounts = await sql`
      SELECT id, company_id, code, name, account_type, normal_balance, parent_code, opening_balance, is_active, created_at
      FROM accounting_coa
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND company_id = ${companyId}
      ORDER BY code ASC;
    `;

    const postedTotals = await sql`
      SELECT
        jl.account_code,
        jl.account_name,
        COALESCE(SUM(jl.base_debit), 0) AS total_debit,
        COALESCE(SUM(jl.base_credit), 0) AS total_credit
      FROM accounting_journal_lines jl
      INNER JOIN accounting_journals j ON j.id = jl.journal_id
      WHERE LOWER(jl.tenant_slug) = ${tenantSlug}
        AND LOWER(j.tenant_slug) = ${tenantSlug}
        AND j.company_id = ${companyId}
        AND j.status = 'Posted'
      GROUP BY jl.account_code, jl.account_name;
    `;

    const totalsByCode = new Map<string, { debit: number; credit: number }>();
    for (const row of postedTotals) {
      const code =
        (row.account_code || "").trim() ||
        ((row.account_name || "").match(/^([A-Za-z0-9_-]+)\s*-/)?.[1] || "");
      if (!code) continue;
      const existing = totalsByCode.get(code) || { debit: 0, credit: 0 };
      existing.debit += Number(row.total_debit || 0);
      existing.credit += Number(row.total_credit || 0);
      totalsByCode.set(code, existing);
    }

    const enriched = accounts.map((a: any) => {
      const posted = totalsByCode.get(a.code) || { debit: 0, credit: 0 };
      const opening = Number(a.opening_balance || 0);
      const isDebit = a.normal_balance === "Debit";
      const net = isDebit
        ? opening + posted.debit - posted.credit
        : opening + posted.credit - posted.debit;
      return {
        id: a.id,
        companyId: a.company_id,
        code: a.code,
        name: a.name,
        type: a.account_type,
        normalBalance: a.normal_balance,
        isDebit,
        parentCode: a.parent_code || "",
        openingBalance: opening,
        debit: posted.debit,
        credit: posted.credit,
        closingBalance: net,
        status: a.is_active ? "Active" : "Inactive",
      };
    });

    return NextResponse.json({ success: true, accounts: enriched });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load Chart of Accounts" },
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
    const code = String(body.code || "").trim();
    const name = String(body.name || "").trim();
    const accountType = String(body.type || body.accountType || "Assets").trim();
    const normalBalance =
      body.normalBalance || (body.isDebit === false || body.isDebit === "false" ? "Credit" : "Debit");
    const openingBalance = Number(body.openingBalance ?? body.baseVal ?? 0) || 0;
    const companyId = String(body.companyId || "default");
    const actorName = String(body.actorName || "Accountant");

    if (!code || !name) {
      return NextResponse.json(
        { success: false, error: "Account code and name are required" },
        { status: 400 }
      );
    }

    const existing = await sql`
      SELECT id FROM accounting_coa
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND company_id = ${companyId}
        AND code = ${code}
      LIMIT 1;
    `;
    if (existing.length > 0) {
      return NextResponse.json(
        { success: false, error: `Account code ${code} already exists` },
        { status: 409 }
      );
    }

    const id = `coa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await sql`
      INSERT INTO accounting_coa (
        id, tenant_slug, company_id, code, name, account_type, normal_balance, parent_code, opening_balance
      ) VALUES (
        ${id}, ${tenantSlug}, ${companyId}, ${code}, ${name}, ${accountType}, ${normalBalance}, ${String(body.parentCode || "")}, ${openingBalance}
      );
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId,
      actorName,
      action: `Created COA Account (${code} - ${name})`,
      section: "Chart of Accounts",
      entityId: id,
      details: `Type: ${accountType}, Normal: ${normalBalance}, Opening: ${openingBalance}`,
    });

    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create account" },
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
    const code = String(body.code || "").trim();
    const companyId = String(body.companyId || "default");
    const actorName = String(body.actorName || "Accountant");

    if (!code) {
      return NextResponse.json(
        { success: false, error: "Account code is required" },
        { status: 400 }
      );
    }

    const name = String(body.name || "").trim();
    const accountType = String(body.type || body.accountType || "Assets").trim();
    const normalBalance =
      body.normalBalance || (body.isDebit === false || body.isDebit === "false" ? "Credit" : "Debit");
    const openingBalance = Number(body.openingBalance ?? body.baseVal ?? 0) || 0;

    await sql`
      UPDATE accounting_coa
      SET name = ${name},
          account_type = ${accountType},
          normal_balance = ${normalBalance},
          opening_balance = ${openingBalance},
          updated_at = NOW()
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND company_id = ${companyId}
        AND code = ${code};
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId,
      actorName,
      action: `Updated COA Account (${code} - ${name})`,
      section: "Chart of Accounts",
      entityId: code,
      details: `Type: ${accountType}, Normal: ${normalBalance}`,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update account" },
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
    const code = (url.searchParams.get("code") || "").trim();
    const companyId = url.searchParams.get("companyId") || "default";
    const actorName = url.searchParams.get("actorName") || "Accountant";

    if (!code) {
      return NextResponse.json(
        { success: false, error: "code query parameter is required" },
        { status: 400 }
      );
    }

    const used = await sql`
      SELECT jl.id
      FROM accounting_journal_lines jl
      INNER JOIN accounting_journals j ON j.id = jl.journal_id
      WHERE LOWER(jl.tenant_slug) = ${tenantSlug}
        AND LOWER(j.tenant_slug) = ${tenantSlug}
        AND j.status = 'Posted'
        AND (jl.account_code = ${code} OR jl.account_name LIKE ${code + " - %"})
      LIMIT 1;
    `;
    if (used.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Protected account: cannot delete an account referenced by posted journal entries.",
        },
        { status: 409 }
      );
    }

    await sql`
      DELETE FROM accounting_coa
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND company_id = ${companyId}
        AND code = ${code};
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId,
      actorName,
      action: `Deleted COA Account (${code})`,
      section: "Chart of Accounts",
      entityId: code,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete account" },
      { status: 500 }
    );
  }
}
