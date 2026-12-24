import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { canApproveSocialPosts } from "@/lib/social-publisher";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveSocialTenant(request, undefined, "social_calendar");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_calendar")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rows = await sql`
    SELECT *
    FROM social_posts
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
  }

  const approvals = await sql`
    SELECT id, post_id, reviewer_id, reviewer_role, decision, comment, created_at
    FROM social_post_approvals
    WHERE post_id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    ORDER BY created_at DESC;
  `;

  return NextResponse.json({
    success: true,
    post: rows[0],
    approvals: approvals || [],
  });
}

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

  const tenantRes = await resolveSocialTenant(request, body, "social_calendar");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_calendar")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const existingRows = await sql`
    SELECT *
    FROM social_posts
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;
  if (!existingRows || existingRows.length === 0) {
    return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
  }
  const existing = existingRows[0];

  const scheduledAt =
    body.scheduledAt !== undefined
      ? body.scheduledAt
        ? new Date(body.scheduledAt).toISOString()
        : null
      : existing.scheduled_at;

  // If a non-approver edits content of an approved/scheduled post, reset to draft
  let nextStatus = existing.status;
  if (
    !canApproveSocialPosts(actor.role) &&
    ["approved", "scheduled"].includes(String(existing.status)) &&
    (body.caption !== undefined || body.mediaAssetIds !== undefined)
  ) {
    nextStatus = "draft";
  }

  const [updated] = await sql`
    UPDATE social_posts
    SET
      title = COALESCE(${body.title ?? null}, title),
      caption = COALESCE(${body.caption ?? null}, caption),
      post_type = COALESCE(${body.postType ?? null}, post_type),
      media_asset_ids = COALESCE(${body.mediaAssetIds ? JSON.stringify(body.mediaAssetIds) : null}::jsonb, media_asset_ids),
      target_account_ids = COALESCE(${body.targetAccountIds ? JSON.stringify(body.targetAccountIds) : null}::jsonb, target_account_ids),
      platform_overrides = COALESCE(${body.platformOverrides ? JSON.stringify(body.platformOverrides) : null}::jsonb, platform_overrides),
      linked_shop_skus = COALESCE(${body.linkedShopSkus ? JSON.stringify(body.linkedShopSkus) : null}::jsonb, linked_shop_skus),
      utm_campaign = COALESCE(${body.utmCampaign ?? null}, utm_campaign),
      scheduled_at = ${scheduledAt},
      status = ${nextStatus},
      updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  return NextResponse.json({ success: true, post: updated });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const tenantRes = await resolveSocialTenant(request, undefined, "social_calendar");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_calendar")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const existing = await sql`
    SELECT status
    FROM social_posts
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;
  if (!existing || existing.length === 0) {
    return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
  }
  if (existing[0].status === "published" && actor.role !== "admin") {
    return NextResponse.json(
      { success: false, error: "Only workspace admins can delete published post records." },
      { status: 403 }
    );
  }

  await sql`
    DELETE FROM social_posts
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug};
  `;

  return NextResponse.json({ success: true, deletedId: id });
}
