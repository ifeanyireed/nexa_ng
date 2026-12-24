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

    const [profiles, assets] = isConsolidated
      ? await Promise.all([
          sql`
            SELECT * FROM accounting_asset_profiles
            WHERE LOWER(tenant_slug) = ${tenantSlug}
            ORDER BY created_at DESC;
          `,
          sql`
            SELECT * FROM accounting_fixed_assets
            WHERE LOWER(tenant_slug) = ${tenantSlug}
            ORDER BY created_at DESC;
          `,
        ])
      : await Promise.all([
          sql`
            SELECT * FROM accounting_asset_profiles
            WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${companyId}
            ORDER BY created_at DESC;
          `,
          sql`
            SELECT * FROM accounting_fixed_assets
            WHERE LOWER(tenant_slug) = ${tenantSlug} AND company_id = ${companyId}
            ORDER BY created_at DESC;
          `,
        ]);

    return NextResponse.json({
      success: true,
      profiles: profiles.map((p: any) => ({
        id: p.id,
        companyId: p.company_id,
        name: p.name,
        defaultUsefulLifeYears: Number(p.default_useful_life_years),
        defaultMethod: p.default_method,
        capitalizationThreshold: Number(p.capitalization_threshold),
        assetCostAccount: p.asset_cost_account,
        accumDepreciationAccount: p.accum_depreciation_account,
        depreciationExpenseAccount: p.depreciation_expense_account,
        disposalGainLossAccount: p.disposal_gain_loss_account,
        clearingAccount: p.clearing_account,
      })),
      assets: assets.map((a: any) => ({
        id: a.id,
        companyId: a.company_id,
        assetCode: a.asset_code,
        name: a.name,
        categoryId: a.category_id,
        categoryName: a.category_name,
        inServiceDate: a.in_service_date,
        cost: Number(a.cost),
        salvageValue: Number(a.salvage_value),
        usefulLifeYears: Number(a.useful_life_years),
        method: a.method,
        accumulatedDepreciation: Number(a.accumulated_depreciation),
        status: a.status,
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load fixed assets" },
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

    if (body.kind === "profile") {
      const id = `aprof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO accounting_asset_profiles (
          id, tenant_slug, company_id, name, default_useful_life_years, default_method,
          capitalization_threshold, asset_cost_account, accum_depreciation_account,
          depreciation_expense_account, disposal_gain_loss_account, clearing_account
        ) VALUES (
          ${id}, ${tenantSlug}, ${companyId}, ${String(body.name || "").trim()},
          ${Number(body.defaultUsefulLifeYears || 5)}, ${String(body.defaultMethod || "Straight-Line")},
          ${Number(body.capitalizationThreshold || 100000)},
          ${String(body.assetCostAccount || "")},
          ${String(body.accumDepreciationAccount || "")},
          ${String(body.depreciationExpenseAccount || "")},
          ${String(body.disposalGainLossAccount || "")},
          ${String(body.clearingAccount || "")}
        );
      `;
      await recordAccountingAudit(sql, {
        tenantSlug,
        companyId,
        actorName: String(body.actorName || "Accountant"),
        action: `Created Asset Category Profile (${body.name})`,
        section: "Fixed Assets",
        entityId: id,
      });
      return NextResponse.json({ success: true, id });
    }

    const id = `fa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const assetCode = String(body.assetCode || "").trim();
    const name = String(body.name || "").trim();
    if (!assetCode || !name) {
      return NextResponse.json(
        { success: false, error: "assetCode and name are required" },
        { status: 400 }
      );
    }

    await sql`
      INSERT INTO accounting_fixed_assets (
        id, tenant_slug, company_id, asset_code, name, category_id, category_name,
        in_service_date, cost, salvage_value, useful_life_years, method,
        accumulated_depreciation, status
      ) VALUES (
        ${id}, ${tenantSlug}, ${companyId}, ${assetCode}, ${name},
        ${String(body.categoryId || "")}, ${String(body.categoryName || "")},
        ${String(body.inServiceDate || new Date().toISOString().slice(0, 10))},
        ${Number(body.cost || 0)}, ${Number(body.salvageValue || 0)},
        ${Number(body.usefulLifeYears || 5)}, ${String(body.method || "Straight-Line")},
        0, 'Active'
      );
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      companyId,
      actorName: String(body.actorName || "Accountant"),
      action: `Registered Fixed Asset (${assetCode} - ${name})`,
      section: "Fixed Assets",
      entityId: id,
      details: `Cost: ${Number(body.cost || 0)}`,
    });

    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save fixed asset" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveAccountingTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const action = String(body.action || "");
    const actorName = String(body.actorName || "Accountant");

    if (action === "depreciate" && Array.isArray(body.updates)) {
      for (const u of body.updates) {
        await sql`
          UPDATE accounting_fixed_assets
          SET accumulated_depreciation = ${Number(u.accumulatedDepreciation || 0)},
              status = ${String(u.status || "Active")},
              updated_at = NOW()
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${String(u.id)};
        `;
      }
      await recordAccountingAudit(sql, {
        tenantSlug,
        actorName,
        action: `Ran Monthly Depreciation (${body.periodMonth || ""})`,
        section: "Fixed Assets",
        details: `${body.updates.length} assets updated`,
      });
      return NextResponse.json({ success: true });
    }

    if (action === "dispose") {
      const id = String(body.id || "");
      await sql`
        UPDATE accounting_fixed_assets
        SET status = 'Disposed',
            disposal_date = ${String(body.disposalDate || "")},
            disposal_proceeds = ${Number(body.saleProceeds || 0)},
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
      await recordAccountingAudit(sql, {
        tenantSlug,
        actorName,
        action: `Disposed Fixed Asset (${id})`,
        section: "Fixed Assets",
        entityId: id,
        details: `Proceeds: ${Number(body.saleProceeds || 0)}`,
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { success: false, error: "Unsupported action" },
      { status: 400 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update fixed asset" },
      { status: 500 }
    );
  }
}
