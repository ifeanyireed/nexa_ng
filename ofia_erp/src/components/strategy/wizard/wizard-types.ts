export type WizardStageKey = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type PlanMode = "initial_setup" | "ongoing_management";

export interface WizardStageDef {
  stage: WizardStageKey;
  shortTitle: string;
  title: string;
  subtitle: string;
}

export const WIZARD_STAGES: WizardStageDef[] = [
  { stage: 1, shortTitle: "Company Profile", title: "Company Profile & Planning Period", subtitle: "Verify org structure, planning year, and add missing departments or people." },
  { stage: 2, shortTitle: "Annual Mission", title: "Annual Strategic Mission", subtitle: "Define the parent company revenue mission and management objectives." },
  { stage: 3, shortTitle: "Business Lines", title: "Business-Line Objectives & Revenue Allocation", subtitle: "Allocate targets across business lines and product streams." },
  { stage: 4, shortTitle: "Quarterly Roadmap", title: "Quarterly Roadmap", subtitle: "Distribute seasonal targets across Q1–Q4 and flag confirmed deadlines." },
  { stage: 5, shortTitle: "Mission Calendar", title: "Annual Mission Calendar", subtitle: "Review the generated timeline alongside read-only HR holidays and leave." },
  { stage: 6, shortTitle: "Campaign Calendar", title: "Marketing & Campaign Calendar", subtitle: "Plan annual campaigns, channels, timelines, and proposed budgets across business lines." },
  { stage: 7, shortTitle: "Dept Missions", title: "Departmental Missions", subtitle: "Connect departments to objectives and convert campaign milestones into deliverables." },
  { stage: 8, shortTitle: "Monthly Deliverables", title: "Monthly Deliverables", subtitle: "Structure 12-month departmental deliverables or delegate planning to department heads." },
  { stage: 9, shortTitle: "Assignments", title: "Individual Assignments", subtitle: "Assign single accountable owners, reviewers, deadlines, and acceptance criteria." },
  { stage: 10, shortTitle: "Verification Rules", title: "Performance & Verification Rules", subtitle: "Configure checkpoint ownership, scoring policy, and read-only HR handoff." },
  { stage: 11, shortTitle: "Review & Activate", title: "Review, Approval & Activation", subtitle: "Validate the complete annual plan, obtain MD approval, and activate." },
];

export const QUESTION_PLACEHOLDERS = {
  planningYear: "Which planning year are you setting up? (e.g., 2027)",
  missionTitle: "What is your primary annual mission? (e.g., What overarching goal defines success this year?)",
  missionDescription: "Why does this mission matter, and what strategic shift will it achieve?",
  financialTarget: "What total verified revenue target are you aiming to collect this year?",
  objectiveTitle: "What management or operational outcome must the company achieve this year?",
  objectiveCriteria: "How will management verify that this objective has been achieved?",
  businessLineName: "Which business line or product group will contribute to the annual target?",
  businessLineCode: "What short code identifies this business line in Accounting? (e.g., short tag)",
  businessLineStream: "Which product or service streams sit under this business line without adding extra company-level targets?",
  milestoneTitle: "What key milestone must be reached this quarter? (e.g., What launch, release, or readiness date matters most?)",
  milestoneOutcome: "What tangible outcome will exist once this milestone is completed?",
  milestoneCriteria: "What measurable proof will confirm this milestone is complete?",
  milestoneSubtask: "What concrete sub-task or step must be completed for this milestone?",
  campaignName: "Which strategic campaign or seasonal initiative will support this business-line objective?",
  campaignDescription: "What commercial or brand outcome is this campaign designed to achieve?",
  campaignAudience: "Which specific customer segment or market group is this campaign targeting?",
  campaignOffer: "What core value proposition or offer is being presented to prospects?",
  campaignPrimaryObjective: "What primary measurable outcome defines success for this campaign?",
  campaignBudget: "What proposed budget is requested for this campaign (subject to formal approval)?",
  deptMissionStatement: "How will this department directly advance the company's annual mission?",
  deptSuccessCriteria: "What measurable standards define success for this department this year?",
  monthlyDeliverableTitle: "What measurable output must this department deliver this month?",
  monthlyDeliverableCriteria: "How will the reviewer verify that this monthly deliverable is complete?",
  monthlyDeliverableEvidence: "What verifiable link, document, CRM, or Accounting record proves completion?",
  assignmentTitle: "What exact result is this person accountable for delivering, and by when?",
  assignmentResult: "What concrete output or metric is expected from this assignment?",
  assignmentCriteria: "What acceptance criteria must be met before the reviewer approves?",
  assignmentEvidence: "What verifiable record or upload proves this assignment is complete?",
  scoringPolicyName: "What name identifies this operational scoring policy?",
  amendmentReason: "Why is this post-activation amendment needed, and what changed?",
};

export const CAMPAIGN_CHANNELS = [
  { key: "social_media", label: "Social Media" },
  { key: "email", label: "Email" },
  { key: "paid_advertising", label: "Paid Advertising" },
  { key: "website_seo", label: "Website & SEO" },
  { key: "events", label: "Events" },
  { key: "partnerships", label: "Partnerships" },
  { key: "direct_sales", label: "Direct Sales" },
  { key: "telephone", label: "Telephone" },
  { key: "offline_marketing", label: "Offline Marketing" },
];

export interface WizardBusinessLine {
  id: string;
  code: string;
  name: string;
  description: string;
  annualTarget: number;
  revenueStreams: string[];
  ownerId: string;
  ownerName: string;
  supportingDepartments: string[];
  productCategories: string[];
  revenueMeasurementSource: string;
  accountingDimensionTag: string;
  q1Target: number;
  q2Target: number;
  q3Target: number;
  q4Target: number;
}

export interface WizardObjective {
  id: string;
  title: string;
  description: string;
  objectiveType: "financial" | "non_financial";
  businessLineId: string;
  departmentCode?: string;
  quarter: number | null;
  targetValue: number;
  unit: string;
  weight: number;
  startDate: string;
  endDate: string;
  sponsorId: string;
  measurementSource: string;
  successIndicators: string[];
  priority: "critical" | "high" | "medium" | "low";
  supportingEvidence: string[];
}

export interface WizardMilestoneSubtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface WizardMilestone {
  id: string;
  title: string;
  businessLineId: string;
  businessLineIds?: string[];
  objectiveId: string;
  quarter: 1 | 2 | 3 | 4;
  description: string;
  expectedOutcome: string;
  targetValue: number;
  departmentCode: string;
  supportingDepartments: string[];
  startDate: string;
  dueDate: string;
  acceptanceCriteria: string;
  predecessorMilestoneId: string;
  isConfirmedDeadline: boolean;
  ownerId: string;
  status: string;
  category: string;
  subtasks?: WizardMilestoneSubtask[];
}

export interface WizardCampaign {
  id: string;
  name: string;
  referenceNumber: string;
  categoryId: string;
  description: string;
  businessLineId: string;
  productService: string;
  ownerId: string;
  ownerName: string;
  supportingDepartments: string[];
  objectiveId: string;
  quarter: number | null;
  expectedStrategicContribution: string;
  targetAudience: string;
  targetSegment: string;
  geographicMarket: string;
  priority: "critical" | "high" | "medium" | "low";
  customerProblem: string;
  valueProposition: string;
  offer: string;
  desiredAction: string;
  landingPageUrl: string;
  cta: string;
  primaryObjective: string;
  expectedReach: number;
  leadTarget: number;
  qualifiedLeadTarget: number;
  conversionTarget: number;
  acquisitionTarget: number;
  revenueTarget: number;
  otherKpis: string[];
  channels: string[];
  prepStartDate: string;
  startDate: string;
  launchDate: string;
  endDate: string;
  contentPublicationDates: string[];
  milestones: Array<{ id: string; type: string; title: string; dueDate: string }>;
  reportingDate: string;
  evaluationDate: string;
  proposedBudget: number;
  channelBudgetAllocation: Record<string, number>;
  budgetApprovalStatus: "pending" | "approved" | "rejected";
  crmCampaignId: string;
  attributionMethod: "direct" | "assisted" | "unattributed";
  status: "draft" | "approved" | "scheduled" | "active" | "completed";
}

export interface WizardDepartmentMission {
  id: string;
  departmentCode: string;
  departmentName: string;
  departmentHeadId: string;
  departmentHeadName: string;
  businessLineId: string;
  businessLineIds?: string[];
  objectiveId: string;
  milestoneId?: string;
  milestoneIds?: string[];
  missionStatement: string;
  successCriteria: string;
  supportingDepartments: string[];
  quarterlyTargets: { q1: string; q2: string; q3: string; q4: string };
  proposalStatus: "draft" | "submitted" | "gm_reviewed" | "approved";
}

export interface WizardMonthlyDeliverable {
  id: string;
  departmentMissionId: string;
  departmentCode: string;
  campaignId: string;
  milestoneId?: string;
  milestoneSubtaskId?: string;
  milestoneTitle?: string;
  year: number;
  month: number;
  title: string;
  description: string;
  deliverableType: "quantitative" | "qualitative" | "milestone";
  recurrenceType: "one_time" | "recurring";
  targetValue: number;
  unit: string;
  weight: number;
  proposedOwnerId: string;
  reviewerId: string;
  startDate?: string;
  dueDate: string;
  acceptanceCriteria: string;
  evidenceRequirements: string;
  dependencies: string[];
  priority: "critical" | "high" | "medium" | "low";
  delegatedToDeptHead: boolean;
  proposalStatus: "draft" | "submitted" | "approved";
}

export interface WizardAssignment {
  id: string;
  monthlyDeliverableId: string;
  departmentMissionId: string;
  campaignId: string;
  departmentCode: string;
  milestoneId: string;
  milestoneSubtaskId?: string;
  milestoneTitle?: string;
  title: string;
  description: string;
  accountableOwnerId: string;
  accountableOwnerName: string;
  collaboratorIds: string[];
  reviewerId: string;
  startDate: string;
  dueDate: string;
  priority: "critical" | "high" | "medium" | "low";
  expectedResult: string;
  measurementType: "quantitative" | "qualitative" | "milestone";
  targetValue: number;
  unit: string;
  weight: number;
  dependencies: string[];
  acceptanceCriteria: string;
  evidenceRequirements: string;
}

export interface WizardDraftPayload {
  planningPeriod: {
    fiscalYear: number | "";
    startDate: string;
    endDate: string;
    gmId: string;
    mdId: string;
  };
  mission: {
    id?: string;
    title: string;
    description: string;
    currency: string;
    financialTarget: number | "";
    measurementSource: string;
    startDate: string;
    endDate: string;
    ownerId: string;
    ownerName: string;
    coordinatorId: string;
    allowUnallocatedBalance: boolean;
  };
  businessLines: WizardBusinessLine[];
  objectives: WizardObjective[];
  milestones: WizardMilestone[];
  campaigns: WizardCampaign[];
  departmentMissions: WizardDepartmentMission[];
  monthlyDeliverables: WizardMonthlyDeliverable[];
  assignments: WizardAssignment[];
  performanceRules: {
    checkpointOwnerPolicy: "department_head";
    hrCannotApproveOperational: boolean;
    hrReadOnlyHandoff: boolean;
    salarySeparatedFromIncentives: boolean;
    requireEmployeeAcknowledgment: boolean;
    allowBlockedExceptions: boolean;
    auditDeadlineChanges: boolean;
    scoringPolicyName: string;
    dimensionWeights: {
      deliverables: number;
      quality: number;
      timeliness: number;
      reporting: number;
      collaboration: number;
    };
    eligibilityBands: Array<{ label: string; minScore: number; eligibilityPct: number }>;
  };
}

export function createEmptyWizardPayload(): WizardDraftPayload {
  return {
    planningPeriod: {
      fiscalYear: "",
      startDate: "",
      endDate: "",
      gmId: "",
      mdId: "",
    },
    mission: {
      title: "",
      description: "",
      currency: "NGN",
      financialTarget: "",
      measurementSource: "accounting_verified_collections",
      startDate: "",
      endDate: "",
      ownerId: "",
      ownerName: "",
      coordinatorId: "",
      allowUnallocatedBalance: false,
    },
    businessLines: [],
    objectives: [],
    milestones: [],
    campaigns: [],
    departmentMissions: [],
    monthlyDeliverables: [],
    assignments: [],
    performanceRules: {
      checkpointOwnerPolicy: "department_head",
      hrCannotApproveOperational: true,
      hrReadOnlyHandoff: true,
      salarySeparatedFromIncentives: true,
      requireEmployeeAcknowledgment: true,
      allowBlockedExceptions: true,
      auditDeadlineChanges: true,
      scoringPolicyName: "",
      dimensionWeights: {
        deliverables: 50,
        quality: 20,
        timeliness: 15,
        reporting: 10,
        collaboration: 5,
      },
      eligibilityBands: [
        { label: "Exceeds Expectations", minScore: 90, eligibilityPct: 100 },
        { label: "Meets Expectations", minScore: 75, eligibilityPct: 75 },
        { label: "Developing", minScore: 60, eligibilityPct: 50 },
        { label: "Below Standard", minScore: 0, eligibilityPct: 0 },
      ],
    },
  };
}

export function validateWizardStage(stage: WizardStageKey, payload: WizardDraftPayload): string[] {
  const issues: string[] = [];
  if (stage === 1) {
    if (!payload.planningPeriod.fiscalYear) issues.push("Select or enter a planning year.");
    if (!payload.planningPeriod.startDate || !payload.planningPeriod.endDate) issues.push("Enter planning period start and end dates.");
  }
  if (stage === 2) {
    if (!payload.mission.title.trim()) issues.push("Enter the Annual Strategic Mission name.");
    if (!payload.mission.ownerId) issues.push("Select an accountable Mission Owner (e.g., Managing Director).");
  }
  if (stage === 3) {
    const target = Number(payload.mission.financialTarget || 0);
    const sum = payload.businessLines.reduce((s, b) => s + Number(b.annualTarget || 0), 0);
    if (target > 0 && Math.abs(sum - target) > 0.01 && !payload.mission.allowUnallocatedBalance) {
      issues.push("Business-line allocations must equal the annual financial target unless unallocated balance is permitted.");
    }
  }
  if (stage === 10) {
    if (!payload.performanceRules.scoringPolicyName.trim()) {
      issues.push("Enter a name for the operational scoring policy.");
    }
  }
  return issues;
}

export function runPreActivationValidation(payload: WizardDraftPayload) {
  const errors: Array<{ rule: number; message: string; stage: WizardStageKey }> = [];
  const warnings: Array<{ message: string; stage: WizardStageKey }> = [];

  const target = Number(payload.mission.financialTarget || 0);
  const blSum = payload.businessLines.reduce((s, b) => s + Number(b.annualTarget || 0), 0);
  if (target > 0 && Math.abs(blSum - target) > 0.01 && !payload.mission.allowUnallocatedBalance) {
    errors.push({ rule: 1, stage: 3, message: "Business-line allocations do not reconcile with the annual mission target." });
  }
  if (!payload.mission.title.trim() || !payload.mission.ownerId) {
    errors.push({ rule: 2, stage: 2, message: "Annual strategic mission title and accountable owner are required." });
  }
  payload.objectives.forEach((o) => {
    if (!o.sponsorId) errors.push({ rule: 2, stage: 2, message: `Objective "${o.title || "Untitled"}" needs an accountable owner.` });
  });
  payload.departmentMissions.forEach((dm) => {
    const hasMilestoneLink =
      Boolean(dm.milestoneId) || (Array.isArray(dm.milestoneIds) && dm.milestoneIds.length > 0);
    if (!dm.objectiveId && !dm.businessLineId && !hasMilestoneLink) {
      errors.push({ rule: 3, stage: 7, message: `Departmental mission "${dm.departmentName}" must link to a company objective, business line, or milestone.` });
    }
  });
  payload.monthlyDeliverables.forEach((md) => {
    if (!md.acceptanceCriteria.trim()) {
      errors.push({ rule: 4, stage: 8, message: `Monthly deliverable "${md.title || "Untitled"}" needs measurable acceptance criteria.` });
    }
    if (!md.reviewerId) {
      errors.push({ rule: 6, stage: 8, message: `Monthly deliverable "${md.title || "Untitled"}" needs an authorized reviewer.` });
    }
  });
  payload.assignments.forEach((a) => {
    if (!a.accountableOwnerId || !a.dueDate) {
      errors.push({ rule: 5, stage: 9, message: `Assignment "${a.title || "Untitled"}" requires one accountable owner and a deadline.` });
    }
    if (!a.acceptanceCriteria.trim()) {
      errors.push({ rule: 4, stage: 9, message: `Assignment "${a.title || "Untitled"}" needs acceptance criteria.` });
    }
    if (!a.reviewerId) {
      errors.push({ rule: 6, stage: 9, message: `Assignment "${a.title || "Untitled"}" needs an authorized reviewer.` });
    }
  });
  if (!payload.performanceRules.scoringPolicyName.trim()) {
    errors.push({ rule: 7, stage: 10, message: "Monthly checkpoint scoring policy name is required." });
  }
  if (!payload.performanceRules.salarySeparatedFromIncentives) {
    errors.push({ rule: 8, stage: 10, message: "Salary vs variable incentive separation must remain enabled." });
  }

  // Warnings (respecting anti-padding rule)
  if (payload.campaigns.length === 0) {
    warnings.push({ stage: 6, message: "No campaigns scheduled in Marketing & Campaign Calendar." });
  }
  payload.campaigns.forEach((c) => {
    if (!c.ownerId) warnings.push({ stage: 6, message: `Campaign "${c.name || "Untitled"}" has no owner assigned.` });
    if (c.milestones.length === 0) warnings.push({ stage: 6, message: `Campaign "${c.name || "Untitled"}" has no milestones defined.` });
  });
  if (payload.departmentMissions.length === 0) {
    warnings.push({ stage: 7, message: "No departmental missions configured yet." });
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function getSpanningMonths(
  startDate?: string,
  endDate?: string,
  fallbackMonth?: number
): number[] {
  const safeFallback = Math.min(12, Math.max(1, fallbackMonth || 1));
  const startMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec((startDate || "").trim());
  const endMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec((endDate || "").trim());
  if (!startMatch || !endMatch) {
    return [safeFallback];
  }
  const sy = Number(startMatch[1]);
  const sm = Number(startMatch[2]);
  const ey = Number(endMatch[1]);
  const em = Number(endMatch[2]);
  if (
    !Number.isFinite(sy) ||
    !Number.isFinite(sm) ||
    !Number.isFinite(ey) ||
    !Number.isFinite(em) ||
    sm < 1 ||
    sm > 12 ||
    em < 1 ||
    em > 12 ||
    sy > ey ||
    (sy === ey && sm > em)
  ) {
    return [safeFallback];
  }
  const months: number[] = [];
  const seen = new Set<number>();
  let cy = sy;
  let cm = sm;
  for (let i = 0; i < 12; i++) {
    if (!seen.has(cm)) {
      seen.add(cm);
      months.push(cm);
    }
    if (cy === ey && cm === em) break;
    cm += 1;
    if (cm > 12) {
      cm = 1;
      cy += 1;
    }
  }
  return months.length > 0 ? months : [safeFallback];
}

export function resolveDefaultGmReviewerId(
  payload: WizardDraftPayload,
  staff: Array<{ id: string; name: string; role?: string }>
): string {
  if (payload.planningPeriod.gmId) return payload.planningPeriod.gmId;
  if (payload.mission.coordinatorId) return payload.mission.coordinatorId;
  const gmUser = staff.find(
    (s) => (s.role || "").toLowerCase().trim() === "general_manager"
  );
  return gmUser?.id || "";
}

export function resolveDefaultDeptOwner(
  deptCode: string,
  departments: Array<{ code: string; name: string; head?: string }>,
  staff: Array<{ id: string; name: string; role?: string; department?: string }>,
  excludeUserId?: string
): { id: string; name: string } | undefined {
  const cleanCode = (deptCode || "").toLowerCase().trim();
  if (!cleanCode) return undefined;

  const normalize = (val: string) => val.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const normCode = normalize(cleanCode);
  const hrDept = departments.find((d) => d.code.toLowerCase().trim() === cleanCode);
  const cleanName = (hrDept?.name || "").toLowerCase().trim();
  const normName = cleanName ? normalize(cleanName) : "";

  const matchesDept = (s: { department?: string }) => {
    const rawDept = (s.department || "").toLowerCase().trim();
    if (!rawDept) return false;
    const normStaffDept = normalize(rawDept);
    return (
      rawDept === cleanCode ||
      (Boolean(cleanName) && rawDept === cleanName) ||
      (Boolean(normCode) && normStaffDept === normCode) ||
      (Boolean(normName) && normStaffDept === normName)
    );
  };

  const deptStaff = staff.filter(matchesDept);
  if (deptStaff.length > 0) {
    const pick =
      deptStaff.find(
        (s) => (s.role || "").toLowerCase().trim() === "employee" && s.id !== excludeUserId
      ) ||
      deptStaff.find((s) => s.id !== excludeUserId) ||
      deptStaff[0];
    return { id: pick.id, name: pick.name };
  }

  const headName = (hrDept?.head || "").trim().toLowerCase();
  if (headName) {
    const headUser =
      staff.find((s) => s.name.trim().toLowerCase() === headName && s.id !== excludeUserId) ||
      staff.find((s) => s.name.trim().toLowerCase() === headName);
    if (headUser) return { id: headUser.id, name: headUser.name };
  }

  return undefined;
}

export function syncMilestonesToExecution(
  payload: WizardDraftPayload,
  departments: Array<{ code: string; name: string; head?: string }>,
  staff: Array<{ id: string; name: string; role?: string; department?: string }>,
  delegatedDepartments: Record<string, boolean>,
  options?: { allowDeptMissions?: boolean; scopeDepartmentCode?: string }
): { payload: WizardDraftPayload; changed: boolean } {
  const allowDeptMissions = options?.allowDeptMissions !== false;
  const scopeDept = (options?.scopeDepartmentCode || "").toLowerCase().trim();
  const fiscalYear = Number(payload.planningPeriod.fiscalYear || new Date().getFullYear());
  const defaultGmReviewerId = resolveDefaultGmReviewerId(payload, staff);

  const deptByLower = new Map<string, { code: string; name: string; head?: string }>();
  departments.forEach((d) => {
    deptByLower.set(d.code.toLowerCase(), d);
  });

  const findDeptHeadUser = (dept?: { code: string; name: string; head?: string }) => {
    const headName = (dept?.head || "").trim().toLowerCase();
    if (!headName) return undefined;
    return staff.find((s) => s.name.trim().toLowerCase() === headName);
  };

  let changed = false;
  const nextDeptMissions: WizardDepartmentMission[] = payload.departmentMissions.map((dm) => ({
    ...dm,
    milestoneIds: dm.milestoneIds ? [...dm.milestoneIds] : undefined,
  }));
  const nextDeliverables: WizardMonthlyDeliverable[] = payload.monthlyDeliverables.map((md) => ({ ...md }));
  const nextAssignments: WizardAssignment[] = payload.assignments.map((a) => ({ ...a }));

  // Group Stage 4 milestones by normalized department code
  const milestonesByDept = new Map<string, WizardMilestone[]>();
  for (const ms of payload.milestones) {
    const dc = (ms.departmentCode || "").trim();
    if (!dc) continue;
    const key = dc.toLowerCase();
    const list = milestonesByDept.get(key) || [];
    list.push(ms);
    milestonesByDept.set(key, list);
  }

  // 1. Sync Stage 7 Departmental Missions (exec only)
  if (allowDeptMissions) {
    for (let i = 0; i < nextDeptMissions.length; i++) {
      const dm = nextDeptMissions[i];
      const key = (dm.departmentCode || "").toLowerCase().trim();
      const deptMilestones = milestonesByDept.get(key) || [];
      const deptMilestoneIds = deptMilestones.map((m) => m.id);
      const prevIds = Array.isArray(dm.milestoneIds) ? dm.milestoneIds : [];
      const sameIds =
        prevIds.length === deptMilestoneIds.length &&
        prevIds.every((id, idx) => id === deptMilestoneIds[idx]);
      const nextPrimaryId = deptMilestoneIds[0] || "";
      if (!sameIds || (dm.milestoneId || "") !== nextPrimaryId) {
        nextDeptMissions[i] = {
          ...dm,
          milestoneId: nextPrimaryId,
          milestoneIds: deptMilestoneIds,
        };
        changed = true;
      }
    }

    for (const [deptKey, deptMilestones] of milestonesByDept.entries()) {
      const exists = nextDeptMissions.some(
        (dm) => (dm.departmentCode || "").toLowerCase().trim() === deptKey
      );
      if (exists) continue;
      const hrDept = deptByLower.get(deptKey);
      const deptCode = hrDept?.code || deptMilestones[0].departmentCode;
      const deptName = hrDept?.name || deptCode;
      const headUser = findDeptHeadUser(hrDept);
      const firstConcreteBl = deptMilestones.find(
        (m) => m.businessLineId && m.businessLineId !== "ALL"
      )?.businessLineId || "";
      const matchedObj = payload.objectives.find(
        (o) => (o.departmentCode || "").toLowerCase().trim() === deptKey
      );
      const milestoneIds = deptMilestones.map((m) => m.id);
      nextDeptMissions.push({
        id: `dm-ms-${deptCode.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        departmentCode: deptCode,
        departmentName: deptName,
        departmentHeadId: headUser?.id || "",
        departmentHeadName: headUser?.name || hrDept?.head || "",
        businessLineId: firstConcreteBl,
        objectiveId: matchedObj?.id || "",
        milestoneId: milestoneIds[0] || "",
        milestoneIds,
        missionStatement: "",
        successCriteria: "",
        supportingDepartments: [],
        quarterlyTargets: { q1: "", q2: "", q3: "", q4: "" },
        proposalStatus: "draft",
      });
      changed = true;
    }
  }

  const findDeptMission = (deptCode: string) =>
    nextDeptMissions.find(
      (dm) => (dm.departmentCode || "").toLowerCase().trim() === deptCode.toLowerCase().trim()
    );

  // 2. Sync Stage 8 Monthly Deliverables from Stage 4 milestone sub-tasks
  const parseYearMonth = (ms: WizardMilestone): { year: number; month: number } => {
    const raw = (ms.dueDate || ms.startDate || "").slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (match) {
      return { year: Number(match[1]), month: Math.min(12, Math.max(1, Number(match[2]))) };
    }
    return {
      year: fiscalYear,
      month: Math.min(12, Math.max(1, (ms.quarter || 1) * 3)),
    };
  };

  for (const ms of payload.milestones) {
    const deptCode = (ms.departmentCode || "").trim();
    if (!deptCode) continue;
    if (scopeDept && deptCode.toLowerCase() !== scopeDept) continue;
    const subtasks = Array.isArray(ms.subtasks) ? ms.subtasks : [];
    if (subtasks.length === 0) continue;

    const dm = findDeptMission(deptCode);
    const defaultOwner = resolveDefaultDeptOwner(deptCode, departments, staff, defaultGmReviewerId);
    const { year, month } = parseYearMonth(ms);
    const defaultDueDate = ms.dueDate || `${year}-${String(month).padStart(2, "0")}-28`;

    for (const st of subtasks) {
      const cleanTitle = (st.title || "").trim();
      if (!cleanTitle) continue;
      const existingIdx = nextDeliverables.findIndex(
        (md) => md.milestoneSubtaskId === st.id
      );

      if (existingIdx === -1) {
        nextDeliverables.push({
          id: `mdel-ms-${st.id}`,
          departmentMissionId: dm?.id || "",
          departmentCode: deptCode,
          campaignId: "",
          milestoneId: ms.id,
          milestoneSubtaskId: st.id,
          milestoneTitle: ms.title || "",
          year,
          month,
          title: cleanTitle,
          description: ms.title ? `From milestone: ${ms.title}` : "",
          deliverableType: "milestone",
          recurrenceType: "one_time",
          targetValue: 1,
          unit: "deliverable",
          weight: 10,
          proposedOwnerId: ms.ownerId || defaultOwner?.id || "",
          reviewerId: defaultGmReviewerId,
          startDate: ms.startDate || "",
          dueDate: defaultDueDate,
          acceptanceCriteria: ms.acceptanceCriteria || "",
          evidenceRequirements: "",
          dependencies: [],
          priority: ms.isConfirmedDeadline ? "high" : "medium",
          delegatedToDeptHead: Boolean(delegatedDepartments[deptCode]),
          proposalStatus: "draft",
        });
        changed = true;
      } else {
        const cur = nextDeliverables[existingIdx];
        const nextDmId = cur.departmentMissionId || dm?.id || "";
        const nextMsTitle = ms.title || "";
        const nextStartDate = ms.startDate || "";
        const nextOwnerId = cur.proposedOwnerId || ms.ownerId || defaultOwner?.id || "";
        const nextReviewerId = cur.reviewerId || defaultGmReviewerId;
        if (
          cur.milestoneId !== ms.id ||
          (cur.milestoneTitle || "") !== nextMsTitle ||
          cur.departmentCode !== deptCode ||
          cur.departmentMissionId !== nextDmId ||
          (cur.startDate || "") !== nextStartDate ||
          (cur.proposedOwnerId || "") !== nextOwnerId ||
          (cur.reviewerId || "") !== nextReviewerId
        ) {
          nextDeliverables[existingIdx] = {
            ...cur,
            milestoneId: ms.id,
            milestoneTitle: nextMsTitle,
            departmentCode: deptCode,
            departmentMissionId: nextDmId,
            startDate: nextStartDate,
            proposedOwnerId: nextOwnerId,
            reviewerId: nextReviewerId,
          };
          changed = true;
        }
      }
    }
  }

  // 3. Sync Stage 9 Individual Assignments from milestone-backed Stage 8 deliverables
  for (const md of nextDeliverables) {
    if (!md.milestoneSubtaskId) continue;
    const deptCode = (md.departmentCode || "").trim();
    if (scopeDept && deptCode.toLowerCase() !== scopeDept) continue;

    const existingIdx = nextAssignments.findIndex(
      (a) =>
        a.milestoneSubtaskId === md.milestoneSubtaskId ||
        a.monthlyDeliverableId === md.id
    );
    const defaultOwner = resolveDefaultDeptOwner(deptCode, departments, staff, defaultGmReviewerId);
    const resolvedOwnerId = md.proposedOwnerId || defaultOwner?.id || "";
    const ownerUser = resolvedOwnerId
      ? staff.find((s) => s.id === resolvedOwnerId)
      : undefined;
    const resolvedOwnerName = ownerUser?.name || defaultOwner?.name || "";
    const resolvedReviewerId = md.reviewerId || defaultGmReviewerId;

    if (existingIdx === -1) {
      nextAssignments.push({
        id: `asgn-ms-${md.milestoneSubtaskId}`,
        monthlyDeliverableId: md.id,
        departmentMissionId: md.departmentMissionId,
        campaignId: md.campaignId || "",
        departmentCode: deptCode,
        milestoneId: md.milestoneId || "",
        milestoneSubtaskId: md.milestoneSubtaskId,
        milestoneTitle: md.milestoneTitle || "",
        title: md.title,
        description: md.description || "",
        accountableOwnerId: resolvedOwnerId,
        accountableOwnerName: resolvedOwnerName,
        collaboratorIds: [],
        reviewerId: resolvedReviewerId,
        startDate: md.startDate || `${md.year}-${String(md.month).padStart(2, "0")}-01`,
        dueDate: md.dueDate,
        priority: md.priority,
        expectedResult: "",
        measurementType: "milestone",
        targetValue: md.targetValue || 1,
        unit: md.unit || "deliverable",
        weight: md.weight || 10,
        dependencies: [],
        acceptanceCriteria: md.acceptanceCriteria || "",
        evidenceRequirements: md.evidenceRequirements || "",
      });
      changed = true;
    } else {
      const cur = nextAssignments[existingIdx];
      const nextMsId = md.milestoneId || "";
      const nextMsTitle = md.milestoneTitle || "";
      const shouldFillOwner = !cur.accountableOwnerId && Boolean(resolvedOwnerId);
      const shouldFillReviewer = !cur.reviewerId && Boolean(resolvedReviewerId);
      const shouldFillStartDate = !cur.startDate && Boolean(md.startDate);
      if (
        cur.milestoneId !== nextMsId ||
        (cur.milestoneTitle || "") !== nextMsTitle ||
        cur.departmentCode !== deptCode ||
        shouldFillOwner ||
        shouldFillReviewer ||
        shouldFillStartDate
      ) {
        nextAssignments[existingIdx] = {
          ...cur,
          milestoneId: nextMsId,
          milestoneTitle: nextMsTitle,
          departmentCode: deptCode,
          ...(shouldFillOwner
            ? {
                accountableOwnerId: resolvedOwnerId,
                accountableOwnerName: resolvedOwnerName,
              }
            : {}),
          ...(shouldFillReviewer ? { reviewerId: resolvedReviewerId } : {}),
          ...(shouldFillStartDate ? { startDate: md.startDate || "" } : {}),
        };
        changed = true;
      }
    }
  }

  if (!changed) {
    return { payload, changed: false };
  }

  return {
    payload: {
      ...payload,
      departmentMissions: nextDeptMissions,
      monthlyDeliverables: nextDeliverables,
      assignments: nextAssignments,
    },
    changed: true,
  };
}
