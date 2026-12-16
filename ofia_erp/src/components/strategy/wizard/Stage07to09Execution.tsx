"use client";

import React, { useState } from "react";
import { AlertTriangle, ArrowRight, Building2, Copy, Plus, Trash2, Users } from "lucide-react";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import {
  QUESTION_PLACEHOLDERS,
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

  const isDeptScoped = actorRole === "manager";
  const canMutateDept = (deptCode: string) => {
    if (canEdit) return true;
    if (!isDeptScoped || !actorDepartment) return false;
    return deptCode.toLowerCase() === actorDepartment.toLowerCase() || actorDepartment.toLowerCase().includes(deptCode.toLowerCase());
  };

  if (stage === 7) {
    const linkedObjectiveIds = new Set(payload.departmentMissions.map((dm) => dm.objectiveId).filter(Boolean));
    const unlinkedObjectives = payload.objectives.filter((o) => !linkedObjectiveIds.has(o.id));

    const addDeptMission = (dept: { code: string; name: string; head: string }) => {
      if (payload.departmentMissions.some((dm) => dm.departmentCode === dept.code)) return;
      const headUser = staff.find((s) => s.name.toLowerCase() === dept.head.toLowerCase());
      const next: WizardDepartmentMission = {
        id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        departmentCode: dept.code,
        departmentName: dept.name,
        departmentHeadId: headUser?.id || "",
        departmentHeadName: headUser?.name || dept.head || "",
        businessLineId: "",
        objectiveId: "",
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
        proposedOwnerId: "",
        reviewerId: dm?.departmentHeadId || "",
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

    return (
      <div className="space-y-6">
        {unlinkedObjectives.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <div className="font-bold flex items-center gap-1.5 mb-1">
              <AlertTriangle className="w-4 h-4" />
              Coverage Gap Alert: {unlinkedObjectives.length} Strategic Objective(s) Have No Responsible Department
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {unlinkedObjectives.map((o) => (
                <li key={o.id}>{o.title || "Untitled Objective"}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Campaign Requirements Handoff from Stage 06 */}
        {payload.campaigns.length > 0 && (
          <NexaCard className="p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Stage 06 Campaign Requirements by Department</h3>
            <p className="text-xs text-slate-500 mb-3">
              Convert campaign milestones into departmental deliverables directly so Marketing, Design, Engineering, Sales, and Customer Success stay aligned.
            </p>
            <div className="space-y-2">
              {payload.campaigns.map((camp) => (
                <div key={camp.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs space-y-2">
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
          <div className="flex flex-wrap gap-2 mb-4">
            {departments.map((d) => {
              const configured = payload.departmentMissions.some((dm) => dm.departmentCode === d.code);
              return (
                <NexaButton
                  key={d.code}
                  size="sm"
                  variant={configured ? "outline" : "primary"}
                  disabled={configured || !canMutateDept(d.code)}
                  onClick={() => addDeptMission(d)}
                >
                  <Building2 className="w-3.5 h-3.5 mr-1" />
                  {d.name} {configured ? "✓" : "+ Configure Mission"}
                </NexaButton>
              );
            })}
          </div>

          <div className="space-y-4">
            {payload.departmentMissions.map((dm, idx) => {
              const editable = canMutateDept(dm.departmentCode);
              const patchDm = (patch: Partial<WizardDepartmentMission>) => {
                const copy = [...payload.departmentMissions];
                copy[idx] = { ...copy[idx], ...patch };
                onChange({ ...payload, departmentMissions: copy });
              };
              return (
                <div key={dm.id} className="p-4 border border-slate-200 rounded-xl space-y-3 bg-slate-50/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{dm.departmentName}</span>
                      <NexaBadge variant={dm.proposalStatus === "approved" ? "success" : "default"}>{dm.proposalStatus}</NexaBadge>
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
                      <option value="">Linked Strategic Objective...</option>
                      {payload.objectives.map((o) => (
                        <option key={o.id} value={o.id}>{o.title}</option>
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
    const monthItems = payload.monthlyDeliverables.filter(
      (md) => md.departmentCode === activeDeptCode && md.month === selectedMonth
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
        proposedOwnerId: "",
        reviewerId: dm?.departmentHeadId || "",
        dueDate: `${yr}-${String(selectedMonth).padStart(2, "0")}-28`,
        acceptanceCriteria: "",
        evidenceRequirements: "",
        dependencies: [],
        priority: "medium",
        delegatedToDeptHead: Boolean(delegatedDepartments[activeDeptCode]),
        proposalStatus: "draft",
      };
      onChange({ ...payload, monthlyDeliverables: [...payload.monthlyDeliverables, next] });
    };

    const copyFromPreviousMonth = () => {
      if (selectedMonth <= 1) return;
      const prevItems = payload.monthlyDeliverables.filter(
        (md) => md.departmentCode === activeDeptCode && md.month === selectedMonth - 1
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
              const cnt = payload.monthlyDeliverables.filter((md) => md.departmentCode === activeDeptCode && md.month === mNum).length;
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

          <div className="flex flex-wrap gap-2 mb-4">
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
          </div>

          {monthItems.length === 0 ? (
            <div className="p-6 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
              No deliverables planned for {MONTH_NAMES[selectedMonth - 1]} yet. Add one manually or copy from the previous month.
            </div>
          ) : (
            <div className="space-y-3">
              {monthItems.map((md) => {
                const editable = canMutateDept(md.departmentCode);
                const patchMd = (patch: Partial<WizardMonthlyDeliverable>) => {
                  onChange({
                    ...payload,
                    monthlyDeliverables: payload.monthlyDeliverables.map((x) => (x.id === md.id ? { ...x, ...patch } : x)),
                  });
                };
                return (
                  <div key={md.id} className="p-4 border border-slate-200 rounded-xl space-y-2.5 bg-slate-50/40">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        disabled={!editable}
                        value={md.title}
                        onChange={(e) => patchMd({ title: e.target.value })}
                        placeholder={QUESTION_PLACEHOLDERS.monthlyDeliverableTitle}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                      />
                      {editable && (
                        <button
                          onClick={() => onChange({ ...payload, monthlyDeliverables: payload.monthlyDeliverables.filter((x) => x.id !== md.id) })}
                          className="text-rose-500 text-xs"
                        >
                          Remove
                        </button>
                      )}
                    </div>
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
    const owner = staff.find((s) => s.id === md.proposedOwnerId);
    const next: WizardAssignment = {
      id: `asgn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      monthlyDeliverableId: md.id,
      departmentMissionId: md.departmentMissionId,
      campaignId: md.campaignId,
      departmentCode: md.departmentCode,
      milestoneId: "",
      title: md.title || "",
      description: md.description || "",
      accountableOwnerId: md.proposedOwnerId || "",
      accountableOwnerName: owner?.name || "",
      collaboratorIds: [],
      reviewerId: md.reviewerId || "",
      startDate: `${md.year}-${String(md.month).padStart(2, "0")}-01`,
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
              Upon activation, assignments flow automatically to Employee Portal, Manager Portal, and Strategy & Operations—no duplicate records.
            </p>
          </div>
        </div>

        {payload.monthlyDeliverables.length > 0 && (
          <div className="mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-bold text-slate-700 mb-2">Break Down Monthly Deliverables into Staff Assignments</div>
            <div className="flex flex-wrap gap-2">
              {payload.monthlyDeliverables.map((md) => (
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

        {payload.assignments.length === 0 ? (
          <div className="p-6 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
            No individual assignments created yet. Select a monthly deliverable above to assign an accountable owner.
          </div>
        ) : (
          <div className="space-y-3">
            {payload.assignments.map((a) => {
              const editable = canMutateDept(a.departmentCode);
              const patchA = (patch: Partial<WizardAssignment>) => {
                onChange({
                  ...payload,
                  assignments: payload.assignments.map((x) => (x.id === a.id ? { ...x, ...patch } : x)),
                });
              };
              return (
                <div key={a.id} className="p-4 border border-slate-200 rounded-xl space-y-2.5 bg-slate-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      disabled={!editable}
                      value={a.title}
                      onChange={(e) => patchA({ title: e.target.value })}
                      placeholder={QUESTION_PLACEHOLDERS.assignmentTitle}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                    />
                    {editable && (
                      <button
                        onClick={() => onChange({ ...payload, assignments: payload.assignments.filter((x) => x.id !== a.id) })}
                        className="text-rose-500 text-xs"
                      >
                        Remove
                      </button>
                    )}
                  </div>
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
              );
            })}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
