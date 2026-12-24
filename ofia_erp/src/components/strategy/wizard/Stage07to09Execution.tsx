"use client";

import React, { useState } from "react";
import { AlertTriangle, ArrowRight, Building2, ChevronDown, ChevronRight, Copy, Plus, Trash2, Users } from "lucide-react";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import {
  getSpanningMonths,
  QUESTION_PLACEHOLDERS,
  resolveDefaultDeptOwner,
  resolveDefaultGmReviewerId,
  type WizardAssignment,
  type WizardDepartmentMission,
  type WizardDraftPayload,
  type WizardMonthlyDeliverable,
} from "./wizard-types";

interface Props {
  stage: 7 | 8 | 9;
  payload: WizardDraftPayload;
  onChange: (next: WizardDraftPayload) => void;
  departments: Array<{ code: string; name: string; head: string }>;
  staff: Array<{ id: string; name: string; role: string; department: string }>;
  delegatedDepartments: Record<string, boolean>;
  onToggleDelegate: (deptCode: string) => void;
  canEdit: boolean;
  actorRole: string;
  actorDepartment: string;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function Stage07to09Execution({
  stage,
  payload,
  onChange,
  departments,
  staff,
  delegatedDepartments,
  onToggleDelegate,
  canEdit,
  actorRole,
  actorDepartment,
}: Props) {
  const [selectedDept, setSelectedDept] = useState(departments[0]?.code || "");
  const [selectedMonth, setSelectedMonth] = useState(1);
  const [stage9DeptFilter, setStage9DeptFilter] = useState(
    actorRole === "manager" && actorDepartment ? actorDepartment : "ALL"
  );
  const [expandedDeliverableIds, setExpandedDeliverableIds] = useState<Record<string, boolean>>({});
  const [expandedAssignmentIds, setExpandedAssignmentIds] = useState<Record<string, boolean>>({});
  const [batchReviewerId, setBatchReviewerId] = useState("");

  const toggleDeliverable = (id: string) => {
    setExpandedDeliverableIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAssignment = (id: string) => {
    setExpandedAssignmentIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const defaultGmReviewerId = resolveDefaultGmReviewerId(payload, staff);
  const isDeptScoped = actorRole === "manager";
  const canMutateDept = (deptCode: string) => {
    if (canEdit) return true;
    if (!isDeptScoped || !actorDepartment) return false;
    return deptCode.toLowerCase() === actorDepartment.toLowerCase() || actorDepartment.toLowerCase().includes(deptCode.toLowerCase());
  };

  if (stage === 7) {
    const linkedObjectiveIds = new Set(payload.departmentMissions.map((dm) => dm.objectiveId).filter(Boolean));
    const unlinkedObjectives = payload.objectives.filter(
      (o) => !String(o.departmentCode || "").trim() && !linkedObjectiveIds.has(o.id)
    );

    const addDeptMission = (dept: { code: string; name: string; head: string }) => {
      if (payload.departmentMissions.some((dm) => dm.departmentCode === dept.code)) return;
      const headUser = staff.find((s) => s.name.toLowerCase() === dept.head.toLowerCase());
      const matchedObj = payload.objectives.find(
        (o) => String(o.departmentCode || "").toLowerCase() === dept.code.toLowerCase()
      );
      const deptMilestones = payload.milestones.filter(
        (m) => (m.departmentCode || "").toLowerCase() === dept.code.toLowerCase()
      );
      const firstBl = deptMilestones.find((m) => m.businessLineId && m.businessLineId !== "ALL")?.businessLineId || "";
      const next: WizardDepartmentMission = {
        id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        departmentCode: dept.code,
        departmentName: dept.name,
        departmentHeadId: headUser?.id || "",
        departmentHeadName: headUser?.name || dept.head || "",
        businessLineId: firstBl,
        objectiveId: matchedObj?.id || "",
        milestoneId: deptMilestones[0]?.id || "",
        milestoneIds: deptMilestones.map((m) => m.id),
        missionStatement: "",
        successCriteria: "",
        supportingDepartments: [],
        quarterlyTargets: { q1: "", q2: "", q3: "", q4: "" },
        proposalStatus: "draft",
      };
      onChange({ ...payload, departmentMissions: [...payload.departmentMissions, next] });
    };

    const convertCampaignMilestone = (campId: string, campName: string, title: string, dueDate: string, deptCode: string) => {
      const yr = Number(payload.planningPeriod.fiscalYear || new Date().getFullYear());
      const month = dueDate ? Number(dueDate.split("-")[1] || 1) : 1;
      const dm = payload.departmentMissions.find((d) => d.departmentCode === deptCode);
      const next: WizardMonthlyDeliverable = {
        id: `mdel-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        departmentMissionId: dm?.id || "",
        departmentCode: deptCode,
        campaignId: campId,
        year: yr,
        month,
        title: `${campName ? `[${campName}] ` : ""}${title || "Campaign Milestone Deliverable"}`,
        description: "",
        deliverableType: "milestone",
        recurrenceType: "one_time",
        targetValue: 1,
        unit: "deliverable",
        weight: 10,
        proposedOwnerId:
          resolveDefaultDeptOwner(deptCode, departments, staff, defaultGmReviewerId)?.id || "",
        reviewerId: defaultGmReviewerId,
        dueDate: dueDate || `${yr}-${String(month).padStart(2, "0")}-28`,
        acceptanceCriteria: "",
        evidenceRequirements: "",
        dependencies: [],
        priority: "high",
        delegatedToDeptHead: Boolean(delegatedDepartments[deptCode]),
        proposalStatus: "draft",
      };
      onChange({ ...payload, monthlyDeliverables: [...payload.monthlyDeliverables, next] });
    };

    const sortMilestonesChronologically = (list: WizardDraftPayload["milestones"]) =>
      [...list].sort((a, b) => {
        const aStart = a.startDate || a.dueDate || "9999-12-31";
        const bStart = b.startDate || b.dueDate || "9999-12-31";
        if (aStart !== bStart) return aStart.localeCompare(bStart);
        const aDue = a.dueDate || a.startDate || "9999-12-31";
        const bDue = b.dueDate || b.startDate || "9999-12-31";
        if (aDue !== bDue) return aDue.localeCompare(bDue);
        return (a.quarter || 9) - (b.quarter || 9);
      });

    return (
      <div className="space-y-6">
        {unlinkedObjectives.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
            <div className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Coverage Gap Alert: {unlinkedObjectives.length} Management Objective(s) Have No Responsible Department
            </div>
            <p className="text-[11px] text-amber-800">
              Assign a responsible department below (or in Stage 02), link via a Departmental Mission, or remove unused objectives.
            </p>
            <div className="space-y-1.5">
              {unlinkedObjectives.map((o) => (
                <div
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white/80 border border-amber-200/70"
                >
                  <span className="font-medium text-amber-950">{o.title || "Untitled Objective"}</span>
                  {canEdit && (
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value=""
                        onChange={(e) => {
                          const deptCode = e.target.value;
                          if (!deptCode) return;
                          onChange({
                            ...payload,
                            objectives: payload.objectives.map((item) =>
                              item.id === o.id ? { ...item, departmentCode: deptCode } : item
                            ),
                          });
                        }}
                        className="px-2 py-1 rounded-md border border-amber-200 bg-white text-[11px] text-slate-700"
                      >
                        <option value="">Assign department...</option>
                        {departments.map((d) => (
                          <option key={d.code} value={d.code}>{d.name}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        title="Remove objective"
                        onClick={() =>
                          onChange({
                            ...payload,
                            objectives: payload.objectives.filter((item) => item.id !== o.id),
                          })
                        }
                        className="text-rose-500 hover:text-rose-700 p-0.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stage 04 Quarterly Milestones Aligned by Department */}
        {payload.milestones.length > 0 && (
          <NexaCard className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Stage 04 Quarterly Milestones by Department</h3>
                <p className="text-xs text-slate-500">
                  Milestone sub-tasks automatically sync into Stage 08 deliverables and Stage 09 staff assignments.
                </p>
              </div>
              <NexaBadge variant="info">Auto-Synced to Stages 08–09</NexaBadge>
            </div>
            <div className="space-y-2">
              {sortMilestonesChronologically(payload.milestones).map((ms, msIdx) => {
                const deptName = ms.departmentCode
                  ? departments.find((d) => d.code.toLowerCase() === ms.departmentCode.toLowerCase())?.name || ms.departmentCode
                  : "Unassigned Department";
                const stCount = (ms.subtasks || []).filter((s) => (s.title || "").trim()).length;
                return (
                  <div
                    key={ms.id}
                    className={`px-3 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                      msIdx % 2 === 1
                        ? "border-slate-300/80 bg-slate-100/90"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-800">{ms.title || "Untitled Milestone"}</span>
                      <span className="text-slate-500">· Q{ms.quarter} · {deptName}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-slate-500">{ms.dueDate || "No due date"}</span>
                      <NexaBadge variant={stCount > 0 ? "success" : "default"}>
                        {stCount} sub-task{stCount === 1 ? "" : "s"}
                      </NexaBadge>
                    </div>
                  </div>
                );
              })}
            </div>
          </NexaCard>
        )}

        {/* Campaign Requirements Handoff from Stage 06 */}
        {payload.campaigns.length > 0 && (
          <NexaCard className="p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Stage 06 Campaign Requirements by Department</h3>
            <p className="text-xs text-slate-500 mb-3">
              Convert campaign milestones into departmental deliverables directly so Marketing, Design, Engineering, Sales, and Customer Success stay aligned.
            </p>
            <div className="space-y-2">
              {payload.campaigns.map((camp, cIdx) => (
                <div
                  key={camp.id}
                  className={`p-3 rounded-xl border text-xs space-y-2 ${
                    cIdx % 2 === 1
                      ? "border-slate-300/80 bg-slate-100/90"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{camp.name || "Untitled Campaign"}</span>
                    <div className="flex flex-wrap gap-1">
                      {camp.supportingDepartments.map((dc) => (
                        <NexaBadge key={dc} variant="info">{dc}</NexaBadge>
                      ))}
                    </div>
                  </div>
                  {camp.milestones.length > 0 && (
                    <div className="space-y-1.5 pl-2 border-l-2 border-indigo-200">
                      {camp.milestones.map((m) => (
                        <div key={m.id} className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-slate-700">{m.title || "Milestone"} ({m.dueDate || "TBD"})</span>
                          <div className="flex flex-wrap gap-1.5">
                            {camp.supportingDepartments.map((dc) => (
                              <button
                                key={dc}
                                onClick={() => convertCampaignMilestone(camp.id, camp.name, m.title, m.dueDate, dc)}
                                className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold flex items-center gap-1"
                              >
                                <ArrowRight className="w-3 h-3" /> Convert for {dc}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </NexaCard>
        )}

        <NexaCard className="p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">HR Departments ({departments.length})</h3>
          {!canEdit && isDeptScoped && (
            <div className="mb-4 p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900">
              Management objectives and departmental missions are owned by Executive Management. Your department&rsquo;s milestone sub-tasks are automatically synced into Stages 08–09 for scheduling and staff assignment.
            </div>
          )}
          {canEdit && (
            <div className="flex flex-wrap gap-2 mb-4">
              {departments.map((d) => {
                const configured = payload.departmentMissions.some((dm) => dm.departmentCode === d.code);
                return (
                  <NexaButton
                    key={d.code}
                    size="sm"
                    variant={configured ? "outline" : "primary"}
                    disabled={configured}
                    onClick={() => addDeptMission(d)}
                  >
                    <Building2 className="w-3.5 h-3.5 mr-1" />
                    {d.name} {configured ? "✓" : "+ Configure Mission"}
                  </NexaButton>
                );
              })}
            </div>
          )}

          <div className="space-y-4">
            {payload.departmentMissions.map((dm, idx) => {
              const editable = canEdit;
              const patchDm = (patch: Partial<WizardDepartmentMission>) => {
                const copy = [...payload.departmentMissions];
                copy[idx] = { ...copy[idx], ...patch };
                onChange({ ...payload, departmentMissions: copy });
              };
              const linkedMilestones = sortMilestonesChronologically(
                payload.milestones.filter(
                  (m) =>
                    (m.departmentCode || "").toLowerCase() === (dm.departmentCode || "").toLowerCase() ||
                    (Array.isArray(dm.milestoneIds) && dm.milestoneIds.includes(m.id))
                )
              );
              return (
                <div
                  key={dm.id}
                  className={`p-4 border rounded-xl space-y-3 ${
                    idx % 2 === 1
                      ? "border-slate-300/80 bg-slate-100/90"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{dm.departmentName}</span>
                      <NexaBadge variant={dm.proposalStatus === "approved" ? "success" : "default"}>{dm.proposalStatus}</NexaBadge>
                      {linkedMilestones.length > 0 && (
                        <NexaBadge variant="info">
                          {linkedMilestones.length} linked milestone{linkedMilestones.length === 1 ? "" : "s"}
                        </NexaBadge>
                      )}
                    </div>
                    {canEdit && (
                      <button
                        onClick={() => onChange({ ...payload, departmentMissions: payload.departmentMissions.filter((x) => x.id !== dm.id) })}
                        className="text-rose-500 text-xs flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>
                  {linkedMilestones.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {linkedMilestones.map((lm) => (
                        <span
                          key={lm.id}
                          className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100"
                        >
                          Q{lm.quarter} · {lm.title || "Untitled Milestone"} ({(lm.subtasks || []).length} sub-tasks)
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <select
                      disabled={!editable}
                      value={dm.departmentHeadId}
                      onChange={(e) => {
                        const found = staff.find((s) => s.id === e.target.value);
                        patchDm({ departmentHeadId: e.target.value, departmentHeadName: found?.name || "" });
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="">Assign Department Head...</option>
                      {staff.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                      ))}
                    </select>
                    <select
                      disabled={!editable}
                      value={dm.businessLineId}
                      onChange={(e) => patchDm({ businessLineId: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="">Linked Business Line...</option>
                      {payload.businessLines.map((b) => (
                        <option key={b.id} value={b.id}>{b.name || b.code}</option>
                      ))}
                    </select>
                    <select
                      disabled={!editable}
                      value={dm.objectiveId}
                      onChange={(e) => patchDm({ objectiveId: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="">Linked Management Objective...</option>
                      {payload.objectives.map((o) => (
                        <option key={o.id} value={o.id}>{o.title || "Untitled Objective"}</option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    disabled={!editable}
                    value={dm.missionStatement}
                    onChange={(e) => patchDm({ missionStatement: e.target.value })}
                    placeholder={QUESTION_PLACEHOLDERS.deptMissionStatement}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  />
                  <input
                    disabled={!editable}
                    value={dm.successCriteria}
                    onChange={(e) => patchDm({ successCriteria: e.target.value })}
                    placeholder={QUESTION_PLACEHOLDERS.deptSuccessCriteria}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  />
                </div>
              );
            })}
          </div>
        </NexaCard>
      </div>
    );
  }

  if (stage === 8) {
    const yr = Number(payload.planningPeriod.fiscalYear || new Date().getFullYear());
    const activeDeptCode = selectedDept || payload.departmentMissions[0]?.departmentCode || departments[0]?.code || "";
    const activeDeptLower = activeDeptCode.toLowerCase();
    const getDeliverableMonths = (md: WizardMonthlyDeliverable): number[] => {
      const linkedMs = md.milestoneId
        ? payload.milestones.find((m) => m.id === md.milestoneId)
        : undefined;
      const start = md.startDate || linkedMs?.startDate || "";
      const end = md.dueDate || linkedMs?.dueDate || "";
      return getSpanningMonths(start, end, md.month);
    };
    const monthItems = payload.monthlyDeliverables.filter(
      (md) =>
        (md.departmentCode || "").toLowerCase() === activeDeptLower &&
        getDeliverableMonths(md).includes(selectedMonth)
    );

    const addMonthlyDeliverable = () => {
      const dm = payload.departmentMissions.find((d) => d.departmentCode === activeDeptCode);
      const next: WizardMonthlyDeliverable = {
        id: `mdel-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        departmentMissionId: dm?.id || "",
        departmentCode: activeDeptCode,
        campaignId: "",
        year: yr,
        month: selectedMonth,
        title: "",
        description: "",
        deliverableType: "quantitative",
        recurrenceType: "one_time",
        targetValue: 0,
        unit: "",
        weight: 10,
        proposedOwnerId:
          resolveDefaultDeptOwner(activeDeptCode, departments, staff, defaultGmReviewerId)?.id || "",
        reviewerId: defaultGmReviewerId,
        dueDate: `${yr}-${String(selectedMonth).padStart(2, "0")}-28`,
        acceptanceCriteria: "",
        evidenceRequirements: "",
        dependencies: [],
        priority: "medium",
        delegatedToDeptHead: Boolean(delegatedDepartments[activeDeptCode]),
        proposalStatus: "draft",
      };
      onChange({ ...payload, monthlyDeliverables: [...payload.monthlyDeliverables, next] });
      setExpandedDeliverableIds((prev) => ({ ...prev, [next.id]: true }));
    };

    const copyFromPreviousMonth = () => {
      if (selectedMonth <= 1) return;
      const prevItems = payload.monthlyDeliverables.filter(
        (md) => {
          if ((md.departmentCode || "").toLowerCase() !== activeDeptLower) return false;
          const span = getDeliverableMonths(md);
          return span.includes(selectedMonth - 1) && !span.includes(selectedMonth);
        }
      );
      if (prevItems.length === 0) return;
      const clones = prevItems.map((p) => ({
        ...p,
        id: `mdel-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        month: selectedMonth,
        dueDate: `${yr}-${String(selectedMonth).padStart(2, "0")}-28`,
        proposalStatus: "draft" as const,
      }));
      onChange({ ...payload, monthlyDeliverables: [...payload.monthlyDeliverables, ...clones] });
    };

    return (
      <div className="space-y-6">
        <NexaCard className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">12-Month Departmental Deliverables</h3>
              <p className="text-xs text-slate-500">
                Draft proposals stay staged here until approved and activated—never immediately publishing to employees.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeDeptCode}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>{d.name}</option>
                ))}
              </select>
              {canEdit && activeDeptCode && (
                <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer px-2.5 py-1.5 rounded-xl border border-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(delegatedDepartments[activeDeptCode])}
                    onChange={() => onToggleDelegate(activeDeptCode)}
                  />
                  Delegate to Dept Head
                </label>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 mb-4">
            {MONTH_NAMES.map((m, idx) => {
              const mNum = idx + 1;
              const cnt = payload.monthlyDeliverables.filter(
                (md) =>
                  (md.departmentCode || "").toLowerCase() === activeDeptLower &&
                  getDeliverableMonths(md).includes(mNum)
              ).length;
              return (
                <button
                  key={m}
                  onClick={() => setSelectedMonth(mNum)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    selectedMonth === mNum ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {m} {cnt > 0 ? `(${cnt})` : ""}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-4">
            {canMutateDept(activeDeptCode) && (
              <>
                <NexaButton size="sm" onClick={addMonthlyDeliverable}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Deliverable for {MONTH_NAMES[selectedMonth - 1]}
                </NexaButton>
                {selectedMonth > 1 && (
                  <NexaButton variant="outline" size="sm" onClick={copyFromPreviousMonth}>
                    <Copy className="w-3.5 h-3.5 mr-1" /> Copy from {MONTH_NAMES[selectedMonth - 2]}
                  </NexaButton>
                )}
              </>
            )}
            {monthItems.length > 0 && (() => {
              const allExpanded = monthItems.every((md) => Boolean(expandedDeliverableIds[md.id]));
              return (
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !allExpanded;
                    setExpandedDeliverableIds((prev) => {
                      const updated = { ...prev };
                      monthItems.forEach((md) => {
                        updated[md.id] = nextVal;
                      });
                      return updated;
                    });
                  }}
                  className="ml-auto px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:text-indigo-600 hover:border-indigo-300 transition-colors cursor-pointer"
                >
                  {allExpanded ? "Collapse All" : "Expand All"}
                </button>
              );
            })()}
          </div>

          {monthItems.length === 0 ? (
            <div className="p-6 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
              No deliverables planned for {MONTH_NAMES[selectedMonth - 1]} yet. Add one manually or copy from the previous month.
            </div>
          ) : (
            <div className="space-y-3">
              {monthItems.map((md, mdIdx) => {
                const editable = canMutateDept(md.departmentCode);
                const isExpanded = Boolean(expandedDeliverableIds[md.id]);
                const patchMd = (patch: Partial<WizardMonthlyDeliverable>) => {
                  onChange({
                    ...payload,
                    monthlyDeliverables: payload.monthlyDeliverables.map((x) => (x.id === md.id ? { ...x, ...patch } : x)),
                  });
                };
                const resolvedMilestoneTitle =
                  md.milestoneTitle ||
                  (md.milestoneId ? payload.milestones.find((m) => m.id === md.milestoneId)?.title || "" : "");
                const deptMilestones = payload.milestones.filter(
                  (m) => (m.departmentCode || "").toLowerCase() === (md.departmentCode || "").toLowerCase()
                );
                const milestoneOptions = deptMilestones.length > 0 ? deptMilestones : payload.milestones;
                const reviewerName = md.reviewerId
                  ? staff.find((s) => s.id === md.reviewerId)?.name || ""
                  : "";
                const spanMonths = getDeliverableMonths(md);
                return (
                  <div
                    key={md.id}
                    className={`rounded-xl border transition-colors ${
                      mdIdx % 2 === 1
                        ? "border-slate-300/80 bg-slate-100/90"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleDeliverable(md.id)}
                        className="flex-1 flex flex-wrap items-center gap-2 text-left min-w-0 cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                        <span className="text-xs font-bold text-slate-800 truncate">
                          {md.title || "Untitled Deliverable"}
                        </span>
                        {resolvedMilestoneTitle && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                            Milestone: {resolvedMilestoneTitle}
                          </span>
                        )}
                        {spanMonths.length > 1 && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                            {MONTH_NAMES[spanMonths[0] - 1]}–{MONTH_NAMES[spanMonths[spanMonths.length - 1] - 1]}
                          </span>
                        )}
                        {md.milestoneSubtaskId && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
                            Auto-synced
                          </span>
                        )}
                        {md.dueDate && (
                          <span className="text-[11px] text-slate-500">{md.dueDate}</span>
                        )}
                        {md.weight > 0 && (
                          <span className="text-[11px] font-semibold text-slate-600">{md.weight}%</span>
                        )}
                        {reviewerName ? (
                          <span className="text-[11px] text-slate-500">· {reviewerName}</span>
                        ) : (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            Needs reviewer
                          </span>
                        )}
                      </button>
                      {editable && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onChange({
                              ...payload,
                              monthlyDeliverables: payload.monthlyDeliverables.filter((x) => x.id !== md.id),
                            });
                          }}
                          className="text-rose-500 hover:text-rose-700 text-xs shrink-0"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {isExpanded && (
                      <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-200/80 space-y-2.5">
                        <input
                          disabled={!editable}
                          value={md.title}
                          onChange={(e) => patchMd({ title: e.target.value })}
                          placeholder={QUESTION_PLACEHOLDERS.monthlyDeliverableTitle}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                        />
                        {milestoneOptions.length > 0 && (
                          <select
                            disabled={!editable}
                            value={md.milestoneId || ""}
                            onChange={(e) => {
                              const msId = e.target.value;
                              const matched = payload.milestones.find((m) => m.id === msId);
                              patchMd({
                                milestoneId: msId,
                                milestoneTitle: matched?.title || "",
                                startDate: matched?.startDate || md.startDate || "",
                              });
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                          >
                            <option value="">Parent Milestone (Optional)...</option>
                            {milestoneOptions.map((m) => (
                              <option key={m.id} value={m.id}>
                                Q{m.quarter} · {m.title || "Untitled Milestone"}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                          <select
                            disabled={!editable}
                            value={md.deliverableType}
                            onChange={(e) => patchMd({ deliverableType: e.target.value as any })}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                          >
                            <option value="quantitative">Quantitative</option>
                            <option value="qualitative">Qualitative</option>
                            <option value="milestone">Milestone-based</option>
                          </select>
                          <select
                            disabled={!editable}
                            value={md.recurrenceType}
                            onChange={(e) => patchMd({ recurrenceType: e.target.value as any })}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                          >
                            <option value="one_time">One-time</option>
                            <option value="recurring">Recurring</option>
                          </select>
                          <input
                            type="number"
                            disabled={!editable}
                            value={md.targetValue || ""}
                            onChange={(e) => patchMd({ targetValue: Number(e.target.value || 0) })}
                            placeholder="Target"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                          />
                          <input
                            type="number"
                            disabled={!editable}
                            value={md.weight || ""}
                            onChange={(e) => patchMd({ weight: Number(e.target.value || 0) })}
                            placeholder="Weight %"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                          />
                          <input
                            type="date"
                            disabled={!editable}
                            value={md.dueDate}
                            onChange={(e) => patchMd({ dueDate: e.target.value })}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                          />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <select
                            disabled={!editable}
                            value={md.proposedOwnerId}
                            onChange={(e) => patchMd({ proposedOwnerId: e.target.value })}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                          >
                            <option value="">Proposed Owner (Optional)...</option>
                            {staff.map((s) => (
                              <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                          </select>
                          <select
                            disabled={!editable}
                            value={md.reviewerId}
                            onChange={(e) => patchMd({ reviewerId: e.target.value })}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                          >
                            <option value="">Authorized Reviewer *</option>
                            {staff.map((s) => (
                              <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                            ))}
                          </select>
                        </div>
                        <input
                          disabled={!editable}
                          value={md.acceptanceCriteria}
                          onChange={(e) => patchMd({ acceptanceCriteria: e.target.value })}
                          placeholder={QUESTION_PLACEHOLDERS.monthlyDeliverableCriteria}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </NexaCard>
      </div>
    );
  }

  // Stage 9: Individual Assignments
  const createAssignmentFromDeliverable = (md: WizardMonthlyDeliverable) => {
    const fallbackOwner = resolveDefaultDeptOwner(
      md.departmentCode,
      departments,
      staff,
      defaultGmReviewerId
    );
    const ownerId = md.proposedOwnerId || fallbackOwner?.id || "";
    const owner = ownerId ? staff.find((s) => s.id === ownerId) : undefined;
    const next: WizardAssignment = {
      id: `asgn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      monthlyDeliverableId: md.id,
      departmentMissionId: md.departmentMissionId,
      campaignId: md.campaignId,
      departmentCode: md.departmentCode,
      milestoneId: md.milestoneId || "",
      milestoneSubtaskId: md.milestoneSubtaskId,
      milestoneTitle: md.milestoneTitle || "",
      title: md.title || "",
      description: md.description || "",
      accountableOwnerId: ownerId,
      accountableOwnerName: owner?.name || fallbackOwner?.name || "",
      collaboratorIds: [],
      reviewerId: md.reviewerId || defaultGmReviewerId,
      startDate: md.startDate || `${md.year}-${String(md.month).padStart(2, "0")}-01`,
      dueDate: md.dueDate,
      priority: md.priority,
      expectedResult: "",
      measurementType: md.deliverableType,
      targetValue: md.targetValue,
      unit: md.unit,
      weight: md.weight,
      dependencies: [],
      acceptanceCriteria: md.acceptanceCriteria,
      evidenceRequirements: md.evidenceRequirements,
    };
    onChange({ ...payload, assignments: [...payload.assignments, next] });
    setExpandedAssignmentIds((prev) => ({ ...prev, [next.id]: true }));
  };

  const assignedDeliverableIds = new Set(payload.assignments.map((a) => a.monthlyDeliverableId).filter(Boolean));
  const assignedSubtaskIds = new Set(payload.assignments.map((a) => a.milestoneSubtaskId).filter(Boolean));
  const unassignedDeliverables = payload.monthlyDeliverables.filter(
    (md) =>
      !assignedDeliverableIds.has(md.id) &&
      (!md.milestoneSubtaskId || !assignedSubtaskIds.has(md.milestoneSubtaskId)) &&
      (stage9DeptFilter === "ALL" ||
        (md.departmentCode || "").toLowerCase() === stage9DeptFilter.toLowerCase())
  );
  const filteredAssignments = payload.assignments.filter(
    (a) =>
      stage9DeptFilter === "ALL" ||
      (a.departmentCode || "").toLowerCase() === stage9DeptFilter.toLowerCase()
  );
  const selectedBatchReviewerId = batchReviewerId || defaultGmReviewerId;
  const editableFilteredAssignments = filteredAssignments.filter((a) => canMutateDept(a.departmentCode));
  const missingReviewerAssignments = editableFilteredAssignments.filter((a) => !a.reviewerId);

  const applyBatchReviewer = (onlyMissing: boolean) => {
    if (!selectedBatchReviewerId) return;
    const targetAssignments = onlyMissing ? missingReviewerAssignments : editableFilteredAssignments;
    if (targetAssignments.length === 0) return;

    const targetIds = new Set(targetAssignments.map((a) => a.id));
    const linkedDeliverableIds = new Set(
      targetAssignments.map((a) => a.monthlyDeliverableId).filter(Boolean)
    );

    onChange({
      ...payload,
      assignments: payload.assignments.map((a) =>
        targetIds.has(a.id) ? { ...a, reviewerId: selectedBatchReviewerId } : a
      ),
      monthlyDeliverables: payload.monthlyDeliverables.map((md) => {
        if (!linkedDeliverableIds.has(md.id) || !canMutateDept(md.departmentCode)) return md;
        if (onlyMissing && md.reviewerId) return md;
        return { ...md, reviewerId: selectedBatchReviewerId };
      }),
    });
  };

  return (
    <div className="space-y-6">
      <NexaCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              Individual Staff Assignments (Single Shared Record)
            </h3>
            <p className="text-xs text-slate-500">
              Milestone sub-tasks sync here automatically so you can assign accountable owners. Upon activation, assignments flow to Employee Portal, Manager Portal, and Strategy &amp; Operations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={stage9DeptFilter}
              onChange={(e) => setStage9DeptFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d.code} value={d.code}>{d.name}</option>
              ))}
            </select>
            {filteredAssignments.length > 0 && (() => {
              const allExpanded = filteredAssignments.every((a) => Boolean(expandedAssignmentIds[a.id]));
              return (
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !allExpanded;
                    setExpandedAssignmentIds((prev) => {
                      const updated = { ...prev };
                      filteredAssignments.forEach((a) => {
                        updated[a.id] = nextVal;
                      });
                      return updated;
                    });
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:text-indigo-600 hover:border-indigo-300 transition-colors cursor-pointer"
                >
                  {allExpanded ? "Collapse All" : "Expand All"}
                </button>
              );
            })()}
          </div>
        </div>

        {editableFilteredAssignments.length > 0 && (
          <div className="mb-4 p-3 rounded-xl bg-indigo-50/60 border border-indigo-200/80 flex flex-wrap items-center justify-between gap-2.5">
            <div className="text-xs font-bold text-indigo-900">
              Batch Assign Reviewer
              <span className="ml-1.5 font-normal text-indigo-700">
                ({stage9DeptFilter === "ALL"
                  ? "All visible departments"
                  : departments.find((d) => d.code.toLowerCase() === stage9DeptFilter.toLowerCase())?.name || stage9DeptFilter}
                )
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedBatchReviewerId}
                onChange={(e) => setBatchReviewerId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-indigo-200 text-xs bg-white min-w-[200px]"
              >
                <option value="">Select Reviewer...</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
              {missingReviewerAssignments.length > 0 && (
                <NexaButton
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!selectedBatchReviewerId}
                  onClick={() => applyBatchReviewer(true)}
                >
                  Fill Missing ({missingReviewerAssignments.length})
                </NexaButton>
              )}
              <NexaButton
                type="button"
                size="sm"
                disabled={!selectedBatchReviewerId}
                onClick={() => applyBatchReviewer(false)}
              >
                Assign to All ({editableFilteredAssignments.length})
              </NexaButton>
            </div>
          </div>
        )}

        {unassignedDeliverables.length > 0 && (
          <div className="mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-bold text-slate-700 mb-2">Break Down Unassigned Deliverables into Staff Assignments</div>
            <div className="flex flex-wrap gap-2">
              {unassignedDeliverables.map((md) => (
                <NexaButton
                  key={md.id}
                  size="sm"
                  variant="outline"
                  disabled={!canMutateDept(md.departmentCode)}
                  onClick={() => createAssignmentFromDeliverable(md)}
                >
                  <Plus className="w-3 h-3 mr-1" /> {md.title || "Untitled"} ({MONTH_NAMES[md.month - 1]})
                </NexaButton>
              ))}
            </div>
          </div>
        )}

        {filteredAssignments.length === 0 ? (
          <div className="p-6 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
            No individual assignments for this filter yet. Add milestone sub-tasks in Stage 04 or select an unassigned deliverable above.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAssignments.map((a, aIdx) => {
              const editable = canMutateDept(a.departmentCode);
              const isExpanded = Boolean(expandedAssignmentIds[a.id]);
              const patchA = (patch: Partial<WizardAssignment>) => {
                onChange({
                  ...payload,
                  assignments: payload.assignments.map((x) => (x.id === a.id ? { ...x, ...patch } : x)),
                });
              };
              const deptName = a.departmentCode
                ? departments.find((d) => d.code.toLowerCase() === a.departmentCode.toLowerCase())?.name || a.departmentCode
                : "";
              const milestoneLabel =
                a.milestoneTitle ||
                (a.milestoneId ? payload.milestones.find((m) => m.id === a.milestoneId)?.title || "" : "");
              const ownerName =
                a.accountableOwnerName ||
                (a.accountableOwnerId ? staff.find((s) => s.id === a.accountableOwnerId)?.name || "" : "");
              const reviewerName = a.reviewerId
                ? staff.find((s) => s.id === a.reviewerId)?.name || ""
                : "";
              return (
                <div
                  key={a.id}
                  className={`rounded-xl border transition-colors ${
                    aIdx % 2 === 1
                      ? "border-slate-300/80 bg-slate-100/90"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleAssignment(a.id)}
                      className="flex-1 flex flex-wrap items-center gap-2 text-left min-w-0 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                      <span className="text-xs font-bold text-slate-800 truncate">
                        {a.title || "Untitled Assignment"}
                      </span>
                      {deptName && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                          {deptName}
                        </span>
                      )}
                      {milestoneLabel && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                          Milestone: {milestoneLabel}
                        </span>
                      )}
                      {ownerName ? (
                        <span className="text-[11px] text-slate-600 font-medium">{ownerName}</span>
                      ) : (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          Needs owner
                        </span>
                      )}
                      {reviewerName ? (
                        <span className="text-[11px] text-slate-500">· Rev: {reviewerName}</span>
                      ) : (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          Needs reviewer
                        </span>
                      )}
                      {a.dueDate && (
                        <span className="text-[11px] text-slate-500">{a.dueDate}</span>
                      )}
                      {a.weight > 0 && (
                        <span className="text-[11px] font-semibold text-slate-600">{a.weight}%</span>
                      )}
                    </button>
                    {editable && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onChange({
                            ...payload,
                            assignments: payload.assignments.filter((x) => x.id !== a.id),
                          });
                        }}
                        className="text-rose-500 hover:text-rose-700 text-xs shrink-0"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {isExpanded && (
                    <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-200/80 space-y-2.5">
                      <input
                        disabled={!editable}
                        value={a.title}
                        onChange={(e) => patchA({ title: e.target.value })}
                        placeholder={QUESTION_PLACEHOLDERS.assignmentTitle}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                      />
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                        <select
                          disabled={!editable}
                          value={a.accountableOwnerId}
                          onChange={(e) => {
                            const found = staff.find((s) => s.id === e.target.value);
                            patchA({ accountableOwnerId: e.target.value, accountableOwnerName: found?.name || "" });
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                        >
                          <option value="">Accountable Owner (Required) *</option>
                          {staff.map((s) => (
                            <option key={s.id} value={s.id}>{s.name} ({s.department || s.role})</option>
                          ))}
                        </select>
                        <select
                          disabled={!editable}
                          value={a.reviewerId}
                          onChange={(e) => patchA({ reviewerId: e.target.value })}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                        >
                          <option value="">Reviewer *</option>
                          {staff.map((s) => (
                            <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                          ))}
                        </select>
                        <input
                          type="date"
                          disabled={!editable}
                          value={a.dueDate}
                          onChange={(e) => patchA({ dueDate: e.target.value })}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                        />
                        <input
                          type="number"
                          disabled={!editable}
                          value={a.weight || ""}
                          onChange={(e) => patchA({ weight: Number(e.target.value || 0) })}
                          placeholder="Weight %"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <input
                          disabled={!editable}
                          value={a.acceptanceCriteria}
                          onChange={(e) => patchA({ acceptanceCriteria: e.target.value })}
                          placeholder={QUESTION_PLACEHOLDERS.assignmentCriteria}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                        />
                        <input
                          disabled={!editable}
                          value={a.evidenceRequirements}
                          onChange={(e) => patchA({ evidenceRequirements: e.target.value })}
                          placeholder={QUESTION_PLACEHOLDERS.assignmentEvidence}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
