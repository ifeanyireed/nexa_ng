import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { ensureAccountingTables, recordAccountingAudit } from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_roi_accounting");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_roi_accounting")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (body.action === "push_to_accounting") {
    const rows = await sql`
      SELECT *
      FROM social_ad_spends
      WHERE id = ${id}
        AND LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Ad spend record not found" }, { status: 404 });
    }
    const spend = rows[0];

    if (spend.accounting_bill_id) {
      return NextResponse.json({
        success: true,
        alreadySynced: true,
        accountingBillId: String(spend.accounting_bill_id),
      });
    }

    await ensureAccountingTables(sql, tenantSlug);

    const expenseId = `exp_soc_${randomUUID()}`;
    const amount = Number(spend.actual_spend || spend.budget_amount || 0);
    const title = `Social Ad Spend: ${spend.campaign_name}`;
    const description = `UTM Campaign: ${spend.utm_campaign || "N/A"} | Synced from Social Media Manager (${id})`;

    await sql`
      INSERT INTO accounting_expenses (
        id, tenant_slug, company_id, title, category, amount, status, requested_by, description
      ) VALUES (
        ${expenseId}, ${tenantSlug}, 'default', ${title}, 'Social Media Advertising',
        ${amount}, 'Pending', ${actor.name || actor.email || "Marketing"}, ${description}
      );
    `;

    await recordAccountingAudit(sql, {
      tenantSlug,
      actorName: actor.name || actor.email || "Marketing",
      action: "CREATE_SOCIAL_AD_EXPENSE",
      section: "Expense",
      entityId: expenseId,
      details: `${title} (${amount} ${spend.currency || "NGN"})`,
    });

    await sql`
      UPDATE social_ad_spends
      SET accounting_bill_id = ${expenseId}, updated_at = NOW()
      WHERE id = ${id}
        AND LOWER(tenant_slug) = ${tenantSlug};
    `;

    return NextResponse.json({
      success: true,
      accountingBillId: expenseId,
    });
  }

  const updated = await sql`
    UPDATE social_ad_spends
    SET
      budget_amount = COALESCE(${body.budgetAmount ?? null}, budget_amount),
      actual_spend = COALESCE(${body.actualSpend ?? null}, actual_spend),
      utm_campaign = COALESCE(${body.utmCampaign ?? null}, utm_campaign),
      strategy_campaign_id = COALESCE(${body.strategyCampaignId ?? null}, strategy_campaign_id),
      period_start = COALESCE(${body.periodStart ?? null}, period_start),
      period_end = COALESCE(${body.periodEnd ?? null}, period_end),
      verified_orders_count = COALESCE(${body.verifiedOrdersCount ?? null}, verified_orders_count),
      verified_revenue_amount = COALESCE(${body.verifiedRevenueAmount ?? null}, verified_revenue_amount),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  if (!updated || updated.length === 0) {
    return NextResponse.json({ success: false, error: "Ad spend record not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, spend: updated[0] });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveSocialTenant(request, undefined, "social_roi_accounting");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_roi_accounting")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rows = await sql`
    SELECT accounting_bill_id
    FROM social_ad_spends
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;
  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Record not found" }, { status: 404 });
  }
  if (rows[0].accounting_bill_id && actor.role !== "admin") {
    return NextResponse.json(
      { success: false, error: "Cannot delete ad spend already synced to Accounting AP." },
      { status: 403 }
    );
  }

  await sql`
    DELETE FROM social_ad_spends
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({ success: true, deletedId: id });
}
