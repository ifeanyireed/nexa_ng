import { NextResponse } from "next/server";
import {
  ensureDefaultCampaignCategories,
  isExecutive,
  recordStrategyAudit,
  resolveStrategyActor,
  resolveStrategyTenant,
} from "@/lib/strategy-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;

  try {
    const [
      missionTemplates,
      deliverableTemplates,
      scoringPolicies,
      approvalWorkflows,
      notificationRules,
      notificationDispatches,
      auditLogs,
      campaignCategories,
    ] = await Promise.all([
      sql`SELECT * FROM strategy_mission_templates WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
      sql`SELECT * FROM strategy_deliverable_templates WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
      sql`SELECT * FROM strategy_scoring_policies WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY is_default DESC, created_at DESC;`,
      sql`SELECT * FROM strategy_approval_workflows WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
      sql`SELECT * FROM strategy_notification_rules WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
      sql`SELECT * FROM strategy_notification_dispatches WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC LIMIT 50;`,
      sql`SELECT * FROM strategy_audit_log WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC LIMIT 100;`,
      ensureDefaultCampaignCategories(sql, tenantSlug),
    ]);

    return NextResponse.json({
      success: true,
      missionTemplates,
      deliverableTemplates,
      scoringPolicies,
      approvalWorkflows,
      notificationRules,
      notificationDispatches,
      auditLogs,
      campaignCategories,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load strategy administration" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveStrategyTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug, body);

  if (!isExecutive(actor)) {
    return NextResponse.json(
      { success: false, error: "Only General Manager, MD, or Admin can manage Strategy Administration." },
      { status: 403 }
    );
  }

  try {
    const kind = String(body.kind || "");
    const id = `${kind.slice(0, 4)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (kind === "mission_template") {
      await sql`
        INSERT INTO strategy_mission_templates (id, tenant_slug, title, category, template_payload)
        VALUES (${id}, ${tenantSlug}, ${String(body.title || "").trim()}, ${String(body.category || "annual")}, ${JSON.stringify(body.templatePayload || {})}::jsonb);
      `;
    } else if (kind === "deliverable_template") {
      await sql`
        INSERT INTO strategy_deliverable_templates (id, tenant_slug, title, department_code, template_payload)
        VALUES (${id}, ${tenantSlug}, ${String(body.title || "").trim()}, ${String(body.departmentCode || "")}, ${JSON.stringify(body.templatePayload || {})}::jsonb);
      `;
    } else if (kind === "scoring_policy") {
      await sql`
        INSERT INTO strategy_scoring_policies (id, tenant_slug, name, dimension_weights, eligibility_bands, quarterly_hr_weights, is_default)
        VALUES (
          ${id}, ${tenantSlug}, ${String(body.name || "").trim()},
          ${JSON.stringify(body.dimensionWeights || { deliverables: 50, quality: 20, timeliness: 15, reporting: 10, collaboration: 5 })}::jsonb,
          ${JSON.stringify(body.eligibilityBands || [])}::jsonb,
          ${JSON.stringify(body.quarterlyHrWeights || { delivery: 40, quality: 20, reliability: 15, teamwork: 10, development: 15 })}::jsonb,
          ${Boolean(body.isDefault)}
        );
      `;
    } else if (kind === "approval_workflow") {
      await sql`
        INSERT INTO strategy_approval_workflows (id, tenant_slug, entity_type, steps, escalation_hours)
        VALUES (${id}, ${tenantSlug}, ${String(body.entityType || "dept_mission")}, ${JSON.stringify(body.steps || [])}::jsonb, ${Number(body.escalationHours || 48)});
      `;
    } else if (kind === "notification_rule") {
      await sql`
        INSERT INTO strategy_notification_rules (id, tenant_slug, event_key, lead_time_hours, channels, recipient_roles)
        VALUES (
          ${id}, ${tenantSlug}, ${String(body.eventKey || "").trim()}, ${Number(body.leadTimeHours || 24)},
          ${JSON.stringify(body.channels || ["in_app", "email"])}::jsonb,
          ${JSON.stringify(body.recipientRoles || ["manager"])}::jsonb
        );
      `;
    } else if (kind === "campaign_category") {
      const name = String(body.name || "").trim();
      const code = String(body.code || name.toLowerCase().replace(/[^a-z0-9]+/g, "_")).slice(0, 64);
      if (!name) return NextResponse.json({ success: false, error: "Category name is required" }, { status: 400 });
      await sql`
        INSERT INTO strategy_campaign_categories (id, tenant_slug, code, name, description, color_token, is_active)
        VALUES (${id}, ${tenantSlug}, ${code}, ${name}, ${String(body.description || "")}, ${String(body.colorToken || "indigo")}, TRUE)
        ON CONFLICT (tenant_slug, code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, is_active = TRUE, updated_at = NOW();
      `;
    } else {
      return NextResponse.json({ success: false, error: "Unsupported kind" }, { status: 400 });
    }

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: kind,
      entityId: id,
      action: "create",
      afterState: body,
    });

    return NextResponse.json({ success: true, id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save administration record" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  if (!isExecutive(actor)) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind") || "";
    const id = url.searchParams.get("id") || "";
    if (!id) return NextResponse.json({ success: false, error: "id is required" }, { status: 400 });

    if (kind === "mission_template") {
      await sql`DELETE FROM strategy_mission_templates WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else if (kind === "deliverable_template") {
      await sql`DELETE FROM strategy_deliverable_templates WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else if (kind === "scoring_policy") {
      await sql`DELETE FROM strategy_scoring_policies WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else if (kind === "approval_workflow") {
      await sql`DELETE FROM strategy_approval_workflows WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else if (kind === "notification_rule") {
      await sql`DELETE FROM strategy_notification_rules WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else if (kind === "campaign_category") {
      await sql`DELETE FROM strategy_campaign_categories WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};`;
    } else {
      return NextResponse.json({ success: false, error: "Unsupported delete kind" }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Delete failed" }, { status: 500 });
  }
}
