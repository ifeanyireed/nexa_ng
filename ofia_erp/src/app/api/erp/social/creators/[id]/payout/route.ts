import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { ensureAccountingTables, recordAccountingAudit } from "@/lib/accounting-db";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_creators");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_creators")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rows = await sql`
    SELECT cc.*, c.full_name AS creator_name, c.handle AS creator_handle, c.referral_code
    FROM social_creator_campaigns cc
    JOIN social_creators c
      ON c.id = cc.creator_id AND LOWER(c.tenant_slug) = LOWER(cc.tenant_slug)
    WHERE cc.id = ${id}
      AND LOWER(cc.tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Creator campaign not found" }, { status: 404 });
  }

  const camp = rows[0];
  if (camp.accounting_ap_id) {
    return NextResponse.json({
      success: true,
      alreadySynced: true,
      accountingApId: String(camp.accounting_ap_id),
    });
  }

  const amount = Number(body.amount ?? camp.commission_earned ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json(
      { success: false, error: "Commission amount must be greater than 0 to push to Accounting AP." },
      { status: 400 }
    );
  }

  await ensureAccountingTables(sql, tenantSlug);

  const expenseId = `exp_creator_${randomUUID()}`;
  const title = `Creator Commission: ${String(camp.creator_name || "Creator")} (${String(camp.campaign_name)})`;
  const description = `Handle: ${String(camp.creator_handle || "")} | Code: ${String(camp.referral_code || "")} | Synced from Social Creators (${id})`;

  await sql`
    INSERT INTO accounting_expenses (
      id, tenant_slug, company_id, title, category, amount, status, requested_by, description
    ) VALUES (
      ${expenseId}, ${tenantSlug}, 'default', ${title}, 'Influencer & Affiliate Commissions',
      ${amount}, 'Pending', ${actor.name || actor.email || "Marketing"}, ${description}
    );
  `;

  await recordAccountingAudit(sql, {
    tenantSlug,
    actorName: actor.name || actor.email || "Marketing",
    action: "CREATE_CREATOR_PAYOUT_EXPENSE",
    section: "Expense",
    entityId: expenseId,
    details: `${title} (NGN ${amount.toLocaleString()})`,
  });

  await sql`
    UPDATE social_creator_campaigns
    SET
      payout_status = 'pushed_to_ap',
      accounting_ap_id = ${expenseId},
      commission_earned = ${amount},
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({
    success: true,
    accountingApId: expenseId,
    amount,
  });
}
