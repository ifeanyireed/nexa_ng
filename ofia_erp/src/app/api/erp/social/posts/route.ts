import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { getTenantSubscriptionState } from "@/lib/subscription-enforcer";
import { canApproveSocialPosts } from "@/lib/social-publisher";

export const dynamic = "force-dynamic";

function mapPostRow(p: any, approvals: any[] = []) {
  return {
    id: String(p.id),
    tenantSlug: String(p.tenant_slug),
    title: String(p.title || ""),
    caption: String(p.caption || ""),
    mediaAssetIds: Array.isArray(p.media_asset_ids) ? p.media_asset_ids : [],
    targetAccountIds: Array.isArray(p.target_account_ids) ? p.target_account_ids : [],
    platformOverrides: p.platform_overrides || {},
    postType: String(p.post_type || "feed"),
    status: String(p.status || "draft"),
    scheduledAt: p.scheduled_at ? new Date(p.scheduled_at).toISOString() : null,
    publishedAt: p.published_at ? new Date(p.published_at).toISOString() : null,
    externalPostIds: p.external_post_ids || {},
    linkedShopSkus: Array.isArray(p.linked_shop_skus) ? p.linked_shop_skus : [],
    utmCampaign: String(p.utm_campaign || ""),
    utmParams: p.utm_params || {},
    strategyCampaignId: String(p.strategy_campaign_id || ""),
    strategyDeliverableId: String(p.strategy_deliverable_id || ""),
    aiGenerated: Boolean(p.ai_generated),
    authorId: String(p.author_id || ""),
    retryCount: Number(p.retry_count || 0),
    lastError: String(p.last_error || ""),
    createdAt: p.created_at ? new Date(p.created_at).toISOString() : null,
    updatedAt: p.updated_at ? new Date(p.updated_at).toISOString() : null,
    approvals,
  };
}

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_calendar");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_calendar")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const statusFilter = (url.searchParams.get("status") || "").trim();

  try {
    const rows = statusFilter
      ? await sql`
          SELECT *
          FROM social_posts
          WHERE LOWER(tenant_slug) = ${tenantSlug}
            AND status = ${statusFilter}
          ORDER BY COALESCE(scheduled_at, created_at) DESC
          LIMIT 200;
        `
      : await sql`
          SELECT *
          FROM social_posts
          WHERE LOWER(tenant_slug) = ${tenantSlug}
          ORDER BY COALESCE(scheduled_at, created_at) DESC
          LIMIT 200;
        `;

    const approvalRows = await sql`
      SELECT id, post_id, reviewer_id, reviewer_role, decision, comment, created_at
      FROM social_post_approvals
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY created_at DESC
      LIMIT 400;
    `;

    const approvalsByPost = new Map<string, any[]>();
    for (const a of approvalRows || []) {
      const pid = String(a.post_id);
      if (!approvalsByPost.has(pid)) approvalsByPost.set(pid, []);
      approvalsByPost.get(pid)!.push({
        id: String(a.id),
        postId: pid,
        reviewerId: String(a.reviewer_id || ""),
        reviewerRole: String(a.reviewer_role || ""),
        decision: String(a.decision),
        comment: String(a.comment || ""),
        createdAt: a.created_at ? new Date(a.created_at).toISOString() : null,
      });
    }

    const [monthlyCountRow] = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM social_posts
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND status IN ('scheduled', 'published', 'publishing', 'approved')
        AND DATE_TRUNC('month', COALESCE(scheduled_at, created_at)) = DATE_TRUNC('month', NOW());
    `;

    const subState = await getTenantSubscriptionState(tenantSlug);
    const monthlyLimit = subState.plan.quotas.socialQuotas?.monthlyScheduledPosts ?? 250;

    return NextResponse.json({
      success: true,
      tenantSlug,
      canApprove: canApproveSocialPosts(actor.role),
      quota: {
        used: Number(monthlyCountRow?.cnt || 0),
        limit: monthlyLimit,
      },
      posts: (rows || []).map((p: any) => mapPostRow(p, approvalsByPost.get(String(p.id)) || [])),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load social posts" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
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

  const caption = String(body.caption || "").trim();
  if (!caption) {
    return NextResponse.json({ success: false, error: "caption is required" }, { status: 400 });
  }

  const requestedStatus = String(body.status || "draft").toLowerCase().trim();
  const scheduledAtRaw = body.scheduledAt || body.scheduled_at || null;
  const scheduledAt = scheduledAtRaw ? new Date(scheduledAtRaw).toISOString() : null;

  // Enforce monthly scheduled posts quota when leaving draft
  const subState = await getTenantSubscriptionState(tenantSlug);
  const monthlyLimit = subState.plan.quotas.socialQuotas?.monthlyScheduledPosts ?? 250;
  if (requestedStatus !== "draft") {
    const [monthlyRow] = await sql`
      SELECT COUNT(*)::int AS cnt
      FROM social_posts
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND status IN ('scheduled', 'published', 'publishing', 'approved')
        AND DATE_TRUNC('month', COALESCE(scheduled_at, created_at)) = DATE_TRUNC('month', NOW());
    `;
    const used = Number(monthlyRow?.cnt || 0);
    if (used >= monthlyLimit) {
      return NextResponse.json(
        {
          success: false,
          code: "QUOTA_EXCEEDED",
          error: `Monthly scheduled post quota reached (${used}/${monthlyLimit}) for your ${subState.plan.name} plan.`,
        },
        { status: 402 }
      );
    }
  }

  // Enforce RBAC: non-approvers (e.g. marketer) requesting schedule/approved enter pending_approval
  let finalStatus = "draft";
  if (requestedStatus === "pending_approval") {
    finalStatus = "pending_approval";
  } else if (requestedStatus === "scheduled" || requestedStatus === "approved") {
    if (canApproveSocialPosts(actor.role)) {
      finalStatus = scheduledAt ? "scheduled" : "approved";
    } else {
      finalStatus = "pending_approval";
    }
  }

  const id = `soc_post_${randomUUID()}`;
  const title = String(body.title || "").trim();
  const postType = String(body.postType || body.post_type || "feed").trim();
  const mediaAssetIds = Array.isArray(body.mediaAssetIds) ? body.mediaAssetIds : [];
  const targetAccountIds = Array.isArray(body.targetAccountIds) ? body.targetAccountIds : [];
  const platformOverrides = body.platformOverrides && typeof body.platformOverrides === "object" ? body.platformOverrides : {};
  const linkedShopSkus = Array.isArray(body.linkedShopSkus) ? body.linkedShopSkus : [];
  const utmCampaign = String(body.utmCampaign || body.utm_campaign || "").trim();
  const utmParams = body.utmParams && typeof body.utmParams === "object" ? body.utmParams : {};
  const strategyCampaignId = String(body.strategyCampaignId || "").trim();
  const strategyDeliverableId = String(body.strategyDeliverableId || "").trim();

  try {
    const [created] = await sql`
      INSERT INTO social_posts (
        id, tenant_slug, tenant_id, title, caption, media_asset_ids, target_account_ids,
        platform_overrides, post_type, status, scheduled_at, linked_shop_skus,
        utm_campaign, utm_params, strategy_campaign_id, strategy_deliverable_id,
        ai_generated, author_id
      ) VALUES (
        ${id}, ${tenantSlug}, ${subState.tenantId || ""}, ${title}, ${caption},
        ${JSON.stringify(mediaAssetIds)}::jsonb, ${JSON.stringify(targetAccountIds)}::jsonb,
        ${JSON.stringify(platformOverrides)}::jsonb, ${postType}, ${finalStatus},
        ${scheduledAt}, ${JSON.stringify(linkedShopSkus)}::jsonb,
        ${utmCampaign}, ${JSON.stringify(utmParams)}::jsonb,
        ${strategyCampaignId}, ${strategyDeliverableId},
        ${Boolean(body.aiGenerated)}, ${actor.id}
      )
      RETURNING *;
    `;

    if (finalStatus === "pending_approval") {
      await sql`
        INSERT INTO social_post_approvals (
          id, tenant_slug, post_id, reviewer_id, reviewer_role, decision, comment, version_snapshot
        ) VALUES (
          ${`soc_app_${randomUUID()}`}, ${tenantSlug}, ${id}, ${actor.id}, ${actor.role},
          'submitted', ${String(body.approvalNote || "Submitted for review")},
          ${JSON.stringify({ title, caption, postType, scheduledAt })}::jsonb
        );
      `;
    }

    return NextResponse.json({
      success: true,
      post: mapPostRow(created),
      downgradedToApproval:
        (requestedStatus === "scheduled" || requestedStatus === "approved") &&
        finalStatus === "pending_approval",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create social post" },
      { status: 500 }
    );
  }
}
