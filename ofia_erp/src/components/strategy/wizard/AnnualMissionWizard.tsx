"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flag,
  Layers,
  Megaphone,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { strategyFetch } from "@/lib/strategy-client";
import {
  createEmptyWizardPayload,
  syncMilestonesToExecution,
  validateWizardStage,
  WIZARD_STAGES,
  type PlanMode,
  type WizardDraftPayload,
  type WizardStageKey,
} from "./wizard-types";
import { Stage01CompanyProfile } from "./Stage01CompanyProfile";
import { Stage02to05Roadmap } from "./Stage02to05Roadmap";
import { Stage06MarketingCampaigns } from "./Stage06MarketingCampaigns";
import { Stage07to09Execution } from "./Stage07to09Execution";
import { Stage10to11Governance } from "./Stage10to11Governance";

const STAGE_ICONS: Record<WizardStageKey, React.ComponentType<{ className?: string }>> = {
  1: Building2,
  2: Target,
  3: Layers,
  4: Flag,
  5: Calendar,
  6: Megaphone,
  7: Briefcase,
  8: ClipboardList,
  9: Users,
  10: Sliders,
  11: ShieldCheck,
};

export function AnnualMissionWizard({
  initialMode: initialModeProp,
}: {
  initialMode?: PlanMode;
  onClose?: () => void;
}) {
  const initialMode: PlanMode = (() => {
    if (initialModeProp) return initialModeProp;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("mode") === "ongoing_management") return "ongoing_management";
    }
    return "initial_setup";
  })();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stageWarnings, setStageWarnings] = useState<string[]>([]);

  const [planMode, setPlanMode] = useState<PlanMode>(initialMode);
  const [draftId, setDraftId] = useState<string>("");
  const [draftStatus, setDraftStatus] = useState<string>("draft");
  const [currentStage, setCurrentStage] = useState<WizardStageKey>(1);
  const [completedStages, setCompletedStages] = useState<number[]>([]);
  const [delegatedDepartments, setDelegatedDepartments] = useState<Record<string, boolean>>({});
  const [payload, setPayload] = useState<WizardDraftPayload>(createEmptyWizardPayload);

  const [actor, setActor] = useState<{ id: string; role: string; department: string }>({ id: "", role: "employee", department: "" });
  const [companyProfile, setCompanyProfile] = useState({ name: "", slug: "", industry: "" });
  const [drafts, setDrafts] = useState<any[]>([]);
  const [activeMissions, setActiveMissions] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [campaignCategories, setCampaignCategories] = useState<any[]>([]);
  const [crmCampaigns, setCrmCampaigns] = useState<any[]>([]);
  const [hrOverlay, setHrOverlay] = useState<any>({ publicHolidays: [], approvedLeaves: [] });
  const [amendments, setAmendments] = useState<any[]>([]);
  const [activeMissionId, setActiveMissionId] = useState<string>("");

  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDirty = useRef(false);
  const lastMilestoneSyncKeyRef = useRef<string>("");

  const loadWizardData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await strategyFetch("/api/erp/strategy/wizard");
      const j = await res.json();
      if (!res.ok || !j.success) throw new Error(j.error || "Failed to load wizard");

      setActor(j.actor || { id: "", role: "employee", department: "" });
      setCompanyProfile(j.companyProfile || { name: "", slug: "", industry: "" });
      setDrafts(Array.isArray(j.drafts) ? j.drafts : []);
      setActiveMissions(Array.isArray(j.activeMissions) ? j.activeMissions : []);
      setDepartments(Array.isArray(j.departments) ? j.departments : []);
      setStaff(Array.isArray(j.staff) ? j.staff : []);
      setCampaignCategories(Array.isArray(j.campaignCategories) ? j.campaignCategories : []);
      setCrmCampaigns(Array.isArray(j.crmCampaigns) ? j.crmCampaigns : []);
      setHrOverlay(j.hrOverlay || { publicHolidays: [], approvedLeaves: [] });
      setAmendments(Array.isArray(j.amendments) ? j.amendments : []);

      // Load most recent draft if none selected yet
      if (!draftId && Array.isArray(j.drafts) && j.drafts.length > 0) {
        const latest = j.drafts[0];
        setDraftId(latest.id);
        setDraftStatus(latest.status || "draft");
        setPlanMode(latest.plan_mode === "ongoing_management" ? "ongoing_management" : initialMode);
        setCurrentStage((Number(latest.current_stage || 1) as WizardStageKey) || 1);
        setCompletedStages(Array.isArray(latest.completed_stages) ? latest.completed_stages : []);
        setDelegatedDepartments(latest.delegated_departments || {});
        if (latest.draft_payload && typeof latest.draft_payload === "object") {
          setPayload({ ...createEmptyWizardPayload(), ...latest.draft_payload });
        }
        if (latest.mission_id) setActiveMissionId(latest.mission_id);
      } else if (Array.isArray(j.activeMissions) && j.activeMissions.length > 0) {
        setActiveMissionId(j.activeMissions[0].id);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load Annual Mission Setup Wizard");
    } finally {
      setLoading(false);
    }
  }, [draftId, initialMode]);

  useEffect(() => {
    loadWizardData();
  }, []);

  const role = (actor.role || "").toLowerCase();
  const isExec = role === "general_manager" || role === "md" || role === "admin";
  const isMD = role === "md" || role === "admin";
  const isMarketer = role === "marketer" || role === "marketing_manager";

  const saveDraft = useCallback(
    async (silent = false, overrideStage?: WizardStageKey, overrideCompleted?: number[]) => {
      if (!isExec && !isMarketer && role !== "manager") return;
      if (!silent) setSaving(true);
      setError("");
      try {
        const targetStage = overrideStage || currentStage;
        const targetCompleted = overrideCompleted || completedStages;
        const res = await strategyFetch("/api/erp/strategy/wizard", {
          method: "POST",
          body: JSON.stringify({
            id: draftId || undefined,
            missionId: activeMissionId || undefined,
            fiscalYear: Number(payload.planningPeriod.fiscalYear || new Date().getFullYear()),
            planMode,
            currentStage: targetStage,
            completedStages: targetCompleted,
            delegatedDepartments,
            draftPayload: payload,
          }),
        });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error || "Failed to save draft");
        if (!draftId && j.id) setDraftId(j.id);
        isDirty.current = false;
        if (!silent) setNotice("Draft saved. You can safely continue later.");
      } catch (err: any) {
        if (!silent) setError(err.message || "Failed to save draft");
      } finally {
        if (!silent) setSaving(false);
      }
    },
    [activeMissionId, completedStages, currentStage, delegatedDepartments, draftId, isExec, isMarketer, payload, planMode, role]
  );

  // Debounced autosave
  useEffect(() => {
    if (!isDirty.current || draftStatus === "active") return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      saveDraft(true);
    }, 1500);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
  }, [payload, currentStage, saveDraft, draftStatus]);

  const handlePayloadChange = (next: WizardDraftPayload) => {
    isDirty.current = true;
    setPayload(next);
    setNotice("");
  };

  // Automatically sync Stage 4 milestones & sub-tasks into Stages 7, 8, and 9
  useEffect(() => {
    if (loading || draftStatus === "active") return;
    if (currentStage !== 7 && currentStage !== 8 && currentStage !== 9) return;
    if (!isExec && role !== "manager") return;

    const milestonesSignature = payload.milestones
      .map((m) =>
        [
          m.id,
          m.title,
          m.departmentCode,
          m.quarter,
          m.startDate,
          m.dueDate,
          m.acceptanceCriteria,
          (m.subtasks || []).map((st) => `${st.id}:${st.title}`).join(","),
        ].join("|")
      )
      .join(";");
    const syncKey = `${draftId}|${currentStage}|${payload.planningPeriod.gmId || ""}|${payload.mission.coordinatorId || ""}|${staff.length}|${milestonesSignature}`;
    if (lastMilestoneSyncKeyRef.current === syncKey) return;
    lastMilestoneSyncKeyRef.current = syncKey;

    const { payload: synced, changed } = syncMilestonesToExecution(
      payload,
      departments,
      staff,
      delegatedDepartments,
      {
        allowDeptMissions: isExec,
        scopeDepartmentCode: isExec ? undefined : actor.department,
      }
    );
    if (changed) {
      handlePayloadChange(synced);
    }
  }, [
    actor.department,
    currentStage,
    delegatedDepartments,
    departments,
    draftId,
    draftStatus,
    isExec,
    loading,
    payload,
    role,
    staff,
  ]);

  const goNext = async () => {
    const issues = validateWizardStage(currentStage, payload);
    setStageWarnings(issues);
    if (issues.length > 0) return;

    const nextCompleted = completedStages.includes(currentStage)
      ? completedStages
      : [...completedStages, currentStage];
    const nextStage = Math.min(11, currentStage + 1) as WizardStageKey;
    setCompletedStages(nextCompleted);
    setCurrentStage(nextStage);
    await saveDraft(true, nextStage, nextCompleted);
  };

  const goPrev = async () => {
    setStageWarnings([]);
    const prevStage = Math.max(1, currentStage - 1) as WizardStageKey;
    setCurrentStage(prevStage);
    await saveDraft(true, prevStage, completedStages);
  };

  const handleStartNewDraft = () => {
    setDraftId("");
    setDraftStatus("draft");
    setCurrentStage(1);
    setCompletedStages([]);
    setDelegatedDepartments({});
    setPayload(createEmptyWizardPayload());
    setStageWarnings([]);
    setNotice("Started a fresh blank planning draft.");
  };

  const handleSelectDraft = (d: any) => {
    setDraftId(d.id);
    setDraftStatus(d.status || "draft");
    setPlanMode(d.plan_mode === "ongoing_management" ? "ongoing_management" : "initial_setup");
    setCurrentStage((Number(d.current_stage || 1) as WizardStageKey) || 1);
    setCompletedStages(Array.isArray(d.completed_stages) ? d.completed_stages : []);
    setDelegatedDepartments(d.delegated_departments || {});
    setPayload({ ...createEmptyWizardPayload(), ...(d.draft_payload || {}) });
    setActiveMissionId(d.mission_id || "");
    setStageWarnings([]);
  };

  const handleSubmitForReview = async () => {
    if (!draftId) await saveDraft(true);
    setSubmitting(true);
    setError("");
    try {
      const res = await strategyFetch("/api/erp/strategy/wizard", {
        method: "PATCH",
        body: JSON.stringify({ action: "submit_for_review", draftId }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Submission failed");
      setDraftStatus("submitted_for_review");
      setNotice("Annual operating plan submitted for MD review.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveAndActivate = async (notes: string) => {
    setSubmitting(true);
    setError("");
    try {
      const res = await strategyFetch("/api/erp/strategy/wizard", {
        method: "PATCH",
        body: JSON.stringify({ action: "approve_and_activate", draftId, notes }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Activation failed");
      setDraftStatus("active");
      if (j.missionId) setActiveMissionId(j.missionId);
      setNotice("Annual operating plan approved and activated. Immutable baseline snapshot saved.");
      await loadWizardData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <NexaCard className="p-8 text-center text-sm text-slate-500">
        Loading Annual Mission Setup Wizard...
      </NexaCard>
    );
  }

  const activeStageDef = WIZARD_STAGES.find((s) => s.stage === currentStage) || WIZARD_STAGES[0];
  const progressPct = Math.round((completedStages.length / 11) * 100);

  return (
    <div className="space-y-6">
      {/* Top Control Bar */}
      <NexaCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPlanMode("initial_setup")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                planMode === "initial_setup" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
              }`}
            >
              Initial Annual Setup
            </button>
            <button
              onClick={() => setPlanMode("ongoing_management")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                planMode === "ongoing_management" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
              }`}
            >
              Ongoing Plan Management
            </button>
            {drafts.length > 0 && (
              <select
                value={draftId}
                onChange={(e) => {
                  const found = drafts.find((d) => d.id === e.target.value);
                  if (found) handleSelectDraft(found);
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">Select saved draft...</option>
                {drafts.map((d) => (
                  <option key={d.id} value={d.id}>
                    FY {d.fiscal_year} ({d.status}) — Stage {d.current_stage}/11
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <NexaBadge variant={draftStatus === "active" ? "success" : "info"}>
              <Clock className="w-3 h-3 mr-1" /> {draftStatus}
            </NexaBadge>
            {isExec && (
              <NexaButton variant="outline" size="sm" onClick={handleStartNewDraft}>
                <Sparkles className="w-3.5 h-3.5 mr-1" /> New Blank Draft
              </NexaButton>
            )}
            <NexaButton variant="outline" size="sm" disabled={saving || draftStatus === "active"} onClick={() => saveDraft(false)}>
              <Save className="w-3.5 h-3.5 mr-1" /> {saving ? "Saving..." : "Save & Continue Later"}
            </NexaButton>
          </div>
        </div>

        {/* 11-Stage Progress Indicator */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span>Stage {currentStage} of 11: <strong className="text-slate-900">{activeStageDef.title}</strong></span>
            <span>{progressPct}% checklist completed</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {WIZARD_STAGES.map((s) => {
              const isCurrent = s.stage === currentStage;
              const isDone = completedStages.includes(s.stage);
              const Icon = STAGE_ICONS[s.stage] || Target;
              return (
                <button
                  key={s.stage}
                  type="button"
                  aria-label={`Stage ${s.stage}: ${s.shortTitle}`}
                  title={`Stage ${String(s.stage).padStart(2, "0")} — ${s.title}`}
                  onClick={() => {
                    setStageWarnings([]);
                    setCurrentStage(s.stage);
                  }}
                  className={`group relative inline-flex items-center justify-center h-10 rounded-full border transition-all duration-200 cursor-pointer overflow-hidden ${
                    isCurrent
                      ? "bg-nexa-brand text-white border-nexa-brand shadow-sm px-4"
                      : isDone
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:border-emerald-400 px-3"
                      : "bg-white text-slate-600 border-slate-200 hover:border-nexa-brand hover:text-nexa-brand px-3"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {isDone && !isCurrent && (
                    <CheckCircle2 className="w-3 h-3 ml-1 shrink-0 text-emerald-600" />
                  )}
                  <span
                    className={`whitespace-nowrap text-xs font-bold transition-all duration-200 overflow-hidden ${
                      isCurrent
                        ? "max-w-[180px] opacity-100 ml-1.5"
                        : "max-w-0 opacity-0 group-hover:max-w-[180px] group-hover:opacity-100 group-hover:ml-1.5"
                    }`}
                  >
                    {String(s.stage).padStart(2, "0")} · {s.shortTitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </NexaCard>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{error}</div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">{notice}</div>
      )}
      {stageWarnings.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
          <div className="font-bold">Complete the following before advancing:</div>
          {stageWarnings.map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </div>
      )}

      {/* Stage Content */}
      {currentStage === 1 && (
        <Stage01CompanyProfile
          payload={payload}
          onChange={handlePayloadChange}
          companyProfile={companyProfile}
          departments={departments}
          staff={staff}
          onOrgRefresh={loadWizardData}
          canEdit={isExec && draftStatus !== "active"}
        />
      )}

      {(currentStage === 2 || currentStage === 3 || currentStage === 4 || currentStage === 5) && (
        <Stage02to05Roadmap
          stage={currentStage}
          payload={payload}
          onChange={handlePayloadChange}
          departments={departments}
          staff={staff}
          hrOverlay={hrOverlay}
          canEdit={isExec && draftStatus !== "active"}
        />
      )}

      {currentStage === 6 && (
        <Stage06MarketingCampaigns
          payload={payload}
          onChange={handlePayloadChange}
          categories={campaignCategories}
          departments={departments}
          staff={staff}
          crmCampaigns={crmCampaigns}
          canEdit={(isExec || isMarketer) && draftStatus !== "active"}
        />
      )}

      {(currentStage === 7 || currentStage === 8 || currentStage === 9) && (
        <Stage07to09Execution
          stage={currentStage}
          payload={payload}
          onChange={handlePayloadChange}
          departments={departments}
          staff={staff}
          delegatedDepartments={delegatedDepartments}
          onToggleDelegate={(dc) =>
            setDelegatedDepartments((prev) => ({ ...prev, [dc]: !prev[dc] }))
          }
          canEdit={isExec && draftStatus !== "active"}
          actorRole={role}
          actorDepartment={actor.department}
        />
      )}

      {(currentStage === 10 || currentStage === 11) && (
        <Stage10to11Governance
          stage={currentStage}
          payload={payload}
          onChange={handlePayloadChange}
          planMode={planMode}
          draftStatus={draftStatus}
          draftId={draftId}
          activeMissionId={activeMissionId}
          amendments={amendments}
          canEdit={isExec}
          isMD={isMD}
          onSubmitForReview={handleSubmitForReview}
          onApproveAndActivate={handleApproveAndActivate}
          onRefresh={loadWizardData}
          submitting={submitting}
        />
      )}

      {/* Bottom Prev / Next Navigation */}
      <div className="flex items-center justify-between pt-2">
        <NexaButton variant="outline" disabled={currentStage === 1} onClick={goPrev}>
          <ArrowLeft className="w-4 h-4 mr-1.5" /> Previous Stage
        </NexaButton>
        <div className="text-xs text-slate-500">
          {activeStageDef.subtitle}
        </div>
        {currentStage < 11 ? (
          <NexaButton onClick={goNext}>
            Next Stage <ArrowRight className="w-4 h-4 ml-1.5" />
          </NexaButton>
        ) : (
          <div />
        )}
      </div>
    </div>
  );
}
