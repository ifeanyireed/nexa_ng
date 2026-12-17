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
  { stage: 2, shortTitle: "Annual Mission", title: "Annual Strategic Mission", subtitle: "Define the parent company revenue mission and non-financial strategic objectives." },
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
  objectiveTitle: "What non-financial strategic outcome must the company achieve this year?",
  objectiveCriteria: "How will management verify that this objective has been achieved?",
  businessLineName: "Which business line or product group will contribute to the annual target?",
  businessLineCode: "What short code identifies this business line in Accounting? (e.g., short tag)",
  businessLineStream: "Which product or service streams sit under this business line without adding extra company-level targets?",
  milestoneTitle: "What key milestone must be reached this quarter? (e.g., What launch, release, or readiness date matters most?)",
  milestoneOutcome: "What tangible outcome will exist once this milestone is completed?",
  milestoneCriteria: "What measurable proof will confirm this milestone is complete?",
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
    if (!dm.objectiveId && !dm.businessLineId) {
      errors.push({ rule: 3, stage: 7, message: `Departmental mission "${dm.departmentName}" must link to a company or business-line objective.` });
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
