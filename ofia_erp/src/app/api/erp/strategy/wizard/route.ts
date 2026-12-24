import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import {
  canManageDepartment,
  ensureDefaultCampaignCategories,
  fetchAccountingRevenueSummary,
  fetchHrSchedulingOverlay,
  isExecutive,
  isMarketingLead,
  isMDOrAdmin,
  recordStrategyAudit,
  resolveStrategyActor,
  resolveStrategyTenant,
} from "@/lib/strategy-db";

export const dynamic = "force-dynamic";

interface ValidationResult {
  valid: boolean;
  errors: Array<{ rule: number; code: string; message: string; stage: number }>;
  warnings: Array<{ code: string; message: string; stage: number }>;
}

function validateWizardPayload(
  payload: any,
  staff: Array<{ id: string }>,
  departments: Array<{ code: string }>
): ValidationResult {
  const errors: ValidationResult["errors"] = [];
  const warnings: ValidationResult["warnings"] = [];

  const staffIds = new Set(staff.map((s) => s.id));
  const deptCodes = new Set(departments.map((d) => d.code.toLowerCase()));

  const mission = payload?.mission || {};
  const businessLines = Array.isArray(payload?.businessLines) ? payload.businessLines : [];
  const objectives = Array.isArray(payload?.objectives) ? payload.objectives : [];
  const milestones = Array.isArray(payload?.milestones) ? payload.milestones : [];
  const campaigns = Array.isArray(payload?.campaigns) ? payload.campaigns : [];
  const deptMissions = Array.isArray(payload?.departmentMissions) ? payload.departmentMissions : [];
  const monthlyDeliverables = Array.isArray(payload?.monthlyDeliverables) ? payload.monthlyDeliverables : [];
  const assignments = Array.isArray(payload?.assignments) ? payload.assignments : [];
  const performanceRules = payload?.performanceRules || {};

  // Rule 1: Business-line financial allocations reconcile with company mission (unless unallocated permitted)
  const parentTarget = Number(mission.financialTarget || 0);
  const blSum = businessLines.reduce((sum: number, bl: any) => sum + Number(bl.annualTarget || 0), 0);
  if (parentTarget > 0 && businessLines.length === 0 && !mission.allowUnallocatedBalance) {
    errors.push({
      rule: 1,
      code: "MISSING_BUSINESS_LINES",
      message: "At least one business-line allocation is required to reconcile with the annual financial mission.",
      stage: 3,
    });
  } else if (parentTarget > 0 && Math.abs(blSum - parentTarget) > 0.01 && !mission.allowUnallocatedBalance) {
    errors.push({
      rule: 1,
      code: "ALLOCATION_MISMATCH",
      message: `Business-line allocations (${blSum.toLocaleString()}) do not reconcile with the annual mission target (${parentTarget.toLocaleString()}).`,
      stage: 3,
    });
  }

  // Rule 2: All strategic objectives have accountable owners
  if (!String(mission.title || "").trim()) {
    errors.push({
      rule: 2,
      code: "MISSING_MISSION_TITLE",
      message: "Annual strategic mission title is required.",
      stage: 2,
    });
  }
  if (!String(mission.ownerId || "").trim()) {
    errors.push({
      rule: 2,
      code: "MISSING_MISSION_OWNER",
      message: "Annual strategic mission must have an accountable owner.",
      stage: 2,
    });
  }
  for (const obj of objectives) {
    if (!String(obj.sponsorId || obj.ownerId || "").trim()) {
      errors.push({
        rule: 2,
        code: "OBJECTIVE_MISSING_OWNER",
        message: `Management objective "${obj.title || "Untitled"}" is missing an accountable owner.`,
        stage: 2,
      });
    }
  }

  // Rule 3: All approved departmental missions link to company objectives, business lines, or milestones
  for (const dm of deptMissions) {
    const hasMilestoneLink =
      Boolean(String(dm.milestoneId || "").trim()) ||
      (Array.isArray(dm.milestoneIds) && dm.milestoneIds.length > 0);
    if (!String(dm.objectiveId || "").trim() && !String(dm.businessLineId || "").trim() && !hasMilestoneLink) {
      errors.push({
        rule: 3,
        code: "DEPT_MISSION_UNLINKED",
        message: `Departmental mission for "${dm.departmentName || dm.departmentCode}" must link to a company objective, business line, or milestone.`,
        stage: 7,
      });
    }
  }

  // Rule 4 & 6: All published deliverables have measurable acceptance criteria & authorized reviewer
  for (const md of monthlyDeliverables) {
    if (!String(md.acceptanceCriteria || "").trim()) {
      errors.push({
        rule: 4,
        code: "DELIVERABLE_MISSING_CRITERIA",
        message: `Monthly deliverable "${md.title || "Untitled"}" requires measurable acceptance criteria.`,
        stage: 8,
      });
    }
    if (!String(md.reviewerId || "").trim()) {
      errors.push({
        rule: 6,
        code: "DELIVERABLE_MISSING_REVIEWER",
        message: `Monthly deliverable "${md.title || "Untitled"}" requires an authorized reviewer.`,
        stage: 8,
      });
    }
  }

  // Rule 5 & 6: Every assignment has an accountable owner, deadline, acceptance criteria, and reviewer
  for (const a of assignments) {
    if (!String(a.accountableOwnerId || "").trim()) {
      errors.push({
        rule: 5,
        code: "ASSIGNMENT_MISSING_OWNER",
        message: `Assignment "${a.title || "Untitled"}" must have one accountable owner.`,
        stage: 9,
      });
    }
    if (!String(a.dueDate || "").trim()) {
      errors.push({
        rule: 5,
        code: "ASSIGNMENT_MISSING_DEADLINE",
        message: `Assignment "${a.title || "Untitled"}" must have a deadline.`,
        stage: 9,
      });
    }
    if (!String(a.acceptanceCriteria || "").trim()) {
      errors.push({
        rule: 4,
        code: "ASSIGNMENT_MISSING_CRITERIA",
        message: `Assignment "${a.title || "Untitled"}" must have measurable acceptance criteria.`,
        stage: 9,
      });
    }
    if (!String(a.reviewerId || "").trim()) {
      errors.push({
        rule: 6,
        code: "ASSIGNMENT_MISSING_REVIEWER",
        message: `Assignment "${a.title || "Untitled"}" must have an authorized reviewer.`,
        stage: 9,
      });
    }
  }

  // Rule 7: Monthly checkpoints configured
  if (!performanceRules.checkpointOwnerPolicy || !performanceRules.scoringPolicyName) {
    errors.push({
      rule: 7,
      code: "MISSING_CHECKPOINT_POLICY",
      message: "Monthly operational checkpoint ownership and scoring policy must be configured.",
      stage: 10,
    });
  }

  // Rule 8: HR handoff rules configured
  if (performanceRules.hrReadOnlyHandoff === undefined || performanceRules.salarySeparatedFromIncentives !== true) {
    errors.push({
      rule: 8,
      code: "MISSING_HR_HANDOFF",
      message: "HR read-only quarterly appraisal handoff and salary/incentive separation rules must be confirmed.",
      stage: 10,
    });
  }

  // Rule 9: No invalid tenant or employee references exist
  const checkEmployeeRef = (id: string, label: string, stage: number) => {
    if (id && staffIds.size > 0 && !staffIds.has(id)) {
      errors.push({
        rule: 9,
        code: "INVALID_EMPLOYEE_REF",
        message: `${label} references an employee ID (${id}) not found in this tenant's HR directory.`,
        stage,
      });
    }
  };
  checkEmployeeRef(String(mission.ownerId || ""), "Annual Mission Owner", 2);
  checkEmployeeRef(String(mission.coordinatorId || ""), "Annual Mission Coordinator", 2);
  for (const a of assignments) {
    checkEmployeeRef(String(a.accountableOwnerId || ""), `Assignment "${a.title || "Untitled"}" owner`, 9);
    checkEmployeeRef(String(a.reviewerId || ""), `Assignment "${a.title || "Untitled"}" reviewer`, 9);
  }
  for (const obj of objectives) {
    if (obj.departmentCode && deptCodes.size > 0 && !deptCodes.has(String(obj.departmentCode).toLowerCase())) {
      errors.push({
        rule: 9,
        code: "INVALID_DEPARTMENT_REF",
        message: `Management objective "${obj.title || "Untitled"}" references unknown department "${obj.departmentCode}".`,
        stage: 2,
      });
    }
  }
  for (const dm of deptMissions) {
    if (dm.departmentCode && deptCodes.size > 0 && !deptCodes.has(String(dm.departmentCode).toLowerCase())) {
      errors.push({
        rule: 9,
        code: "INVALID_DEPARTMENT_REF",
        message: `Departmental mission references unknown department "${dm.departmentCode}".`,
        stage: 7,
      });
    }
  }

  // Non-blocking warnings (respecting anti-padding rule: do NOT require equal campaign counts)
  if (campaigns.length === 0) {
    warnings.push({
      code: "NO_CAMPAIGNS",
      message: "No marketing campaigns are scheduled yet (optional if commercial goals rely on non-campaign channels).",
      stage: 6,
    });
  }
  for (const c of campaigns) {
    if (!String(c.ownerId || "").trim()) {
      warnings.push({
        code: "CAMPAIGN_MISSING_OWNER",
        message: `Campaign "${c.name || "Untitled"}" does not have an assigned owner.`,
        stage: 6,
      });
    }
    if (!Array.isArray(c.milestones) || c.milestones.length === 0) {
      warnings.push({
        code: "CAMPAIGN_MISSING_MILESTONES",
        message: `Campaign "${c.name || "Untitled"}" has no campaign milestones defined.`,
        stage: 6,
      });
    }
  }
  if (milestones.length === 0) {
    warnings.push({
      code: "NO_QUARTERLY_MILESTONES",
      message: "No quarterly milestones have been added to the roadmap yet.",
      stage: 4,
    });
  }
  if (deptMissions.length === 0) {
    warnings.push({
      code: "NO_DEPT_MISSIONS",
      message: "No departmental missions have been configured yet.",
      stage: 7,
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export async function GET(request: Request) {
  const ctx = await resolveStrategyTenant(request);
  if (!ctx.ok) return ctx.response;
  const { tenantSlug, sql } = ctx;
  const actor = await resolveStrategyActor(request, sql, tenantSlug);

  try {
    const url = new URL(request.url);
    const fiscalYear = Number(url.searchParams.get("year") || new Date().getFullYear());

    // Fetch company profile from platform_tenants if reachable
    let companyProfile: { name: string; slug: string; industry: string } = {
      name: tenantSlug.toUpperCase(),
      slug: tenantSlug,
      industry: "",
    };
    const masterUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
    if (masterUrl) {
      try {
        const masterSql = neon(masterUrl);
        const rows = await masterSql`
          SELECT name, slug, COALESCE(industry, '') AS industry
          FROM platform_tenants
          WHERE LOWER(slug) = ${tenantSlug}
          LIMIT 1;
        `;
        if (rows.length > 0) {
          companyProfile = {
            name: String(rows[0].name || tenantSlug),
            slug: String(rows[0].slug || tenantSlug),
            industry: String(rows[0].industry || ""),
          };
        }
      } catch {
        // Non-fatal fallback
      }
    }

    const [
      drafts,
      missions,
      businessLines,
      objectives,
      milestones,
      campaigns,
      deptMissions,
      monthlyDeliverables,
      deliverables,
      scoringPolicies,
      approvalWorkflows,
      amendments,
      campaignCategories,
      hrOverlay,
    ] = await Promise.all([
      sql`SELECT * FROM strategy_wizard_drafts WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY updated_at DESC;`,
      sql`SELECT * FROM strategy_annual_missions WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY fiscal_year DESC, created_at DESC;`,
      sql`SELECT * FROM strategy_business_lines WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY name ASC;`,
      sql`SELECT * FROM strategy_objectives WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY quarter ASC NULLS FIRST, created_at DESC;`,
      sql`SELECT * FROM strategy_milestones WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY start_date ASC, due_date ASC;`,
      sql`SELECT * FROM strategy_campaigns WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY start_date ASC NULLS LAST, created_at DESC;`,
      sql`SELECT * FROM strategy_department_missions WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY department_name ASC;`,
      sql`SELECT * FROM strategy_monthly_deliverables WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY period_year DESC, period_month ASC;`,
      sql`SELECT * FROM strategy_deliverables WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY due_date ASC;`,
      sql`SELECT * FROM strategy_scoring_policies WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY is_default DESC, created_at DESC;`,
      sql`SELECT * FROM strategy_approval_workflows WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC;`,
      sql`SELECT * FROM strategy_plan_amendments WHERE LOWER(tenant_slug) = ${tenantSlug} ORDER BY created_at DESC LIMIT 100;`,
      ensureDefaultCampaignCategories(sql, tenantSlug),
      fetchHrSchedulingOverlay(sql, tenantSlug, fiscalYear),
    ]);

    let departments: any[] = [];
    try {
      const deptRows = await sql`
        SELECT code, name, COALESCE(head, '') AS head, COALESCE("headCount", 0) AS "headCount"
        FROM "Department"
        WHERE LOWER("tenantSlug") = ${tenantSlug}
        ORDER BY name ASC;
      `;
      departments = deptRows.map((d: any) => ({
        code: String(d.code),
        name: String(d.name),
        head: String(d.head || ""),
        headCount: Number(d.headCount || 0),
      }));
    } catch {
      departments = [];
    }

    let staff: any[] = [];
    try {
      const userRows = await sql`
        SELECT id, name, email, role, COALESCE(department, '') AS department, COALESCE(designation, '') AS designation
        FROM "User"
        WHERE LOWER("tenantSlug") = ${tenantSlug}
        ORDER BY name ASC;
      `;
      staff = userRows.map((u: any) => ({
        id: String(u.id),
        name: String(u.name || u.email),
        email: String(u.email || ""),
        role: String(u.role || "employee").toLowerCase(),
        department: String(u.department || ""),
        designation: String(u.designation || ""),
      }));
    } catch {
      staff = [];
    }

    let crmCampaigns: any[] = [];
    try {
      crmCampaigns = await sql`
        SELECT id, name, status, COALESCE(pipeline_value, 0) AS pipeline_value,
               COALESCE(prospects_count, 0) AS prospects_count,
               COALESCE(sent_count, 0) AS sent_count,
               COALESCE(replies_count, 0) AS replies_count,
               COALESCE(meetings_count, 0) AS meetings_count
        FROM crm_campaigns
        WHERE LOWER(tenant_slug) = ${tenantSlug}
        ORDER BY created_at DESC
        LIMIT 100;
      `;
    } catch {
      crmCampaigns = [];
    }

    let accountingBudgets: any[] = [];
    try {
      accountingBudgets = await sql`
        SELECT id, name, department, fiscal_year, category, proposed_amount, approved_amount, committed_amount, actual_amount, status
        FROM accounting_budgets
        WHERE LOWER(tenant_slug) = ${tenantSlug}
        ORDER BY created_at DESC;
      `;
    } catch {
      accountingBudgets = [];
    }

    const accountingRevenue = await fetchAccountingRevenueSummary(sql, tenantSlug, businessLines);

    return NextResponse.json({
      success: true,
      actor,
      companyProfile,
      drafts,
      activeMissions: missions,
      businessLines,
      objectives,
      milestones,
      campaigns,
      departmentMissions: deptMissions,
      monthlyDeliverables,
      deliverables,
      scoringPolicies,
      approvalWorkflows,
      amendments,
      departments,
      staff,
      campaignCategories,
      crmCampaigns,
      accountingBudgets,
      accountingRevenue,
      hrOverlay,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load Annual Mission Setup Wizard data" },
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

  const canFullWizard = isExecutive(actor);
  const canCampaignStage = isMarketingLead(actor);
  const isDeptHead = actor.role === "manager";

  if (!canFullWizard && !canCampaignStage && !isDeptHead) {
    return NextResponse.json(
      { success: false, error: "You are not authorized to save Annual Mission Setup Wizard drafts." },
      { status: 403 }
    );
  }

  try {
    const draftId = String(body.id || "").trim() || `wiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const fiscalYear = Number(body.fiscalYear || new Date().getFullYear());
    const planMode = body.planMode === "ongoing_management" ? "ongoing_management" : "initial_setup";
    const currentStage = Math.min(11, Math.max(1, Number(body.currentStage || 1)));
    const completedStages = Array.isArray(body.completedStages) ? body.completedStages : [];
    const delegatedDepartments = body.delegatedDepartments && typeof body.delegatedDepartments === "object"
      ? body.delegatedDepartments
      : {};
    const incomingPayload = body.draftPayload && typeof body.draftPayload === "object" ? body.draftPayload : {};

    const existingRows = await sql`
      SELECT * FROM strategy_wizard_drafts
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${draftId}
      LIMIT 1;
    `;

    if (existingRows.length > 0) {
      const prev = existingRows[0];
      if (prev.status === "active") {
        return NextResponse.json(
          { success: false, error: "Activated plans are immutable. Use Ongoing Plan Management amendments instead." },
          { status: 409 }
        );
      }

      let mergedPayload = incomingPayload;
      if (!canFullWizard) {
        const base = prev.draft_payload && typeof prev.draft_payload === "object" ? prev.draft_payload : {};
        if (canCampaignStage) {
          // Marketing lead may only update Stage 06 campaigns
          mergedPayload = { ...base, campaigns: incomingPayload.campaigns ?? base.campaigns ?? [] };
        } else if (isDeptHead) {
          // Department head may only update their own department's Stages 07-09 entries
          const actorDept = actor.department;
          if (!canManageDepartment(actor, actorDept)) {
            return NextResponse.json({ success: false, error: "Forbidden outside your department." }, { status: 403 });
          }
          const filterOwnDept = (arr: any[], prevArr: any[]) => {
            const others = (Array.isArray(prevArr) ? prevArr : []).filter(
              (item) => String(item.departmentCode || "").toLowerCase() !== actorDept.toLowerCase()
            );
            const own = (Array.isArray(arr) ? arr : []).filter(
              (item) => String(item.departmentCode || "").toLowerCase() === actorDept.toLowerCase()
            );
            return [...others, ...own];
          };
          // Department head may only update their own department's Stages 08-09 deliverables & assignments
          // (objectives and departmental missions are owned exclusively by Executive Management)
          mergedPayload = {
            ...base,
            monthlyDeliverables: filterOwnDept(incomingPayload.monthlyDeliverables, base.monthlyDeliverables),
            assignments: filterOwnDept(incomingPayload.assignments, base.assignments),
          };
        }
      }

      await sql`
        UPDATE strategy_wizard_drafts
        SET fiscal_year = ${fiscalYear},
            plan_mode = ${planMode},
            current_stage = ${currentStage},
            completed_stages = ${JSON.stringify(completedStages)}::jsonb,
            delegated_departments = ${JSON.stringify(delegatedDepartments)}::jsonb,
            draft_payload = ${JSON.stringify(mergedPayload)}::jsonb,
            last_saved_by = ${actor.id},
            updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${draftId};
      `;
    } else {
      if (!canFullWizard) {
        return NextResponse.json(
          { success: false, error: "Only General Manager, MD, or Admin can initialize a new Annual Mission draft." },
          { status: 403 }
        );
      }
      await sql`
        INSERT INTO strategy_wizard_drafts (
          id, tenant_slug, mission_id, fiscal_year, plan_mode, current_stage,
          completed_stages, delegated_departments, draft_payload, last_saved_by, status
        ) VALUES (
          ${draftId}, ${tenantSlug}, ${String(body.missionId || "")}, ${fiscalYear}, ${planMode}, ${currentStage},
          ${JSON.stringify(completedStages)}::jsonb, ${JSON.stringify(delegatedDepartments)}::jsonb,
          ${JSON.stringify(incomingPayload)}::jsonb, ${actor.id}, 'draft'
        );
      `;
    }

    await recordStrategyAudit(sql, tenantSlug, {
      actorId: actor.id,
      actorRole: actor.role,
      entityType: "wizard_draft",
      entityId: draftId,
      action: "save_draft",
      afterState: { currentStage, planMode, fiscalYear },
    });

    return NextResponse.json({ success: true, id: draftId });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save wizard draft" },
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
  const draftId = String(body.draftId || body.id || "");

  try {
    // Ongoing Plan Management: Propose / Approve / Reject Amendment
    if (action === "propose_amendment") {
      if (!isExecutive(actor) && !isMarketingLead(actor)) {
        return NextResponse.json({ success: false, error: "Unauthorized to propose plan amendment." }, { status: 403 });
      }
      const amendId = `amend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO strategy_plan_amendments (
          id, tenant_slug, mission_id, entity_type, entity_id, field_name,
          previous_value, new_value, changed_by_id, changed_by_name, reason, approval_status
        ) VALUES (
          ${amendId}, ${tenantSlug}, ${String(body.missionId || "")},
          ${String(body.entityType || "annual_mission")}, ${String(body.entityId || body.missionId || "")},
          ${String(body.fieldName || "financial_target")},
          ${JSON.stringify(body.previousValue ?? null)}::jsonb,
          ${JSON.stringify(body.newValue ?? null)}::jsonb,
          ${actor.id}, ${actor.name}, ${String(body.reason || "")}, 'pending'
        );
      `;
      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "plan_amendment",
        entityId: amendId,
        action: "propose_amendment",
        afterState: body,
        reason: String(body.reason || ""),
      });
      return NextResponse.json({ success: true, id: amendId });
    }

    if (action === "approve_amendment" || action === "reject_amendment") {
      if (!isMDOrAdmin(actor)) {
        return NextResponse.json(
          { success: false, error: "Only the Managing Director or Admin can approve or reject strategic plan amendments." },
          { status: 403 }
        );
      }
      const amendId = String(body.amendmentId || "");
      const decision = action === "approve_amendment" ? "approved" : "rejected";
      const rows = await sql`
        SELECT * FROM strategy_plan_amendments
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${amendId}
        LIMIT 1;
      `;
      if (rows.length === 0) {
        return NextResponse.json({ success: false, error: "Amendment not found." }, { status: 404 });
      }
      const amend = rows[0];
      await sql`
        UPDATE strategy_plan_amendments
        SET approval_status = ${decision}, approved_by_id = ${actor.id}, approved_at = NOW(), updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${amendId};
      `;

      // Apply approved amendment to live mission or business line
      if (decision === "approved" && amend.entity_type === "annual_mission" && amend.field_name === "financial_target") {
        await sql`
          UPDATE strategy_annual_missions
          SET financial_target = ${Number(amend.new_value || 0)}, updated_at = NOW()
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${amend.entity_id};
        `;
      } else if (decision === "approved" && amend.entity_type === "business_line" && amend.field_name === "annual_target") {
        await sql`
          UPDATE strategy_business_lines
          SET annual_target = ${Number(amend.new_value || 0)}, updated_at = NOW()
          WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${amend.entity_id};
        `;
      }

      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "plan_amendment",
        entityId: amendId,
        action,
        beforeState: amend.previous_value,
        afterState: amend.new_value,
        reason: amend.reason,
      });
      return NextResponse.json({ success: true });
    }

    // Wizard Draft Workflow Actions
    if (!draftId) {
      return NextResponse.json({ success: false, error: "draftId is required" }, { status: 400 });
    }
    const draftRows = await sql`
      SELECT * FROM strategy_wizard_drafts
      WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${draftId}
      LIMIT 1;
    `;
    if (draftRows.length === 0) {
      return NextResponse.json({ success: false, error: "Wizard draft not found" }, { status: 404 });
    }
    const draft = draftRows[0];
    const payload = draft.draft_payload || {};

    const [staffRows, deptRows] = await Promise.all([
      sql`SELECT id FROM "User" WHERE LOWER("tenantSlug") = ${tenantSlug};`.catch(() => []),
      sql`SELECT code FROM "Department" WHERE LOWER("tenantSlug") = ${tenantSlug};`.catch(() => []),
    ]);

    if (action === "submit_for_review") {
      if (!isExecutive(actor)) {
        return NextResponse.json({ success: false, error: "Only GM, MD, or Admin can submit the annual plan for review." }, { status: 403 });
      }
      const validation = validateWizardPayload(payload, staffRows, deptRows);
      if (!validation.valid) {
        return NextResponse.json(
          { success: false, error: "Annual plan failed pre-submission validation checks.", validation },
          { status: 422 }
        );
      }

      const approvalId = `pappr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO strategy_plan_approvals (
          id, tenant_slug, mission_id, wizard_draft_id, submitted_by_id, decision, checklist_snapshot
        ) VALUES (
          ${approvalId}, ${tenantSlug}, ${String(draft.mission_id || "")}, ${draftId}, ${actor.id}, 'pending',
          ${JSON.stringify(validation)}::jsonb
        );
      `;
      await sql`
        UPDATE strategy_wizard_drafts
        SET status = 'submitted_for_review', updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${draftId};
      `;
      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "wizard_draft",
        entityId: draftId,
        action: "submit_for_review",
      });
      return NextResponse.json({ success: true, approvalId, validation });
    }

    if (action === "request_changes" || action === "archive") {
      if (!isMDOrAdmin(actor)) {
        return NextResponse.json({ success: false, error: "Only Managing Director or Admin can perform this action." }, { status: 403 });
      }
      const nextStatus = action === "archive" ? "archived" : "draft";
      await sql`
        UPDATE strategy_wizard_drafts
        SET status = ${nextStatus}, updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${draftId};
      `;
      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "wizard_draft",
        entityId: draftId,
        action,
        reason: String(body.notes || ""),
      });
      return NextResponse.json({ success: true });
    }

    if (action === "approve_and_activate") {
      if (!isMDOrAdmin(actor)) {
        return NextResponse.json(
          { success: false, error: "Only the Managing Director or Admin can approve and activate the annual strategic plan." },
          { status: 403 }
        );
      }

      const validation = validateWizardPayload(payload, staffRows, deptRows);
      if (!validation.valid) {
        return NextResponse.json(
          { success: false, error: "Cannot activate annual plan until all 9 validation rules pass.", validation },
          { status: 422 }
        );
      }

      const missionInput = payload.mission || {};
      const missionId = String(draft.mission_id || missionInput.id || `mis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
      const fiscalYear = Number(draft.fiscal_year || missionInput.fiscalYear || new Date().getFullYear());

      // Materialize canonical Annual Mission with immutable snapshot
      await sql`
        INSERT INTO strategy_annual_missions (
          id, tenant_slug, fiscal_year, title, description, plan_mode, period_start_date, period_end_date,
          currency, financial_target, measurement_source, allow_unallocated_balance,
          executive_sponsor_id, executive_sponsor_name, coordinated_by_gm_id,
          approved_by_md_id, approved_at, activated_by, activated_at, published_version_snapshot, status
        ) VALUES (
          ${missionId}, ${tenantSlug}, ${fiscalYear},
          ${String(missionInput.title || "").trim()}, ${String(missionInput.description || "")},
          ${String(draft.plan_mode || "initial_setup")},
          ${missionInput.startDate || null}, ${missionInput.endDate || null},
          ${String(missionInput.currency || "NGN")}, ${Number(missionInput.financialTarget || 0)},
          ${String(missionInput.measurementSource || "accounting_verified_collections")},
          ${Boolean(missionInput.allowUnallocatedBalance)},
          ${String(missionInput.ownerId || actor.id)}, ${String(missionInput.ownerName || actor.name)},
          ${String(missionInput.coordinatorId || draft.last_saved_by || "")},
          ${actor.id}, NOW(), ${actor.id}, NOW(), ${JSON.stringify(payload)}::jsonb, 'active'
        )
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          financial_target = EXCLUDED.financial_target,
          approved_by_md_id = ${actor.id},
          approved_at = NOW(),
          activated_by = ${actor.id},
          activated_at = NOW(),
          published_version_snapshot = ${JSON.stringify(payload)}::jsonb,
          status = 'active',
          updated_at = NOW();
      `;

      // Materialize Business Lines
      const businessLines = Array.isArray(payload.businessLines) ? payload.businessLines : [];
      for (const bl of businessLines) {
        const blId = String(bl.id || `bl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        await sql`
          INSERT INTO strategy_business_lines (
            id, tenant_slug, mission_id, code, name, description, annual_target,
            revenue_streams, supporting_departments, product_categories,
            owner_id, owner_name, revenue_measurement_source, accounting_dimension_tag, status
          ) VALUES (
            ${blId}, ${tenantSlug}, ${missionId}, ${String(bl.code || bl.name || blId).toUpperCase().slice(0, 64)},
            ${String(bl.name || "").trim()}, ${String(bl.description || "")}, ${Number(bl.annualTarget || 0)},
            ${JSON.stringify(bl.revenueStreams || [])}::jsonb, ${JSON.stringify(bl.supportingDepartments || [])}::jsonb,
            ${JSON.stringify(bl.productCategories || [])}::jsonb,
            ${String(bl.ownerId || "")}, ${String(bl.ownerName || "")},
            ${String(bl.revenueMeasurementSource || "accounting_verified_collections")},
            ${String(bl.accountingDimensionTag || bl.code || "").toLowerCase()}, 'active'
          )
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            annual_target = EXCLUDED.annual_target,
            revenue_streams = EXCLUDED.revenue_streams,
            updated_at = NOW();
        `;
      }

      // Materialize Objectives
      const objectives = Array.isArray(payload.objectives) ? payload.objectives : [];
      for (const obj of objectives) {
        const objId = String(obj.id || `obj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        await sql`
          INSERT INTO strategy_objectives (
            id, tenant_slug, mission_id, business_line_id, department_code, quarter, objective_type,
            title, description, success_indicators, target_value, unit, weight,
            start_date, end_date, measurement_source, priority, supporting_evidence, sponsor_id, status
          ) VALUES (
            ${objId}, ${tenantSlug}, ${missionId}, ${String(obj.businessLineId || "")},
            ${String(obj.departmentCode || "")},
            ${obj.quarter ? Number(obj.quarter) : null}, ${String(obj.objectiveType || "non_financial")},
            ${String(obj.title || "").trim()}, ${String(obj.description || "")},
            ${JSON.stringify(obj.successIndicators || [])}::jsonb,
            ${Number(obj.targetValue || 0)}, ${String(obj.unit || "")}, ${Number(obj.weight || 0)},
            ${obj.startDate || null}, ${obj.endDate || null}, ${String(obj.measurementSource || "")},
            ${String(obj.priority || "medium")}, ${JSON.stringify(obj.supportingEvidence || [])}::jsonb,
            ${String(obj.sponsorId || obj.ownerId || actor.id)}, 'active'
          )
          ON CONFLICT (id) DO NOTHING;
        `;
      }

      // Materialize Quarterly Milestones
      const milestones = Array.isArray(payload.milestones) ? payload.milestones : [];
      for (const ms of milestones) {
        const msId = String(ms.id || `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        await sql`
          INSERT INTO strategy_milestones (
            id, tenant_slug, mission_id, business_line_id, objective_id, department_code, category,
            title, description, expected_outcome, target_value, supporting_departments,
            acceptance_criteria, is_confirmed_deadline, start_date, due_date, predecessor_milestone_id, owner_id, status, subtasks
          ) VALUES (
            ${msId}, ${tenantSlug}, ${missionId}, ${String(ms.businessLineId || "")}, ${String(ms.objectiveId || "")},
            ${String(ms.departmentCode || "")}, ${String(ms.category || "quarterly_milestone")},
            ${String(ms.title || "").trim()}, ${String(ms.description || "")}, ${String(ms.expectedOutcome || "")},
            ${Number(ms.targetValue || 0)}, ${JSON.stringify(ms.supportingDepartments || [])}::jsonb,
            ${String(ms.acceptanceCriteria || "")}, ${Boolean(ms.isConfirmedDeadline)},
            ${ms.startDate || ms.dueDate || `${fiscalYear}-01-01`}, ${ms.dueDate || `${fiscalYear}-12-31`},
            ${String(ms.predecessorMilestoneId || "")}, ${String(ms.ownerId || actor.id)}, ${String(ms.status || "planned")},
            ${JSON.stringify(Array.isArray(ms.subtasks) ? ms.subtasks : [])}::jsonb
          )
          ON CONFLICT (id) DO NOTHING;
        `;
      }

      // Materialize Marketing Campaigns (proposed budgets NEVER auto-approved)
      const campaigns = Array.isArray(payload.campaigns) ? payload.campaigns : [];
      for (const camp of campaigns) {
        const campId = String(camp.id || `camp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        await sql`
          INSERT INTO strategy_campaigns (
            id, tenant_slug, mission_id, business_line_id, objective_id, quarter,
            reference_number, name, category_id, description, promoted_product_service,
            owner_id, owner_name, supporting_departments, planning_year, expected_kpi_contribution,
            target_audience, target_segment, geographic_territory, priority,
            customer_problem, value_proposition, offer, desired_action, landing_page_url, cta,
            primary_objective, expected_reach, lead_target, qualified_lead_target, conversion_target,
            acquisition_target, revenue_target, other_kpis, channels,
            pre_launch_start_date, start_date, launch_date, end_date, content_publication_dates,
            reporting_date, evaluation_date, proposed_budget, approved_budget, channel_budget_allocation,
            budget_approval_status, crm_campaign_id, attribution_method, status
          ) VALUES (
            ${campId}, ${tenantSlug}, ${missionId}, ${String(camp.businessLineId || "")}, ${String(camp.objectiveId || "")},
            ${camp.quarter ? Number(camp.quarter) : null}, ${String(camp.referenceNumber || "")},
            ${String(camp.name || "").trim()}, ${String(camp.categoryId || "")}, ${String(camp.description || "")},
            ${String(camp.productService || "")}, ${String(camp.ownerId || "")}, ${String(camp.ownerName || "")},
            ${JSON.stringify(camp.supportingDepartments || [])}::jsonb, ${fiscalYear},
            ${String(camp.expectedStrategicContribution || "")}, ${String(camp.targetAudience || "")},
            ${String(camp.targetSegment || "")}, ${String(camp.geographicMarket || "")}, ${String(camp.priority || "medium")},
            ${String(camp.customerProblem || "")}, ${String(camp.valueProposition || "")}, ${String(camp.offer || "")},
            ${String(camp.desiredAction || "")}, ${String(camp.landingPageUrl || "")}, ${String(camp.cta || "")},
            ${String(camp.primaryObjective || "")}, ${Number(camp.expectedReach || 0)},
            ${Number(camp.leadTarget || 0)}, ${Number(camp.qualifiedLeadTarget || 0)},
            ${Number(camp.conversionTarget || 0)}, ${Number(camp.acquisitionTarget || 0)},
            ${Number(camp.revenueTarget || 0)}, ${JSON.stringify(camp.otherKpis || [])}::jsonb,
            ${JSON.stringify(camp.channels || [])}::jsonb,
            ${camp.prepStartDate || null}, ${camp.startDate || null}, ${camp.launchDate || null}, ${camp.endDate || null},
            ${JSON.stringify(camp.contentPublicationDates || [])}::jsonb,
            ${camp.reportingDate || null}, ${camp.evaluationDate || null},
            ${Number(camp.proposedBudget || 0)}, 0, ${JSON.stringify(camp.channelBudgetAllocation || {})}::jsonb,
            'pending', ${String(camp.crmCampaignId || "")}, ${String(camp.attributionMethod || "unattributed")},
            ${String(camp.status === "scheduled" ? "scheduled" : "approved")}
          )
          ON CONFLICT (id) DO NOTHING;
        `;

        const cMilestones = Array.isArray(camp.milestones) ? camp.milestones : [];
        for (const cm of cMilestones) {
          const cmId = String(cm.id || `cms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
          await sql`
            INSERT INTO strategy_campaign_milestones (
              id, tenant_slug, campaign_id, milestone_type, title, due_date, owner_id, status
            ) VALUES (
              ${cmId}, ${tenantSlug}, ${campId}, ${String(cm.type || "milestone")},
              ${String(cm.title || "").trim()}, ${cm.dueDate || null}, ${String(camp.ownerId || "")}, 'planned'
            )
            ON CONFLICT (id) DO NOTHING;
          `;
        }
      }

      // Materialize Departmental Missions
      const deptMissions = Array.isArray(payload.departmentMissions) ? payload.departmentMissions : [];
      for (const dm of deptMissions) {
        const dmId = String(dm.id || `dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        await sql`
          INSERT INTO strategy_department_missions (
            id, tenant_slug, mission_id, business_line_id, objective_id, milestone_id,
            department_code, department_name, mission_statement, department_head_id, department_head_name,
            proposal_status, approved_by, approved_at, quarterly_targets
          ) VALUES (
            ${dmId}, ${tenantSlug}, ${missionId}, ${String(dm.businessLineId || "")}, ${String(dm.objectiveId || "")},
            ${String(dm.milestoneId || (Array.isArray(dm.milestoneIds) ? dm.milestoneIds[0] : "") || "")},
            ${String(dm.departmentCode || "")}, ${String(dm.departmentName || "")}, ${String(dm.missionStatement || "")},
            ${String(dm.departmentHeadId || actor.id)}, ${String(dm.departmentHeadName || "")},
            'approved', ${actor.id}, NOW(), ${JSON.stringify(dm.quarterlyTargets || {})}::jsonb
          )
          ON CONFLICT (id) DO NOTHING;
        `;
      }

      // Materialize Monthly Deliverables
      const monthlyDeliverables = Array.isArray(payload.monthlyDeliverables) ? payload.monthlyDeliverables : [];
      for (const md of monthlyDeliverables) {
        const mdId = String(md.id || `mdel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        await sql`
          INSERT INTO strategy_monthly_deliverables (
            id, tenant_slug, department_mission_id, department_code, campaign_id, milestone_id, milestone_subtask_id,
            period_year, period_month, title, description, deliverable_type, recurrence_type,
            target_value, unit, weight, suggested_owner_id, reviewer_id, due_date,
            acceptance_criteria, evidence_requirements, dependencies, priority, delegated_to_dept_head, proposal_status
          ) VALUES (
            ${mdId}, ${tenantSlug}, ${String(md.departmentMissionId || "")}, ${String(md.departmentCode || "")},
            ${String(md.campaignId || "")}, ${String(md.milestoneId || "")}, ${String(md.milestoneSubtaskId || "")},
            ${Number(md.year || fiscalYear)}, ${Number(md.month || 1)},
            ${String(md.title || "").trim()}, ${String(md.description || "")},
            ${String(md.deliverableType || "quantitative")}, ${String(md.recurrenceType || "one_time")},
            ${Number(md.targetValue || 0)}, ${String(md.unit || "")}, ${Number(md.weight || 0)},
            ${String(md.proposedOwnerId || "")}, ${String(md.reviewerId || "")}, ${md.dueDate || null},
            ${String(md.acceptanceCriteria || "")}, ${String(md.evidenceRequirements || "")},
            ${JSON.stringify(md.dependencies || [])}::jsonb, ${String(md.priority || "medium")},
            ${Boolean(md.delegatedToDeptHead)}, 'approved'
          )
          ON CONFLICT (id) DO NOTHING;
        `;
      }

      // Materialize Individual Assignments (Single Source of Truth -> Employee/Manager/GM Portals)
      const assignments = Array.isArray(payload.assignments) ? payload.assignments : [];
      for (const a of assignments) {
        const aId = String(a.id || `del-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
        await sql`
          INSERT INTO strategy_deliverables (
            id, tenant_slug, department_mission_id, monthly_deliverable_id, campaign_id, department_code,
            milestone_id, milestone_subtask_id, title, description, expected_outputs, acceptance_criteria, evidence_requirements,
            deliverable_type, planned_target_value, planned_target_unit, weight,
            accountable_owner_id, accountable_owner_name, reviewer_id, created_by_id,
            priority, status, start_date, due_date
          ) VALUES (
            ${aId}, ${tenantSlug}, ${String(a.departmentMissionId || "")}, ${String(a.monthlyDeliverableId || "")},
            ${String(a.campaignId || "")}, ${String(a.departmentCode || "")}, ${String(a.milestoneId || "")},
            ${String(a.milestoneSubtaskId || "")},
            ${String(a.title || "").trim()}, ${String(a.description || "")}, ${String(a.expectedResult || "")},
            ${String(a.acceptanceCriteria || "")}, ${String(a.evidenceRequirements || "")},
            ${String(a.measurementType || "quantitative")}, ${Number(a.targetValue || 0)}, ${String(a.unit || "")},
            ${Number(a.weight || 10)}, ${String(a.accountableOwnerId || "")}, ${String(a.accountableOwnerName || "")},
            ${String(a.reviewerId || "")}, ${actor.id}, ${String(a.priority || "medium")},
            'not_started', ${a.startDate || null}, ${a.dueDate || `${fiscalYear}-12-31`}
          )
          ON CONFLICT (id) DO NOTHING;
        `;

        const collaborators = Array.isArray(a.collaboratorIds) ? a.collaboratorIds : [];
        for (const collabId of collaborators) {
          const cId = `dcon-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          await sql`
            INSERT INTO strategy_deliverable_contributors (
              id, tenant_slug, deliverable_id, user_id, contribution_role
            ) VALUES (
              ${cId}, ${tenantSlug}, ${aId}, ${String(collabId)}, 'Collaborator'
            )
            ON CONFLICT (tenant_slug, deliverable_id, user_id) DO NOTHING;
          `;
        }
      }

      // Materialize Scoring Policy
      const perf = payload.performanceRules || {};
      if (perf.scoringPolicyName) {
        const polId = `spol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await sql`
          INSERT INTO strategy_scoring_policies (
            id, tenant_slug, name, dimension_weights, eligibility_bands, quarterly_hr_weights, is_default
          ) VALUES (
            ${polId}, ${tenantSlug}, ${String(perf.scoringPolicyName)},
            ${JSON.stringify(perf.dimensionWeights || { deliverables: 50, quality: 20, timeliness: 15, reporting: 10, collaboration: 5 })}::jsonb,
            ${JSON.stringify(perf.eligibilityBands || [])}::jsonb,
            ${JSON.stringify(perf.quarterlyHrWeights || { delivery: 40, quality: 20, reliability: 15, teamwork: 10, development: 15 })}::jsonb,
            TRUE
          );
        `;
      }

      await sql`
        UPDATE strategy_wizard_drafts
        SET mission_id = ${missionId}, status = 'active', updated_at = NOW()
        WHERE LOWER(tenant_slug) = ${tenantSlug} AND id = ${draftId};
      `;

      const approvalId = `pappr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await sql`
        INSERT INTO strategy_plan_approvals (
          id, tenant_slug, mission_id, wizard_draft_id, submitted_by_id, reviewer_id, decision, checklist_snapshot, decision_notes, decided_at
        ) VALUES (
          ${approvalId}, ${tenantSlug}, ${missionId}, ${draftId}, ${String(draft.last_saved_by || actor.id)},
          ${actor.id}, 'approved', ${JSON.stringify(validation)}::jsonb, ${String(body.notes || "Approved and activated")}, NOW()
        );
      `;

      await recordStrategyAudit(sql, tenantSlug, {
        actorId: actor.id,
        actorRole: actor.role,
        entityType: "annual_mission",
        entityId: missionId,
        action: "approve_and_activate",
        afterState: { draftId, fiscalYear, validation },
        reason: String(body.notes || "Annual plan approved and activated"),
      });

      return NextResponse.json({ success: true, missionId, validation });
    }

    return NextResponse.json({ success: false, error: "Unsupported wizard action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to process wizard action" },
      { status: 500 }
    );
  }
}
