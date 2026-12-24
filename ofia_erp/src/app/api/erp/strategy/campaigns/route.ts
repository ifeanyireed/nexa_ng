import { NextResponse } from "next/server";
import {
  canManageDepartment,
  ensureDefaultCampaignCategories,
  fetchAccountingRevenueSummary,
  isExecutive,
  isFinanceRole,
  isMarketingLead,
  isMDOrAdmin,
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
      campaigns,
      campaignMilestones,
      categories,
      deliverables,
      businessLines,
      objectives,
      missions,
      budgets,
      crmCampaigns,
    ] = await Promise.all([
      sql`SELECT * FROM strategy_campaigns WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY start_date ASC NULLS LAST, created_at DESC;`,
      sql`SELECT * FROM strategy_campaign_milestones WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY due_date ASC NULLS LAST;`,
      ensureDefaultCampaignCategories(sql, tenantSlug),
      sql`SELECT * FROM strategy_deliverables WHERE LOWER(tenant_slug) = ${tenantSlug} AND COALESCE(campaign_id, '') <> '' ORDER BY due_date ASC;`,
      sql`SELECT * FROM strategy_business_lines WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY name ASC;`,
      sql`SELECT * FROM strategy_objectives WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY quarter ASC NULLS FIRST;`,
      sql`SELECT id, title, fiscal_year, status FROM strategy_annual_missions WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY fiscal_year DESC;`,
      sql`SELECT * FROM accounting_budgets WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`.catch(() => []),
      sql`SELECT * FROM crm_campaigns WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`.catch(() => []),
    ]);

    const accountingRevenue = await fetchAccountingRevenueSummary(sql, tenantSlug, businessLines);
    const crmById = new Map<string, any>(crmCampaigns.map((c: any) => [String(c.id), c]));

    const enrichedCampaigns = campaigns.map((c: any) => {
      const crm = c.crm_campaign_id ? crmById.get(String(c.crm_campaign_id)) : null;
      const linkedDelivs = deliverables.filter((d: any) => String(d.campaign_id) === String(c.id));
      const approvedDelivs = linkedDelivs.filter((d: any) => d.status === "approved").length;
      const proposedBudget = Number(c.proposed_budget || 0);
      const approvedBudget = Number(c.approved_budget || 0);
      const committedExp = Number(c.committed_expenditure || 0);
      const actualExp = Number(c.actual_expenditure || 0);
      const remainingBudget = Math.max(0, approvedBudget - committedExp - actualExp);

      return {
        ...c,
        proposed_budget: proposedBudget,
        approved_budget: approvedBudget,
        committed_expenditure: committedExp,
        actual_expenditure: actualExp,
        remaining_budget: remainingBudget,
        reported_qualified_leads: Number(c.reported_qualified_leads || 0),
        reported_conversions: Number(c.reported_conversions || 0),
        reported_acquisitions: Number(c.reported_acquisitions || 0),
        crmMetrics: crm
          ? {
              leadsGenerated: Number(crm.prospects_count || 0),
              qualifiedLeads: Number(crm.replies_count || 0),
              followUps: Number(crm.sent_count || 0),
              demosBooked: Number(crm.meetings_count || 0),
              pipelineValue: Number(crm.pipeline_value || 0),
              status: String(crm.status || ""),
            }
          : null,
        deliverableStats: {
          total: linkedDelivs.length,
          approved: approvedDelivs,
        },
        milestones: campaignMilestones.filter((m: any) => String(m.campaign_id) === String(c.id)),
      };
    });

    const summary = {
      totalPlanned: campaigns.length,
      active: campaigns.filter((c: any) => c.status === "active").length,
      upcoming: campaigns.filter((c: any) => ["approved", "scheduled"].includes(c.status)).length,
      completed: campaigns.filter((c: any) => c.status === "completed").length,
      delayed: campaigns.filter((c: any) => c.status === "active" && c.end_date && new Date(c.end_date) < new Date()).length,
      awaitingApproval: campaigns.filter((c: any) => c.status === "submitted" || c.budget_approval_status === "pending").length,
      totalProposedBudget: enrichedCampaigns.reduce((s: number, c: any) => s + c.proposed_budget, 0),
      totalApprovedBudget: enrichedCampaigns.reduce((s: number, c: any) => s + c.approved_budget, 0),
      totalActualExpenditure: enrichedCampaigns.reduce((s: number, c: any) => s + c.actual_expenditure, 0),
      totalLeadsGenerated: enrichedCampaigns.reduce((s: number, c: any) => s + Number(c.crmMetrics?.leadsGenerated || 0), 0),
      totalQualifiedLeads: enrichedCampaigns.reduce(
        (s: number, c: any) =>
          s + Math.max(Number(c.reported_qualified_leads || 0), Number(c.crmMetrics?.qualifiedLeads || 0)),
        0
      ),
      totalConversions: enrichedCampaigns.reduce((s: number, c: any) => s + Number(c.reported_conversions || 0), 0),
      totalAcquisitions: enrichedCampaigns.reduce((s: number, c: any) => s + Number(c.reported_acquisitions || 0), 0),
      verifiedCollectedRevenue: accountingRevenue.collectedRevenue,
    };

    return NextResponse.json({
      success: true,
      campaigns: enrichedCampaigns,
      categories,
      deliverables,
      businessLines,
      objectives,
      missions,
      budgets,
      crmCampaigns,
      accountingRevenue,
      summary,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load campaigns" },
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

  const kind = String(body.kind || "campaign");

  try {
    if (kind === "category") {
      if (!isExecutive(actor)) {
        return NextResponse.json({ success: false, error: "Only GM, MD, or Admin can add campaign categories." }, { status: 403 });
      }
      const name = String(body.name || "").trim();
      const code = String(body.code || name.toLowerCase().replace(/[^a-z0-9]+/g, "_")).slice(0, 64);
      if (!name) return NextResponse.json({ success: false, error: "Category name is required" }, { status: 400 });
      const id = `ccat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      await sql`
        INSERT INTO strategy_campaign_categories (id, tenant_slug, code, name, description, color_token, is_active)
        VALUES (${id}, ${tenantSlug}, ${code}, ${name}, ${String(body.description || "")}, ${String(body.colorToken || "indigo")}, TRUE)
        ON CONFLICT (tenant_slug, code) DO UPDATE SET name = EXCLUDED.name, is_active = TRUE, updated_at = NOW();
      `;
      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "campaign_category",
        entityId: id,
        action: "create",
        afterState: body,
      });
      return NextResponse.json({ success: true, id }, { status: 201 });
    }

    if (kind === "convert_milestone_to_deliverable") {
      const deptCode = String(body.departmentCode || "");
      if (!isExecutive(actor) && !canManageDepartment(actor, deptCode)) {
        return NextResponse.json({ success: false, error: "Unauthorized to create deliverable for this department." }, { status: 403 });
      }
      const title = String(body.title || "").trim();
      const ownerId = String(body.accountableOwnerId || "").trim();
      const dueDate = String(body.dueDate || "").trim();
      if (!title || !ownerId || !dueDate) {
        return NextResponse.json({ success: false, error: "title, accountableOwnerId, and dueDate are required" }, { status: 400 });
      }
      const id = `del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO strategy_deliverables (
          id, tenant_slug, department_mission_id, campaign_id, department_code,
          title, description, acceptance_criteria, evidence_requirements,
          deliverable_type, planned_target_value, planned_target_unit, weight,
          accountable_owner_id, accountable_owner_name, reviewer_id, created_by_id,
          priority, status, due_date
        ) VALUES (
          ${id}, ${tenantSlug}, ${String(body.departmentMissionId || "")}, ${String(body.campaignId || "")}, ${deptCode},
          ${title}, ${String(body.description || "")}, ${String(body.acceptanceCriteria || "")}, ${String(body.evidenceRequirements || "")},
          ${String(body.deliverableType || "milestone")}, ${Number(body.targetValue || 1)}, ${String(body.unit || "deliverable")},
          ${Number(body.weight || 10)}, ${ownerId}, ${String(body.accountableOwnerName || "")},
          ${String(body.reviewerId || actor.id)}, ${actor.id},
          ${String(body.priority || "medium")}, 'not_started', ${dueDate}
        );
      `;
      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "deliverable",
        entityId: id,
        action: "convert_campaign_milestone",
        afterState: body,
      });
      return NextResponse.json({ success: true, id }, { status: 201 });
    }

    // Create post-activation campaign
    if (!isExecutive(actor) && !isMarketingLead(actor)) {
      return NextResponse.json({ success: false, error: "Unauthorized to create campaigns." }, { status: 403 });
    }
    const name = String(body.name || "").trim();
    if (!name) return NextResponse.json({ success: false, error: "Campaign name is required" }, { status: 400 });
    const id = `camp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await sql`
      INSERT INTO strategy_campaigns (
        id, tenant_slug, mission_id, business_line_id, objective_id, quarter,
        reference_number, name, category_id, description, promoted_product_service,
        owner_id, owner_name, supporting_departments, planning_year, expected_kpi_contribution,
        target_audience, geographic_territory, priority,
        primary_objective, expected_reach, lead_target, qualified_lead_target, conversion_target,
        acquisition_target, revenue_target, channels,
        pre_launch_start_date, start_date, launch_date, end_date, reporting_date, evaluation_date,
        proposed_budget, approved_budget, budget_approval_status, crm_campaign_id, attribution_method, status
      ) VALUES (
        ${id}, ${tenantSlug}, ${String(body.missionId || "")}, ${String(body.businessLineId || "")},
        ${String(body.objectiveId || "")}, ${body.quarter ? Number(body.quarter) : null},
        ${String(body.referenceNumber || "")}, ${name}, ${String(body.categoryId || "")},
        ${String(body.description || "")}, ${String(body.productService || "")},
        ${String(body.ownerId || actor.id)}, ${String(body.ownerName || actor.name)},
        ${JSON.stringify(body.supportingDepartments || [])}::jsonb,
        ${Number(body.planningYear || new Date().getFullYear())}, ${String(body.expectedStrategicContribution || "")},
        ${String(body.targetAudience || "")}, ${String(body.geographicMarket || "")}, ${String(body.priority || "medium")},
        ${String(body.primaryObjective || "")}, ${Number(body.expectedReach || 0)},
        ${Number(body.leadTarget || 0)}, ${Number(body.qualifiedLeadTarget || 0)},
        ${Number(body.conversionTarget || 0)}, ${Number(body.acquisitionTarget || 0)},
        ${Number(body.revenueTarget || 0)}, ${JSON.stringify(body.channels || [])}::jsonb,
        ${body.prepStartDate || null}, ${body.startDate || null}, ${body.launchDate || null},
        ${body.endDate || null}, ${body.reportingDate || null}, ${body.evaluationDate || null},
        ${Number(body.proposedBudget || 0)}, 0, 'pending',
        ${String(body.crmCampaignId || "")}, ${String(body.attributionMethod || "unattributed")}, 'draft'
      );
    `;
    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "campaign",
      entityId: id,
      action: "create",
      afterState: body,
    });
    return NextResponse.json({ success: true, id }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create campaign record" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => ({}));
  const ctx = await resolveStrategyTenant(request, body);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug, body);

  const action = String(body.action || "");
  const id = String(body.id || body.campaignId || "");
  if (!id) return NextResponse.json({ success: false, error: "campaign id is required" }, { status: 400 });

  try {
    if (action === "approve_budget") {
      if (!isMDOrAdmin(actor) && !isFinanceRole(actor)) {
        return NextResponse.json(
          { success: false, error: "Only MD, Admin, or Finance can approve campaign budgets." },
          { status: 403 }
        );
      }
      const approvedAmt = Number(body.approvedBudget ?? body.proposedBudget ?? 0);
      await sql`
        UPDATE strategy_campaigns
        SET approved_budget = ${approvedAmt},
            budget_approval_status = 'approved',
            budget_approved_by = ${actor.id},
            budget_approved_at = NOW(),
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "campaign_budget",
        entityId: id,
        action: "approve_budget",
        afterState: { approvedBudget: approvedAmt },
      });
      return NextResponse.json({ success: true });
    }

    if (action === "transition_status") {
      const nextStatus = String(body.status || "draft");
      if (["approved", "active", "scheduled"].includes(nextStatus) && !isExecutive(actor)) {
        return NextResponse.json({ success: false, error: "Only GM, MD, or Admin can approve or activate campaigns." }, { status: 403 });
      }
      await sql`
        UPDATE strategy_campaigns
        SET status = ${nextStatus}, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "campaign",
        entityId: id,
        action: `status_${nextStatus}`,
      });
      return NextResponse.json({ success: true });
    }

    if (action === "update_reporting") {
      if (!isExecutive(actor) && !isMarketingLead(actor)) {
        return NextResponse.json({ success: false, error: "Unauthorized to update campaign reporting." }, { status: 403 });
      }
      const reportedQualifiedLeads = Number(body.reportedQualifiedLeads ?? 0);
      const reportedConversions = Number(body.reportedConversions ?? 0);
      const reportedAcquisitions = Number(body.reportedAcquisitions ?? 0);
      await sql`
        UPDATE strategy_campaigns
        SET reported_qualified_leads = ${reportedQualifiedLeads},
            reported_conversions = ${reportedConversions},
            reported_acquisitions = ${reportedAcquisitions},
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "campaign",
        entityId: id,
        action: "update_reporting",
        afterState: { reportedQualifiedLeads, reportedConversions, reportedAcquisitions },
      });
      return NextResponse.json({ success: true });
    }

    if (action === "update_campaign") {
      if (!isExecutive(actor) && !isMarketingLead(actor)) {
        return NextResponse.json({ success: false, error: "Unauthorized to edit campaign." }, { status: 403 });
      }
      await sql`
        UPDATE strategy_campaigns
        SET name = COALESCE(NULLIF(${String(body.name || "").trim()}, ''), name),
            start_date = COALESCE(${body.startDate || null}, start_date),
            launch_date = COALESCE(${body.launchDate || null}, launch_date),
            end_date = COALESCE(${body.endDate || null}, end_date),
            actual_expenditure = COALESCE(${body.actualExpenditure !== undefined ? Number(body.actualExpenditure) : null}, actual_expenditure),
            committed_expenditure = COALESCE(${body.committedExpenditure !== undefined ? Number(body.committedExpenditure) : null}, committed_expenditure),
            crm_campaign_id = COALESCE(NULLIF(${String(body.crmCampaignId || "")}, ''), crm_campaign_id),
            attribution_method = COALESCE(NULLIF(${String(body.attributionMethod || "")}, ''), attribution_method),
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${id};
      `;
      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "campaign",
        entityId: id,
        action: "update_campaign",
        afterState: body,
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ success: false, error: "Unsupported campaign action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update campaign" },
      { status: 500 }
    );
  }
}
