"use client";

import React, { useState } from "react";
import { Calendar, CalendarClock, CheckCircle2, Copy, Plus, Trash2, AlertTriangle, Lock } from "lucide-react";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { formatStrategyCurrency } from "@/lib/strategy-client";
import {
  QUESTION_PLACEHOLDERS,
  type WizardBusinessLine,
  type WizardDraftPayload,
  type WizardMilestone,
  type WizardObjective,
} from "./wizard-types";

interface Props {
  stage: 2 | 3 | 4 | 5;
  payload: WizardDraftPayload;
  onChange: (next: WizardDraftPayload) => void;
  departments: Array<{ code: string; name: string }>;
  staff: Array<{ id: string; name: string; role: string }>;
  hrOverlay: {
    publicHolidays: Array<{ id: string; title: string; startDate: string; endDate: string }>;
    approvedLeaves: Array<{ employeeId: string; startDate: string; endDate: string; days: number }>;
  };
  canEdit: boolean;
}

export function Stage02to05Roadmap({
  stage,
  payload,
  onChange,
  departments,
  staff,
  hrOverlay,
  canEdit,
}: Props) {
  const [calView, setCalView] = useState<"calendar" | "timeline" | "list">("calendar");
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleForm, setRescheduleForm] = useState<{
    quarter: 1 | 2 | 3 | 4;
    startDate: string;
    dueDate: string;
  }>({ quarter: 1, startDate: "", dueDate: "" });

  const shiftIsoDate = (isoDate: string, days = 0, months = 0): string => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || "").slice(0, 10));
    if (!match) return "";
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    const d = Number(match[3]);
    const dt = new Date(Date.UTC(y, m, 1));
    if (months !== 0) {
      dt.setUTCMonth(dt.getUTCMonth() + months);
    }
    const maxDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    dt.setUTCDate(Math.min(d, maxDay));
    if (days !== 0) {
      dt.setUTCDate(dt.getUTCDate() + days);
    }
    return dt.toISOString().slice(0, 10);
  };

  const quarterFromDate = (isoDate: string, fallback: 1 | 2 | 3 | 4): 1 | 2 | 3 | 4 => {
    const match = /^\d{4}-(\d{2})-\d{2}$/.exec((isoDate || "").slice(0, 10));
    if (!match) return fallback;
    const m = Number(match[1]);
    if (m <= 3) return 1;
    if (m <= 6) return 2;
    if (m <= 9) return 3;
    return 4;
  };

  const duplicateMilestone = (ms: WizardMilestone) => {
    const clone: WizardMilestone = {
      ...ms,
      id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: ms.title.trim() ? `${ms.title.trim()} (Copy)` : "",
      supportingDepartments: [...(ms.supportingDepartments || [])],
      businessLineIds: ms.businessLineIds ? [...ms.businessLineIds] : undefined,
      isConfirmedDeadline: false,
      status: "planned",
    };
    onChange({ ...payload, milestones: [clone, ...payload.milestones] });
  };

  const openReschedule = (ms: WizardMilestone) => {
    if (rescheduleId === ms.id) {
      setRescheduleId(null);
      return;
    }
    setRescheduleId(ms.id);
    setRescheduleForm({
      quarter: ms.quarter,
      startDate: ms.startDate || "",
      dueDate: ms.dueDate || "",
    });
  };

  const shiftReschedule = (days: number, months = 0) => {
    setRescheduleForm((prev) => {
      const nextStart = prev.startDate ? shiftIsoDate(prev.startDate, days, months) : "";
      const nextDue = prev.dueDate ? shiftIsoDate(prev.dueDate, days, months) : "";
      return {
        quarter: quarterFromDate(nextDue || nextStart, prev.quarter),
        startDate: nextStart,
        dueDate: nextDue,
      };
    });
  };

  const selectRescheduleQuarter = (targetQ: 1 | 2 | 3 | 4) => {
    setRescheduleForm((prev) => {
      const monthDelta = (targetQ - prev.quarter) * 3;
      const yr = Number(payload.planningPeriod.fiscalYear || new Date().getFullYear());
      const qStartMonth = String((targetQ - 1) * 3 + 1).padStart(2, "0");
      const qEndMonth = String(targetQ * 3).padStart(2, "0");
      const nextStart = prev.startDate
        ? shiftIsoDate(prev.startDate, 0, monthDelta)
        : `${yr}-${qStartMonth}-01`;
      const nextDue = prev.dueDate
        ? shiftIsoDate(prev.dueDate, 0, monthDelta)
        : `${yr}-${qEndMonth}-28`;
      return {
        quarter: targetQ,
        startDate: nextStart,
        dueDate: nextDue,
      };
    });
  };

  const applyReschedule = (msId: string) => {
    onChange({
      ...payload,
      milestones: payload.milestones.map((item) =>
        item.id === msId
          ? {
              ...item,
              quarter: rescheduleForm.quarter,
              startDate: rescheduleForm.startDate,
              dueDate: rescheduleForm.dueDate,
            }
          : item
      ),
    });
    setRescheduleId(null);
  };

  const renderReschedulePanel = (msId: string, titleLabel?: string) => (
    <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/70 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-indigo-900">
          Reschedule{titleLabel ? `: ${titleLabel}` : " Milestone"}
        </span>
        <div className="flex items-center gap-1">
          {([1, 2, 3, 4] as const).map((qOpt) => (
            <button
              key={qOpt}
              type="button"
              onClick={() => selectRescheduleQuarter(qOpt)}
              className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                rescheduleForm.quarter === qOpt
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              Q{qOpt}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-slate-600 mr-1">Quick shift:</span>
        {[
          { label: "+1w", days: 7, months: 0 },
          { label: "+2w", days: 14, months: 0 },
          { label: "+1m", days: 0, months: 1 },
          { label: "+1q", days: 0, months: 3 },
        ].map((btn) => (
          <button
            key={btn.label}
            type="button"
            onClick={() => shiftReschedule(btn.days, btn.months)}
            className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-indigo-100"
          >
            {btn.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="block text-[11px] font-semibold text-slate-600">Start Date</span>
          <input
            type="date"
            value={rescheduleForm.startDate}
            onChange={(e) => setRescheduleForm((prev) => ({ ...prev, startDate: e.target.value }))}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[11px] font-semibold text-slate-600">Due Date</span>
          <input
            type="date"
            value={rescheduleForm.dueDate}
            onChange={(e) => {
              const val = e.target.value;
              setRescheduleForm((prev) => ({
                ...prev,
                dueDate: val,
                quarter: quarterFromDate(val, prev.quarter),
              }));
            }}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
          />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setRescheduleId(null)}
          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 font-semibold hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => applyReschedule(msId)}
          className="px-3 py-1 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
        >
          Apply
        </button>
      </div>
    </div>
  );

  const sortMilestonesByDate = (list: WizardMilestone[]) =>
    [...list].sort((a, b) => {
      const aUntitled = !a.title.trim();
      const bUntitled = !b.title.trim();
      if (aUntitled !== bUntitled) return aUntitled ? -1 : 1;
      const aKey = a.dueDate || a.startDate || "9999-12-31";
      const bKey = b.dueDate || b.startDate || "9999-12-31";
      if (aKey !== bKey) return aKey.localeCompare(bKey);
      return (a.startDate || "").localeCompare(b.startDate || "");
    });

  if (stage === 2) {
    const updateMission = (patch: Partial<WizardDraftPayload["mission"]>) => {
      onChange({ ...payload, mission: { ...payload.mission, ...patch } });
    };

    const addObjective = () => {
      const next: WizardObjective = {
        id: `obj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: "",
        description: "",
        objectiveType: "non_financial",
        businessLineId: "",
        quarter: null,
        targetValue: 0,
        unit: "",
        weight: 0,
        startDate: payload.planningPeriod.startDate,
        endDate: payload.planningPeriod.endDate,
        sponsorId: "",
        measurementSource: "",
        successIndicators: [],
        priority: "medium",
        supportingEvidence: [],
      };
      onChange({ ...payload, objectives: [...payload.objectives, next] });
    };

    return (
      <div className="space-y-6">
        <NexaCard className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Parent Annual Strategic Mission</h3>
              <p className="text-xs text-slate-500">
                Financial objectives use Accounting verified collected revenue—never invoices, proposals, or self-reported sales.
              </p>
            </div>
            <NexaBadge variant="info">Source: Accounting Verified Collections</NexaBadge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Annual Mission Name *</label>
              <input
                disabled={!canEdit}
                value={payload.mission.title}
                onChange={(e) => updateMission({ title: e.target.value })}
                placeholder={QUESTION_PLACEHOLDERS.missionTitle}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mission Description</label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={payload.mission.description}
                onChange={(e) => updateMission({ description: e.target.value })}
                placeholder={QUESTION_PLACEHOLDERS.missionDescription}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Annual Financial Target ({payload.mission.currency})</label>
              <input
                type="number"
                disabled={!canEdit}
                value={payload.mission.financialTarget}
                onChange={(e) => updateMission({ financialTarget: e.target.value ? Number(e.target.value) : "" })}
                placeholder={QUESTION_PLACEHOLDERS.financialTarget}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Authoritative Measurement Source</label>
              <select
                disabled={!canEdit}
                value={payload.mission.measurementSource}
                onChange={(e) => updateMission({ measurementSource: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="accounting_verified_collections">Accounting — Verified Collected Revenue</option>
                <option value="accounting_settled_receipts">Accounting — Settled Receipts</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mission Owner (Managing Director) *</label>
              <select
                disabled={!canEdit}
                value={payload.mission.ownerId}
                onChange={(e) => {
                  const found = staff.find((s) => s.id === e.target.value);
                  updateMission({ ownerId: e.target.value, ownerName: found?.name || "" });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">Select accountable Mission Owner...</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Execution Coordinator (General Manager)</label>
              <select
                disabled={!canEdit}
                value={payload.mission.coordinatorId}
                onChange={(e) => updateMission({ coordinatorId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">Select Execution Coordinator...</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                ))}
              </select>
            </div>
          </div>
        </NexaCard>

        <NexaCard className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Additional Non-Financial Strategic Objectives</h3>
              <p className="text-xs text-slate-500">Define strategic product, operational, or customer outcomes beyond revenue.</p>
            </div>
            {canEdit && (
              <NexaButton variant="outline" size="sm" onClick={addObjective}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Add Strategic Objective
              </NexaButton>
            )}
          </div>

          {payload.objectives.length === 0 ? (
            <div className="p-6 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
              No additional strategic objectives added yet. Click &ldquo;Add Strategic Objective&rdquo; to define one.
            </div>
          ) : (
            <div className="space-y-4">
              {payload.objectives.map((obj, idx) => {
                const patchObj = (patch: Partial<WizardObjective>) => {
                  const copy = [...payload.objectives];
                  copy[idx] = { ...copy[idx], ...patch };
                  onChange({ ...payload, objectives: copy });
                };
                return (
                  <div key={obj.id} className="p-4 border border-slate-200 rounded-xl space-y-3 bg-slate-50/40">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">Objective #{idx + 1}</span>
                      {canEdit && (
                        <button
                          onClick={() => onChange({ ...payload, objectives: payload.objectives.filter((o) => o.id !== obj.id) })}
                          className="text-rose-500 hover:text-rose-700 text-xs flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <input
                        disabled={!canEdit}
                        value={obj.title}
                        onChange={(e) => patchObj({ title: e.target.value })}
                        placeholder={QUESTION_PLACEHOLDERS.objectiveTitle}
                        className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                      <select
                        disabled={!canEdit}
                        value={obj.priority}
                        onChange={(e) => patchObj({ priority: e.target.value as any })}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      >
                        <option value="critical">Priority: Critical</option>
                        <option value="high">Priority: High</option>
                        <option value="medium">Priority: Medium</option>
                        <option value="low">Priority: Low</option>
                      </select>
                      <input
                        type="number"
                        disabled={!canEdit}
                        value={obj.targetValue || ""}
                        onChange={(e) => patchObj({ targetValue: Number(e.target.value || 0) })}
                        placeholder="What numeric target measures success?"
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                      <input
                        disabled={!canEdit}
                        value={obj.unit}
                        onChange={(e) => patchObj({ unit: e.target.value })}
                        placeholder="What unit of measurement applies?"
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                      <select
                        disabled={!canEdit}
                        value={obj.sponsorId}
                        onChange={(e) => patchObj({ sponsorId: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      >
                        <option value="">Select Accountable Owner *</option>
                        {staff.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                      <input
                        disabled={!canEdit}
                        value={obj.measurementSource}
                        onChange={(e) => patchObj({ measurementSource: e.target.value })}
                        placeholder="Which system or record verifies this objective?"
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                      <input
                        disabled={!canEdit}
                        value={obj.successIndicators.join(", ")}
                        onChange={(e) => patchObj({ successIndicators: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                        placeholder={QUESTION_PLACEHOLDERS.objectiveCriteria}
                        className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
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

  if (stage === 3) {
    const parentTarget = Number(payload.mission.financialTarget || 0);
    const blSum = payload.businessLines.reduce((s, b) => s + Number(b.annualTarget || 0), 0);
    const diff = parentTarget - blSum;

    const addBusinessLine = () => {
      const next: WizardBusinessLine = {
        id: `bl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        code: "",
        name: "",
        description: "",
        annualTarget: 0,
        revenueStreams: [],
        ownerId: "",
        ownerName: "",
        supportingDepartments: [],
        productCategories: [],
        revenueMeasurementSource: "accounting_verified_collections",
        accountingDimensionTag: "",
        q1Target: 0,
        q2Target: 0,
        q3Target: 0,
        q4Target: 0,
      };
      onChange({ ...payload, businessLines: [...payload.businessLines, next] });
    };

    return (
      <div className="space-y-6">
        <NexaCard className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase">Reconciliation Summary</div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                Allocated: {formatStrategyCurrency(blSum, payload.mission.currency)} / Parent Mission: {formatStrategyCurrency(parentTarget, payload.mission.currency)}
              </div>
              {Math.abs(diff) > 0.01 && (
                <div className="text-xs text-amber-700 mt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Difference: {formatStrategyCurrency(diff, payload.mission.currency)}
                </div>
              )}
            </div>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={payload.mission.allowUnallocatedBalance}
                  onChange={(e) =>
                    onChange({
                      ...payload,
                      mission: { ...payload.mission, allowUnallocatedBalance: e.target.checked },
                    })
                  }
                />
                Permit unallocated balance
              </label>
              {canEdit && (
                <NexaButton size="sm" onClick={addBusinessLine}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Business Line
                </NexaButton>
              )}
            </div>
          </div>
        </NexaCard>

        {payload.businessLines.length === 0 ? (
          <NexaCard className="p-8 text-center text-xs text-slate-500">
            No business-line objectives added yet. Click &ldquo;Add Business Line&rdquo; to allocate targets across your business lines.
          </NexaCard>
        ) : (
          <div className="space-y-4">
            {payload.businessLines.map((bl, idx) => {
              const patchBl = (patch: Partial<WizardBusinessLine>) => {
                const copy = [...payload.businessLines];
                copy[idx] = { ...copy[idx], ...patch };
                onChange({ ...payload, businessLines: copy });
              };
              return (
                <NexaCard key={bl.id} className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">Business Line #{idx + 1}</span>
                    {canEdit && (
                      <button
                        onClick={() => onChange({ ...payload, businessLines: payload.businessLines.filter((b) => b.id !== bl.id) })}
                        className="text-rose-500 hover:text-rose-700 text-xs flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <input
                      disabled={!canEdit}
                      value={bl.name}
                      onChange={(e) => patchBl({ name: e.target.value })}
                      placeholder={QUESTION_PLACEHOLDERS.businessLineName}
                      className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <input
                      disabled={!canEdit}
                      value={bl.code}
                      onChange={(e) => patchBl({ code: e.target.value.toUpperCase(), accountingDimensionTag: e.target.value.toLowerCase() })}
                      placeholder={QUESTION_PLACEHOLDERS.businessLineCode}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <input
                      type="number"
                      disabled={!canEdit}
                      value={bl.annualTarget || ""}
                      onChange={(e) => patchBl({ annualTarget: Number(e.target.value || 0) })}
                      placeholder="What annual revenue target applies?"
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <select
                      disabled={!canEdit}
                      value={bl.ownerId}
                      onChange={(e) => {
                        const found = staff.find((s) => s.id === e.target.value);
                        patchBl({ ownerId: e.target.value, ownerName: found?.name || "" });
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="">Accountable Business Owner...</option>
                      {staff.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                    <input
                      disabled={!canEdit}
                      value={bl.revenueStreams.join(", ")}
                      onChange={(e) => patchBl({ revenueStreams: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                      placeholder={QUESTION_PLACEHOLDERS.businessLineStream}
                      className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <input
                      disabled={!canEdit}
                      value={bl.accountingDimensionTag}
                      onChange={(e) => patchBl({ accountingDimensionTag: e.target.value })}
                      placeholder="Which Accounting tag tracks this?"
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </NexaCard>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (stage === 4) {
    const addMilestone = (quarter: 1 | 2 | 3 | 4) => {
      const yr = Number(payload.planningPeriod.fiscalYear || new Date().getFullYear());
      const qStartMonth = (quarter - 1) * 3 + 1;
      const qEndMonth = quarter * 3;
      const next: WizardMilestone = {
        id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: "",
        businessLineId: "",
        objectiveId: "",
        quarter,
        description: "",
        expectedOutcome: "",
        targetValue: 0,
        departmentCode: "",
        supportingDepartments: [],
        startDate: `${yr}-${String(qStartMonth).padStart(2, "0")}-01`,
        dueDate: `${yr}-${String(qEndMonth).padStart(2, "0")}-28`,
        acceptanceCriteria: "",
        predecessorMilestoneId: "",
        isConfirmedDeadline: false,
        ownerId: "",
        status: "planned",
        category: "quarterly_milestone",
      };
      onChange({ ...payload, milestones: [next, ...payload.milestones] });
    };

    const quarters: Array<{ q: 1 | 2 | 3 | 4; label: string }> = [
      { q: 1, label: "Q1 (January – March)" },
      { q: 2, label: "Q2 (April – June)" },
      { q: 3, label: "Q3 (July – September)" },
      { q: 4, label: "Q4 (October – December)" },
    ];

    return (
      <div className="space-y-6">
        {payload.businessLines.length > 0 && (() => {
          const qFields = ["q1Target", "q2Target", "q3Target", "q4Target"] as const;
          const qLabels = { q1Target: "Q1", q2Target: "Q2", q3Target: "Q3", q4Target: "Q4" };
          const qTotals = {
            q1Target: payload.businessLines.reduce((s, b) => s + Number(b.q1Target || 0), 0),
            q2Target: payload.businessLines.reduce((s, b) => s + Number(b.q2Target || 0), 0),
            q3Target: payload.businessLines.reduce((s, b) => s + Number(b.q3Target || 0), 0),
            q4Target: payload.businessLines.reduce((s, b) => s + Number(b.q4Target || 0), 0),
          };
          const totalDistributed = qTotals.q1Target + qTotals.q2Target + qTotals.q3Target + qTotals.q4Target;
          const totalAnnualTarget = payload.businessLines.reduce((s, b) => s + Number(b.annualTarget || 0), 0);
          const totalDiff = totalDistributed - totalAnnualTarget;
          const formatSignedDiff = (diff: number) =>
            `${diff > 0 ? "+" : "-"}${formatStrategyCurrency(Math.abs(diff), payload.mission.currency)}`;

          return (
            <NexaCard className="p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-1">Seasonal Quarterly Revenue Distribution</h3>
              <p className="text-xs text-slate-500 mb-3">
                Distribute targets seasonally based on launch schedules, school calendars, and market conditions (never forced to equal quarters).
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500 align-bottom">
                      <th className="py-2 pr-3">Business Line</th>
                      {qFields.map((qf) => (
                        <th key={qf} className="py-2 px-2">
                          <div className="font-bold text-slate-700">{qLabels[qf]}</div>
                          <div className="text-[11px] font-semibold text-indigo-600">
                            {formatStrategyCurrency(qTotals[qf], payload.mission.currency)}
                          </div>
                        </th>
                      ))}
                      <th className="py-2 pl-2 text-right">
                        <div className="font-bold text-slate-700">
                          Annual Target · {formatStrategyCurrency(totalAnnualTarget, payload.mission.currency)}
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            Math.abs(totalDiff) < 0.01
                              ? "text-emerald-600"
                              : totalDiff > 0
                              ? "text-rose-600"
                              : "text-amber-600"
                          }`}
                        >
                          {Math.abs(totalDiff) < 0.01 ? "Balanced" : `Diff: ${formatSignedDiff(totalDiff)}`}
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payload.businessLines.map((bl, idx) => {
                      const patchQ = (field: "q1Target" | "q2Target" | "q3Target" | "q4Target", val: number) => {
                        const copy = [...payload.businessLines];
                        copy[idx] = { ...copy[idx], [field]: val };
                        onChange({ ...payload, businessLines: copy });
                      };
                      const rowSum =
                        Number(bl.q1Target || 0) +
                        Number(bl.q2Target || 0) +
                        Number(bl.q3Target || 0) +
                        Number(bl.q4Target || 0);
                      const rowDiff = rowSum - Number(bl.annualTarget || 0);
                      return (
                        <tr key={bl.id}>
                          <td className="py-2 pr-3 font-semibold text-slate-800">{bl.name || bl.code || "Unnamed"}</td>
                          {qFields.map((qf) => (
                            <td key={qf} className="py-2 px-2">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={bl[qf] || ""}
                                onChange={(e) => patchQ(qf, Number(e.target.value || 0))}
                                placeholder="0"
                                className="w-28 px-2 py-1 rounded-lg border border-slate-200 text-xs"
                              />
                            </td>
                          ))}
                          <td className="py-2 pl-2 text-right">
                            <div className="font-bold text-slate-900">
                              {formatStrategyCurrency(bl.annualTarget, payload.mission.currency)}
                            </div>
                            <div
                              className={`text-[11px] font-semibold ${
                                Math.abs(rowDiff) < 0.01
                                  ? "text-emerald-600"
                                  : rowDiff > 0
                                  ? "text-rose-600"
                                  : "text-amber-600"
                              }`}
                            >
                              {Math.abs(rowDiff) < 0.01 ? "Balanced" : `Diff: ${formatSignedDiff(rowDiff)}`}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </NexaCard>
          );
        })()}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {quarters.map(({ q, label }) => {
            const qMilestones = sortMilestonesByDate(payload.milestones.filter((m) => m.quarter === q));
            return (
              <NexaCard key={q} className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">{label}</h4>
                  {canEdit && (
                    <NexaButton variant="outline" size="sm" onClick={() => addMilestone(q)}>
                      <Plus className="w-3.5 h-3.5 mr-1" /> Add Milestone
                    </NexaButton>
                  )}
                </div>
                {qMilestones.length === 0 ? (
                  <div className="p-4 border border-dashed border-slate-200 rounded-xl text-xs text-slate-400 text-center">
                    No milestones in {label} yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {qMilestones.map((ms) => {
                      const patchMs = (patch: Partial<WizardMilestone>) => {
                        onChange({
                          ...payload,
                          milestones: payload.milestones.map((item) => (item.id === ms.id ? { ...item, ...patch } : item)),
                        });
                      };
                      return (
                        <div key={ms.id} className="p-3 border border-slate-200 rounded-xl space-y-2 bg-slate-50/50">
                          <div className="flex items-center justify-between gap-2">
                            <input
                              disabled={!canEdit}
                              value={ms.title}
                              onChange={(e) => patchMs({ title: e.target.value })}
                              placeholder={QUESTION_PLACEHOLDERS.milestoneTitle}
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                            />
                            {canEdit && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  title="Duplicate milestone"
                                  onClick={() => duplicateMilestone(ms)}
                                  className="text-slate-500 hover:text-indigo-600"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Reschedule milestone"
                                  onClick={() => openReschedule(ms)}
                                  className={rescheduleId === ms.id ? "text-indigo-600" : "text-slate-500 hover:text-indigo-600"}
                                >
                                  <CalendarClock className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete milestone"
                                  onClick={() => onChange({ ...payload, milestones: payload.milestones.filter((m) => m.id !== ms.id) })}
                                  className="text-rose-500 hover:text-rose-700"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                          {canEdit && rescheduleId === ms.id && renderReschedulePanel(ms.id)}
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              disabled={!canEdit}
                              value={ms.businessLineId}
                              onChange={(e) => {
                                const val = e.target.value;
                                patchMs({
                                  businessLineId: val,
                                  businessLineIds:
                                    val === "ALL"
                                      ? payload.businessLines.map((b) => b.id)
                                      : val
                                      ? [val]
                                      : [],
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                            >
                              <option value="">Parent Business Line...</option>
                              <option value="ALL">All Business Lines</option>
                              {payload.businessLines.map((b) => (
                                <option key={b.id} value={b.id}>{b.name || b.code}</option>
                              ))}
                            </select>
                            <select
                              disabled={!canEdit}
                              value={ms.departmentCode}
                              onChange={(e) => patchMs({ departmentCode: e.target.value })}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                            >
                              <option value="">Responsible Department...</option>
                              {departments.map((d) => (
                                <option key={d.code} value={d.code}>{d.name}</option>
                              ))}
                            </select>
                            <input
                              type="date"
                              disabled={!canEdit}
                              value={ms.startDate}
                              onChange={(e) => patchMs({ startDate: e.target.value })}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                            />
                            <input
                              type="date"
                              disabled={!canEdit}
                              value={ms.dueDate}
                              onChange={(e) => patchMs({ dueDate: e.target.value })}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                            />
                          </div>
                          <input
                            disabled={!canEdit}
                            value={ms.acceptanceCriteria}
                            onChange={(e) => patchMs({ acceptanceCriteria: e.target.value })}
                            placeholder={QUESTION_PLACEHOLDERS.milestoneCriteria}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                          />
                          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={!canEdit}
                              checked={ms.isConfirmedDeadline}
                              onChange={(e) => patchMs({ isConfirmedDeadline: e.target.checked })}
                            />
                            <Lock className="w-3 h-3 text-amber-600" />
                            Flag as confirmed management deadline
                          </label>
                        </div>
                      );
                    })}
                  </div>
                )}
              </NexaCard>
            );
          })}
        </div>
      </div>
    );
  }

  // Stage 5: Annual Mission Calendar
  return (
    <div className="space-y-6">
      <NexaCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Annual Mission Calendar</h3>
            <p className="text-xs text-slate-500">
              Generated from your quarterly milestones. Distinct from HR Corporate Calendar; displays public holidays and approved leave availability read-only.
            </p>
          </div>
          <div className="flex gap-1.5">
            {(["calendar", "timeline", "list"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setCalView(v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize ${
                  calView === v ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                {v === "timeline" ? "Timeline / Gantt" : v}
              </button>
            ))}
          </div>
        </div>

        {(hrOverlay.publicHolidays.length > 0 || hrOverlay.approvedLeaves.length > 0) && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center gap-4">
            <span className="font-bold flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> HR Scheduling Overlay (Read-Only):
            </span>
            <span>{hrOverlay.publicHolidays.length} public holiday / non-working window(s)</span>
            <span>{hrOverlay.approvedLeaves.length} approved staff leave window(s) (reasons hidden)</span>
          </div>
        )}

        {canEdit && rescheduleId && calView !== "list" && (() => {
          const activeMs = payload.milestones.find((m) => m.id === rescheduleId);
          return activeMs ? (
            <div className="mb-4">{renderReschedulePanel(activeMs.id, activeMs.title || "Untitled Milestone")}</div>
          ) : null;
        })()}

        {payload.milestones.length === 0 ? (
          <div className="p-8 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
            No milestones yet. Add milestones in Stage 04 to populate the Annual Mission Calendar.
          </div>
        ) : calView === "calendar" ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((q) => (
              <div key={q} className="border border-slate-200 rounded-xl p-3 bg-slate-50/40">
                <div className="text-xs font-bold text-indigo-700 mb-2">Quarter {q}</div>
                <div className="space-y-2">
                  {sortMilestonesByDate(payload.milestones.filter((m) => m.quarter === q)).map((m) => (
                    <div key={m.id} className="p-2 rounded-lg bg-white border border-slate-200 text-xs">
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="font-bold text-slate-800">{m.title || "Untitled Milestone"}</div>
                        {canEdit && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              title="Duplicate milestone"
                              onClick={() => duplicateMilestone(m)}
                              className="text-slate-400 hover:text-indigo-600"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              title="Reschedule milestone"
                              onClick={() => openReschedule(m)}
                              className={rescheduleId === m.id ? "text-indigo-600" : "text-slate-400 hover:text-indigo-600"}
                            >
                              <CalendarClock className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {m.dueDate}
                        {m.businessLineId === "ALL"
                          ? " · All Business Lines"
                          : payload.businessLines.find((b) => b.id === m.businessLineId)?.name
                          ? ` · ${payload.businessLines.find((b) => b.id === m.businessLineId)?.name}`
                          : ""}
                      </div>
                      {m.isConfirmedDeadline && <NexaBadge variant="warning">Confirmed Deadline</NexaBadge>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : calView === "timeline" ? (
          <div className="space-y-2">
            {sortMilestonesByDate(payload.milestones).map((m) => (
              <div key={m.id} className="flex items-center gap-3 p-2.5 border border-slate-200 rounded-xl text-xs">
                <div className="w-48 font-semibold text-slate-800 truncate">{m.title || "Untitled"}</div>
                <div className="flex-1 bg-slate-100 rounded-full h-3 overflow-hidden relative">
                  <div
                    className="bg-indigo-600 h-full rounded-full"
                    style={{ width: "25%", marginLeft: `${(m.quarter - 1) * 25}%` }}
                  />
                </div>
                <div className="w-24 text-right text-slate-500">{m.dueDate}</div>
                {canEdit && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      title="Duplicate milestone"
                      onClick={() => duplicateMilestone(m)}
                      className="text-slate-400 hover:text-indigo-600"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Reschedule milestone"
                      onClick={() => openReschedule(m)}
                      className={rescheduleId === m.id ? "text-indigo-600" : "text-slate-400 hover:text-indigo-600"}
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {sortMilestonesByDate(payload.milestones).map((m) => (
              <div key={m.id} className="px-4 py-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-800">{m.title || "Untitled"}</span>
                    <span className="ml-2 text-slate-500">
                      Q{m.quarter} · {m.departmentCode || "Company-wide"}
                      {m.businessLineId === "ALL"
                        ? " · All Business Lines"
                        : payload.businessLines.find((b) => b.id === m.businessLineId)?.name
                        ? ` · ${payload.businessLines.find((b) => b.id === m.businessLineId)?.name}`
                        : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {m.isConfirmedDeadline && <CheckCircle2 className="w-3.5 h-3.5 text-amber-600" />}
                    <span className="text-slate-600">{m.startDate} → {m.dueDate}</span>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          title="Duplicate milestone"
                          onClick={() => duplicateMilestone(m)}
                          className="text-slate-400 hover:text-indigo-600"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Reschedule milestone"
                          onClick={() => openReschedule(m)}
                          className={rescheduleId === m.id ? "text-indigo-600" : "text-slate-400 hover:text-indigo-600"}
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {canEdit && rescheduleId === m.id && renderReschedulePanel(m.id)}
              </div>
            ))}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
