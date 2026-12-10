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
    const rows = await sql`
      SELECT *
      FROM accounting_bank_accounts
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY created_at DESC;
    `;
    return NextResponse.json({
      success: true,
      accounts: rows.map((r: any) => ({
        id: r.id,
        bankName: r.bank_name,
        accountNumber: r.account_number,
        holderName: r.holder_name,
        accountType: r.account_type,
        chartAccount: r.chart_account,
        currency: r.currency,
        balance: Number(r.opening_balance || 0),
        status: r.status,
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load bank accounts" },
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
    const bankName = String(body.bankName || "").trim();
    const chartAccount = String(body.chartAccount || "").trim();
    if (!bankName || !chartAccount) {
      return NextResponse.json(
        { success: false, error: "bankName and chartAccount are required" },
        { status: 400 }
      );
    }

    const id = `bank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const balance = Number(body.balance || 0) || 0;
    const actorName = String(body.actorName || "Accountant");

    await sql`
      INSERT INTO accounting_bank_accounts (
        id, tenant_slug, company_id, bank_name, account_number, holder_name,
        account_type, chart_account, currency, opening_balance, status
      ) VALUES (
        ${id}, ${tenantSlug}, ${String(body.companyId || "default")},
        ${bankName}, ${String(body.accountNumber || "")}, ${String(body.holderName || "")},
        ${String(body.accountType || "Bank")}, ${chartAccount},
        ${String(body.currency || "NGN")}, ${balance}, 'Active'
      );
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      actorName,
      action: `Added Bank Account (${bankName})`,
      section: "Bank Accounts",
      entityId: id,
      details: `Linked CoA: ${chartAccount}, Opening Balance: ${balance}`,
    });

    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create bank account" },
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
    const actorName = url.searchParams.get("actorName") || "Accountant";
    if (!id) {
      return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });
    }

    await sql`
      DELETE FROM accounting_bank_accounts
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      actorName,
      action: `Removed Bank Account (${id})`,
      section: "Bank Accounts",
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete bank account" },
      { status: 500 }
    );
  }
}
