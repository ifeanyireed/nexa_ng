import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";
import { canApproveSocialPosts, publishSocialPost } from "@/lib/social-publisher";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: any = {};
  try {
    body = await request.json();
  } catch {}

  const tenantRes = await resolveSocialTenant(request, body, "social_calendar");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_calendar")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const rows = await sql`
    SELECT status
    FROM social_posts
    WHERE id = ${id}
      AND LOWER(tenant_slug) = ${tenantSlug}
    LIMIT 1;
  `;
  if (!rows || rows.length === 0) {
    return NextResponse.json({ success: false, error: "Post not found" }, { status: 404 });
  }

  const currentStatus = String(rows[0].status || "draft");
  if (
    !canApproveSocialPosts(actor.role) &&
    !["approved", "scheduled"].includes(currentStatus)
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "Forbidden: post must be approved before publishing.",
      },
      { status: 403 }
    );
  }

  const result = await publishSocialPost(sql, tenantSlug, id);
  return NextResponse.json({
    success: result.published,
    ...result,
  });
}
