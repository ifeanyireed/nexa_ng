import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { canApproveSocialPosts } from "@/lib/social-publisher";

export const dynamic = "force-dynamic";

const ALLOWED_DECISIONS = new Set([
  "submitted",
  "approved",
  "changes_requested",
  "rejected",
]);

export async function POST(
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

  const tenantRes = await resolveSocialTenant(request, body, "social_approvals");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_approvals")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const decision = String(body.decision || "").toLowerCase().trim();
  if (!ALLOWED_DECISIONS.has(decision)) {
    return NextResponse.json(
      { success: false, error: "Invalid approval decision." },
      { status: 400 }
    );
  }

  if (decision !== "submitted" && !canApproveSocialPosts(actor.role)) {
    return NextResponse.json(
      {
        success: false,
        error: "Forbidden: only manager, general_manager, md, or admin can approve or reject social posts.",
      },
      { status: 403 }
    );
  }

  const postRows = await sql`
    SELECT *
    FROM social_posts
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;
  if (!postRows || postRows.length === 0) {
    return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
  }
  const post = postRows[0];

  let nextStatus = post.status;
  if (decision === "submitted") {
    nextStatus = "pending_approval";
  } else if (decision === "approved") {
    nextStatus = post.scheduled_at ? "scheduled" : "approved";
  } else if (decision === "changes_requested") {
    nextStatus = "changes_requested";
  } else if (decision === "rejected") {
    nextStatus = "draft";
  }

  const approvalId = `soc_app_${randomUUID()}`;
  const comment = String(body.comment || "").trim();

  const [approval] = await sql`
    INSERT INTO social_post_approvals (
      id, tenant_slug, post_id, reviewer_id, reviewer_role, decision, comment, version_snapshot
    ) VALUES (
      ${approvalId}, ${tenantSlug}, ${id}, ${actor.id}, ${actor.role}, ${decision}, ${comment},
      ${JSON.stringify({
        title: post.title,
        caption: post.caption,
        postType: post.post_type,
        scheduledAt: post.scheduled_at,
      })}::jsonb
    )
    RETURNING *;
  `;

  const [updatedPost] = await sql`
    UPDATE social_posts
    SET status = ${nextStatus}, updated_at = NOW()
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    RETURNING *;
  `;

  return NextResponse.json({
    success: true,
    post: updatedPost,
    approval,
  });
}
