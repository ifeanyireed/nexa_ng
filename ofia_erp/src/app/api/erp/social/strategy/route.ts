import { NextResponse } from "next/server";
import {
  resolveSocialTenant,
  resolveSocialActor,
  canAccessSocialSubModule,
} from "@/lib/social-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tenantRes = await resolveSocialTenant(request, undefined, "social_strategy_sync");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug);
  if (!canAccessSocialSubModule(actor, "social_strategy_sync")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  let campaigns: any[] = [];
  let deliverables: any[] = [];

  // Aggregate social post execution counts per strategy campaign & deliverable
  const postCampStats = new Map<string, { total: number; published: number; scheduled: number }>();
  const postDelivStats = new Map<string, { total: number; published: number; scheduled: number }>();

  const postRows = await sql`
    SELECT strategy_campaign_id, strategy_deliverable_id, status
    FROM social_posts
    WHERE LOWER(tenant_slug) = ${tenantSlug}
      AND (strategy_campaign_id <> '' OR strategy_deliverable_id <> '');
  `;

  for (const r of postRows || []) {
    const cid = String(r.strategy_campaign_id || "");
    const did = String(r.strategy_deliverable_id || "");
    const st = String(r.status || "");

    if (cid) {
      if (!postCampStats.has(cid)) postCampStats.set(cid, { total: 0, published: 0, scheduled: 0 });
      const entry = postCampStats.get(cid)!;
      entry.total++;
      if (st === "published") entry.published++;
      if (st === "scheduled") entry.scheduled++;
    }
    if (did) {
      if (!postDelivStats.has(did)) postDelivStats.set(did, { total: 0, published: 0, scheduled: 0 });
      const entry = postDelivStats.get(did)!;
      entry.total++;
      if (st === "published") entry.published++;
      if (st === "scheduled") entry.scheduled++;
    }
  }

  try {
    const campRows = await sql`
      SELECT id, name, status, revenue_target, lead_target, approved_budget, start_date, end_date
      FROM strategy_campaigns
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY created_at DESC
      LIMIT 50;
    `;
    campaigns = (campRows || []).map((c: any) => {
      const id = String(c.id);
      const stats = postCampStats.get(id) || { total: 0, published: 0, scheduled: 0 };
      return {
        id,
        name: String(c.name || ""),
        status: String(c.status || "draft"),
        revenueTarget: Number(c.revenue_target || 0),
        leadTarget: Number(c.lead_target || 0),
        approvedBudget: Number(c.approved_budget || 0),
        startDate: c.start_date ? String(c.start_date) : null,
        endDate: c.end_date ? String(c.end_date) : null,
        socialPostsTotal: stats.total,
        socialPostsPublished: stats.published,
        socialPostsScheduled: stats.scheduled,
      };
    });
  } catch {
    // Strategy tables may not be initialized yet
  }

  try {
    const delivRows = await sql`
      SELECT id, department_code, title, planned_target_value, planned_target_unit,
             submitted_result_value, status, due_date
      FROM strategy_deliverables
      WHERE LOWER(tenant_slug) = ${tenantSlug}
      ORDER BY due_date ASC
      LIMIT 80;
    `;
    deliverables = (delivRows || []).map((d: any) => {
      const id = String(d.id);
      const stats = postDelivStats.get(id) || { total: 0, published: 0, scheduled: 0 };
      return {
        id,
        departmentCode: String(d.department_code || ""),
        title: String(d.title || ""),
        plannedTargetValue: Number(d.planned_target_value || 0),
        plannedTargetUnit: String(d.planned_target_unit || ""),
        submittedResultValue:
          d.submitted_result_value !== null && d.submitted_result_value !== undefined
            ? Number(d.submitted_result_value)
            : null,
        status: String(d.status || "not_started"),
        dueDate: d.due_date ? String(d.due_date) : null,
        socialPostsTotal: stats.total,
        socialPostsPublished: stats.published,
        socialPostsScheduled: stats.scheduled,
      };
    });
  } catch {}

  return NextResponse.json({
    success: true,
    tenantSlug,
    campaigns,
    deliverables,
  });
}

export async function POST(request: Request) {
  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const tenantRes = await resolveSocialTenant(request, body, "social_strategy_sync");
  if (!tenantRes.ok) return tenantRes.response;
  const { tenantSlug, sql } = tenantRes;

  const actor = await resolveSocialActor(request, sql, tenantSlug, body);
  if (!canAccessSocialSubModule(actor, "social_strategy_sync")) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  if (body.action === "sync_deliverable_progress" && body.deliverableId) {
    const deliverableId = String(body.deliverableId).trim();
    const [countRow] = await sql`
      SELECT COUNT(*)::int AS published_count
      FROM social_posts
      WHERE LOWER(tenant_slug) = ${tenantSlug}
        AND strategy_deliverable_id = ${deliverableId}
        AND status = 'published';
    `;
    const publishedCount = Number(countRow?.published_count || 0);

    try {
      const updated = await sql`
        UPDATE strategy_deliverables
        SET
          submitted_result_value = ${publishedCount},
          submitted_result_notes = ${`Auto-synced from Social Media Manager: ${publishedCount} published post(s).`},
          submitted_at = NOW(),
          status = CASE WHEN status = 'not_started' THEN 'in_progress' ELSE status END,
          updated_at = NOW()
        WHERE id = ${deliverableId}
          AND LOWER(tenant_slug) = ${tenantSlug}
        RETURNING id, submitted_result_value, status;
      `;
      if (!updated || updated.length === 0) {
        return NextResponse.json({ success: false, error: "Strategy deliverable not found" }, { status: 404 });
      }
      return NextResponse.json({
        success: true,
        deliverableId,
        publishedCount,
        deliverable: updated[0],
      });
    } catch (err: any) {
      return NextResponse.json(
        { success: false, error: err?.message || "Strategy deliverable update failed" },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 });
}
