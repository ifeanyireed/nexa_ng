import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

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

  const tenantRes = await resolveSocialTenant(request, body, "social_creators");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_creators")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (body.entity === "campaign") {
    const deliverablesJson = Array.isArray(body.deliverableUrls)
      ? JSON.stringify(body.deliverableUrls.map((u: any) => String(u || "").trim()).filter(Boolean))
      : null;

    const updated = await sql`
      UPDATE social_creator_campaigns
      SET
        deliverable_urls = COALESCE(${deliverablesJson}::jsonb, deliverable_urls),
        usage_rights_granted = COALESCE(${body.usageRightsGranted ?? null}, usage_rights_granted),
        attributed_orders_count = COALESCE(${body.attributedOrdersCount ?? null}, attributed_orders_count),
        attributed_revenue = COALESCE(${body.attributedRevenue ?? null}, attributed_revenue),
        commission_earned = COALESCE(${body.commissionEarned ?? null}, commission_earned),
        payout_status = COALESCE(${body.payoutStatus ?? null}, payout_status),
        updated_at = NOW()
      WHERE id = ${id}
        AND LOWER(tenant_slug) = ${tenantSlug}
      RETURNING *;
    `;

    if (!updated || updated.length === 0) {
      return NextResponse.json({ success: false, error: "Creator campaign not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, campaign: updated[0] });
  }

  const bankJson =
    body.payoutBankDetails && typeof body.payoutBankDetails === "object"
      ? JSON.stringify(body.payoutBankDetails)
      : null;

  const updated = await sql`
    UPDATE social_creators
    SET
      full_name = COALESCE(${body.fullName ?? null}, full_name),
      handle = COALESCE(${body.handle ?? null}, handle),
      platform = COALESCE(${body.platform ?? null}, platform),
      email = COALESCE(${body.email ?? null}, email),
      phone = COALESCE(${body.phone ?? null}, phone),
      commission_rate_pct = COALESCE(${body.commissionRatePct ?? null}, commission_rate_pct),
      payout_bank_details = COALESCE(${bankJson}::jsonb, payout_bank_details),
      status = COALESCE(${body.status ?? null}, status),
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  if (!updated || updated.length === 0) {
    return NextResponse.json({ success: false, error: "Creator not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, creator: updated[0] });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveSocialTenant(request, undefined, "social_creators");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_creators")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  if (url.searchParams.get("entity") === "campaign") {
    const rows = await sql`
      SELECT accounting_ap_id
      FROM social_creator_campaigns
      WHERE id = ${id}
        AND LOWER(tenant_slug) = ${tenantSlug}
      LIMIT 1;
    `;
    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Campaign not found" }, { status: 404 });
    }
    if (rows[0].accounting_ap_id && actor.role !== "admin") {
      return NextResponse.json(
        { success: false, error: "Cannot delete campaign already pushed to Accounting AP." },
        { status: 403 }
      );
    }
    await sql`
      DELETE FROM social_creator_campaigns
      WHERE id = ${id}
        AND LOWER(tenant_slug) = ${tenantSlug};
    `;
    return NextResponse.json({ success: true });
  }

  await sql`
    DELETE FROM social_creators
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({ success: true });
}
