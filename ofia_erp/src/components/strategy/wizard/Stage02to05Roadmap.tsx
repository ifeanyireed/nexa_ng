"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, Calendar, CalendarClock, CheckCircle2, Copy, Plus, Trash2, AlertTriangle, Lock, X } from "lucide-react";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { formatStrategyCurrency } from "@/lib/strategy-client";
import {
  QUESTION_PLACEHOLDERS,
  type WizardBusinessLine,
  type WizardDraftPayload,
  type WizardMilestone,
  type WizardMilestoneSubtask,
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
  const [newSubtaskDrafts, setNewSubtaskDrafts] = useState<Record<string, string>>({});
  const quarterTopRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const milestoneCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pendingScrollMsRef = useRef<string | null>(null);
  const [highlightedMilestoneId, setHighlightedMilestoneId] = useState<string | null>(null);

  const scrollToQuarterTop = (quarter: 1 | 2 | 3 | 4) => {
    quarterTopRefs.current[quarter]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    if (stage !== 4) return;
    const targetId = pendingScrollMsRef.current;
    if (!targetId) return;

    const frameId = requestAnimationFrame(() => {
      if (pendingScrollMsRef.current !== targetId) return;
      pendingScrollMsRef.current = null;
      const el = milestoneCardRefs.current[targetId];
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightedMilestoneId(targetId);
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [payload.milestones, stage]);

  useEffect(() => {
    if (!highlightedMilestoneId) return;
    const timerId = setTimeout(() => {
      setHighlightedMilestoneId(null);
    }, 1800);
    return () => clearTimeout(timerId);
  }, [highlightedMilestoneId]);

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
      subtasks: (ms.subtasks || []).map((st) => ({
        ...st,
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        completed: false,
      })),
      isConfirmedDeadline: false,
      status: "planned",
    };
    onChange({ ...payload, milestones: [clone, ...payload.milestones] });
  };

  const updateMilestoneSubtasks = (msId: string, updater: (prev: WizardMilestoneSubtask[]) => WizardMilestoneSubtask[]) => {
    onChange({
      ...payload,
      milestones: payload.milestones.map((item) =>
        item.id === msId ? { ...item, subtasks: updater(item.subtasks || []) } : item
      ),
    });
  };

  const LINE_BREAK_REGEX = /\r\n|\r|\n|\u2028|\u2029/;

  const parseSubtaskLines = (raw: string): string[] =>
    raw
      .split(LINE_BREAK_REGEX)
      .map((line) =>
        line
          .trim()
          .replace(/^(?:[•▪◦●○■□☐☑✓✔]\s*|[-*–—]\s+|\[\s*[xX]?\s*\]\s*)/, "")
          .trim()
      )
      .filter(Boolean);

  const buildSubtasks = (titles: string[]): WizardMilestoneSubtask[] => {
    const now = Date.now();
    return titles.map((title, idx) => ({
      id: `st-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      completed: false,
    }));
  };

  const addSubtask = (msId: string) => {
    const lines = parseSubtaskLines(newSubtaskDrafts[msId] || "");
    if (lines.length === 0) return;
    updateMilestoneSubtasks(msId, (prev) => [...prev, ...buildSubtasks(lines)]);
    setNewSubtaskDrafts((prev) => ({ ...prev, [msId]: "" }));
  };

  const handleNewSubtaskPaste = (e: React.ClipboardEvent<HTMLInputElement>, msId: string) => {
    if (!canEdit) return;
    const pasted = e.clipboardData.getData("text");
    if (!LINE_BREAK_REGEX.test(pasted)) return;

    const currentVal = newSubtaskDrafts[msId] || "";
    const selStart = e.currentTarget.selectionStart ?? currentVal.length;
    const selEnd = e.currentTarget.selectionEnd ?? currentVal.length;
    const combined = currentVal.slice(0, selStart) + pasted + currentVal.slice(selEnd);
    const lines = parseSubtaskLines(combined);

    if (lines.length === 0) {
      e.preventDefault();
      return;
    }
    if (lines.length > 1) {
      e.preventDefault();
      updateMilestoneSubtasks(msId, (prev) => [...prev, ...buildSubtasks(lines)]);
      setNewSubtaskDrafts((prev) => ({ ...prev, [msId]: "" }));
    }
  };

  const handleExistingSubtaskPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    msId: string,
    st: WizardMilestoneSubtask
  ) => {
    if (!canEdit) return;
    const pasted = e.clipboardData.getData("text");
    if (!LINE_BREAK_REGEX.test(pasted)) return;

    const currentVal = st.title || "";
    const selStart = e.currentTarget.selectionStart ?? currentVal.length;
    const selEnd = e.currentTarget.selectionEnd ?? currentVal.length;
    const combined = currentVal.slice(0, selStart) + pasted + currentVal.slice(selEnd);
    const lines = parseSubtaskLines(combined);

    if (lines.length > 1) {
      e.preventDefault();
      const extraSubtasks = buildSubtasks(lines.slice(1));
      updateMilestoneSubtasks(msId, (prev) => {
        const idx = prev.findIndex((item) => item.id === st.id);
        if (idx === -1) return prev;
        const next = [...prev];
        next.splice(idx, 1, { ...prev[idx], title: lines[0] }, ...extraSubtasks);
        return next;
      });
    }
  };

  const toggleSubtask = (msId: string, subtaskId: string) => {
    updateMilestoneSubtasks(msId, (prev) =>
      prev.map((st) => (st.id === subtaskId ? { ...st, completed: !st.completed } : st))
    );
  };

  const updateSubtaskTitle = (msId: string, subtaskId: string, title: string) => {
    updateMilestoneSubtasks(msId, (prev) =>
      prev.map((st) => (st.id === subtaskId ? { ...st, title } : st))
    );
  };

  const removeSubtask = (msId: string, subtaskId: string) => {
    updateMilestoneSubtasks(msId, (prev) => prev.filter((st) => st.id !== subtaskId));
  };

  const renderSubtasksChecklist = (ms: WizardMilestone) => {
    const subtasks = ms.subtasks || [];
    const doneCount = subtasks.filter((s) => s.completed).length;
    return (
      <div className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-700">Sub-tasks</span>
          {subtasks.length > 0 && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {doneCount}/{subtasks.length} done
            </span>
          )}
        </div>
        {subtasks.length > 0 && (
          <div className="space-y-1.5">
            {subtasks.map((st) => (
              <div key={st.id} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={st.completed}
                  onChange={() => toggleSubtask(ms.id, st.id)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
                <input
                  disabled={!canEdit}
                  value={st.title}
                  onChange={(e) => updateSubtaskTitle(ms.id, st.id, e.target.value)}
                  onPaste={(e) => handleExistingSubtaskPaste(e, ms.id, st)}
                  className={`flex-1 bg-transparent text-xs focus:outline-none focus:bg-slate-50 px-1.5 py-0.5 rounded ${
                    st.completed ? "line-through text-slate-400" : "text-slate-700"
                  }`}
                />
                {canEdit && (
                  <button
                    type="button"
                    title="Remove sub-task"
                    onClick={() => removeSubtask(ms.id, st.id)}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {canEdit && (
          <div className="flex items-center gap-1.5 pt-0.5">
            <input
              value={newSubtaskDrafts[ms.id] || ""}
              onChange={(e) => setNewSubtaskDrafts((prev) => ({ ...prev, [ms.id]: e.target.value }))}
              onPaste={(e) => handleNewSubtaskPaste(e, ms.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSubtask(ms.id);
                }
              }}
              placeholder={QUESTION_PLACEHOLDERS.milestoneSubtask}
              className="flex-1 px-2 py-1 rounded-md border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-none focus:border-indigo-400"
            />
            <button
              type="button"
              onClick={() => addSubtask(ms.id)}
              className="px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 shrink-0"
            >
              Add
            </button>
          </div>
        )}
      </div>
    );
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

  const getMilestoneOrderedPosition = (
    list: WizardMilestone[],
    msId: string
  ): { quarter: number; index: number } | null => {
    const target = list.find((m) => m.id === msId);
    if (!target) return null;
    const sorted = sortMilestonesByDate(list.filter((m) => m.quarter === target.quarter));
    const index = sorted.findIndex((m) => m.id === msId);
    if (index === -1) return null;
    return { quarter: target.quarter, index };
  };

  const trackMilestoneMove = (msId: string, nextMilestones: WizardMilestone[]) => {
    const before = getMilestoneOrderedPosition(payload.milestones, msId);
    const after = getMilestoneOrderedPosition(nextMilestones, msId);
    if (before && after && (before.quarter !== after.quarter || before.index !== after.index)) {
      pendingScrollMsRef.current = msId;
    }
  };

  const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const formatMilestoneMonthLabel = (startDate: string, dueDate: string): string => {
    const startMatch = /^\d{4}-(\d{2})-\d{2}/.exec((startDate || "").trim());
    const dueMatch = /^\d{4}-(\d{2})-\d{2}/.exec((dueDate || "").trim());
    const startMonth = startMatch ? Number(startMatch[1]) : 0;
    const dueMonth = dueMatch ? Number(dueMatch[1]) : 0;
    const validStart = startMonth >= 1 && startMonth <= 12 ? startMonth : 0;
    const validDue = dueMonth >= 1 && dueMonth <= 12 ? dueMonth : 0;
    if (validStart && validDue && validStart !== validDue) {
      return `${SHORT_MONTHS[validStart - 1]}–${SHORT_MONTHS[validDue - 1]}`;
    }
    const single = validDue || validStart;
    return single ? SHORT_MONTHS[single - 1] : "";
  };

  const getMilestoneTitleParts = (
    businessLineId: string,
    departmentCode: string,
    startDate: string,
    dueDate: string
  ) => {
    const monthLabel = formatMilestoneMonthLabel(startDate, dueDate);
    const blLabel =
      businessLineId === "ALL"
        ? "All Business Lines"
        : (() => {
            const found = payload.businessLines.find((b) => b.id === businessLineId);
            return (found?.name || found?.code || "").trim();
          })();
    const foundDept = departments.find((d) => d.code === departmentCode);
    const deptLabel = (foundDept?.name || departmentCode || "").trim();
    return { monthLabel, blLabel, deptLabel };
  };

  const buildDefaultMilestoneTitle = (
    businessLineId: string,
    departmentCode: string,
    startDate: string,
    dueDate: string
  ): string => {
    const { monthLabel, blLabel, deptLabel } = getMilestoneTitleParts(
      businessLineId,
      departmentCode,
      startDate,
      dueDate
    );
    if (!deptLabel && !blLabel) return "";
    return [monthLabel, deptLabel, blLabel, "Milestone"].filter(Boolean).join(" ").trim();
  };

  const resolveMilestoneTitle = (
    ms: WizardMilestone,
    next: {
      businessLineId?: string;
      departmentCode?: string;
      startDate?: string;
      dueDate?: string;
    }
  ): string => {
    const currentTitle = ms.title.trim();
    const { monthLabel, blLabel, deptLabel } = getMilestoneTitleParts(
      ms.businessLineId,
      ms.departmentCode,
      ms.startDate,
      ms.dueDate
    );
    const currentAutoTitle =
      deptLabel || blLabel
        ? [monthLabel, deptLabel, blLabel, "Milestone"].filter(Boolean).join(" ").trim()
        : "";
    const prevMonthDeptBlTitle =
      deptLabel || blLabel
        ? [monthLabel, deptLabel, blLabel].filter(Boolean).join(" ").trim()
        : "";
    const prevDeptBlTitle = [deptLabel, blLabel].filter(Boolean).join(" ").trim();
    const legacyBlDeptTitle = [blLabel, deptLabel].filter(Boolean).join(" ").trim();
    if (
      !currentTitle ||
      currentTitle === currentAutoTitle ||
      currentTitle === prevMonthDeptBlTitle ||
      currentTitle === prevDeptBlTitle ||
      currentTitle === legacyBlDeptTitle
    ) {
      return buildDefaultMilestoneTitle(
        next.businessLineId ?? ms.businessLineId,
        next.departmentCode ?? ms.departmentCode,
        next.startDate ?? ms.startDate,
        next.dueDate ?? ms.dueDate
      );
    }
    return ms.title;
  };

  const applyReschedule = (msId: string) => {
    const nextMilestones = payload.milestones.map((item) =>
      item.id === msId
        ? {
            ...item,
            quarter: rescheduleForm.quarter,
            startDate: rescheduleForm.startDate,
            dueDate: rescheduleForm.dueDate,
            title: resolveMilestoneTitle(item, {
              startDate: rescheduleForm.startDate,
              dueDate: rescheduleForm.dueDate,
            }),
          }
        : item
    );
    trackMilestoneMove(msId, nextMilestones);
    onChange({
      ...payload,
      milestones: nextMilestones,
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
        departmentCode: "",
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
              <h3 className="text-base font-bold text-slate-900">Management Objectives</h3>
              <p className="text-xs text-slate-500">Define management and operational objectives, link each to a responsible department, and schedule target dates.</p>
            </div>
            {canEdit && (
              <NexaButton variant="outline" size="sm" onClick={addObjective}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Add Management Objective
              </NexaButton>
            )}
          </div>

          {payload.objectives.length === 0 ? (
            <div className="p-6 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-500">
              No management objectives added yet. Click &ldquo;Add Management Objective&rdquo; to define one.
            </div>
          ) : (
            <div className="space-y-4">
              {payload.objectives.map((obj, idx) => {
                const patchObj = (patch: Partial<WizardObjective>) => {
                  const copy = [...payload.objectives];
                  copy[idx] = { ...copy[idx], ...patch };
                  onChange({ ...payload, objectives: copy });
                };
                const linkedDept = obj.departmentCode
                  ? departments.find((d) => d.code === obj.departmentCode)
                  : undefined;
                return (
                  <div key={obj.id} className="p-4 border border-slate-200 rounded-xl space-y-3 bg-slate-50/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-700">Management Objective #{idx + 1}</span>
                        {obj.departmentCode && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                            {linkedDept?.name || obj.departmentCode}
                          </span>
                        )}
                        {(obj.quarter || obj.startDate || obj.endDate) && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                            {[
                              obj.quarter ? `Q${obj.quarter}` : "",
                              obj.startDate && obj.endDate
                                ? `${obj.startDate} → ${obj.endDate}`
                                : obj.startDate || obj.endDate || "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </div>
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
                      <select
                        disabled={!canEdit}
                        value={obj.departmentCode || ""}
                        onChange={(e) => patchObj({ departmentCode: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      >
                        <option value="">Link to Department (optional)...</option>
                        {departments.map((d) => (
                          <option key={d.code} value={d.code}>{d.name}</option>
                        ))}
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
                      <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                        <label className="space-y-1">
                          <span className="block text-[11px] font-semibold text-slate-600">Target Quarter</span>
                          <select
                            disabled={!canEdit}
                            value={obj.quarter ? String(obj.quarter) : ""}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (!raw) {
                                patchObj({ quarter: null });
                                return;
                              }
                              const qNum = Number(raw) as 1 | 2 | 3 | 4;
                              const yr = Number(payload.planningPeriod.fiscalYear || new Date().getFullYear());
                              const qStartMonth = String((qNum - 1) * 3 + 1).padStart(2, "0");
                              const qEndMonth = String(qNum * 3).padStart(2, "0");
                              const lastDay = new Date(Date.UTC(yr, qNum * 3, 0)).getUTCDate();
                              patchObj({
                                quarter: qNum,
                                startDate: `${yr}-${qStartMonth}-01`,
                                endDate: `${yr}-${qEndMonth}-${String(lastDay).padStart(2, "0")}`,
                              });
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                          >
                            <option value="">Full Year / Unscheduled</option>
                            <option value="1">Q1 (Jan – Mar)</option>
                            <option value="2">Q2 (Apr – Jun)</option>
                            <option value="3">Q3 (Jul – Sep)</option>
                            <option value="4">Q4 (Oct – Dec)</option>
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[11px] font-semibold text-slate-600">Start Date</span>
                          <input
                            type="date"
                            disabled={!canEdit}
                            value={obj.startDate || ""}
                            onChange={(e) => patchObj({ startDate: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[11px] font-semibold text-slate-600">End / Due Date</span>
                          <input
                            type="date"
                            disabled={!canEdit}
                            value={obj.endDate || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (obj.quarter !== null && val) {
                                patchObj({
                                  endDate: val,
                                  quarter: quarterFromDate(val, obj.quarter as 1 | 2 | 3 | 4),
                                });
                              } else {
                                patchObj({ endDate: val });
                              }
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                          />
                        </label>
                      </div>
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
                        className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                      <input
                        disabled={!canEdit}
                        value={obj.successIndicators.join(", ")}
                        onChange={(e) => patchObj({ successIndicators: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                        placeholder={QUESTION_PLACEHOLDERS.objectiveCriteria}
                        className="md:col-span-3 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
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
        subtasks: [],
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
              <NexaCard key={q} className="p-5 space-y-3 overflow-visible">
                <div
                  ref={(el) => {
                    quarterTopRefs.current[q] = el;
                  }}
                  className="flex items-center justify-between scroll-mt-4"
                >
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
                  <>
                    <div className="space-y-3">
                    {qMilestones.map((ms, msIdx) => {
                      const patchMs = (patch: Partial<WizardMilestone>) => {
                        const nextMilestones = payload.milestones.map((item) =>
                          item.id === ms.id ? { ...item, ...patch } : item
                        );
                        if (
                          "title" in patch ||
                          "startDate" in patch ||
                          "dueDate" in patch ||
                          "quarter" in patch
                        ) {
                          trackMilestoneMove(ms.id, nextMilestones);
                        }
                        onChange({
                          ...payload,
                          milestones: nextMilestones,
                        });
                      };
                      return (
                        <div
                          key={ms.id}
                          ref={(el) => {
                            milestoneCardRefs.current[ms.id] = el;
                          }}
                          className={`p-3 border rounded-xl space-y-2 scroll-mt-6 transition-all duration-300 ${
                            highlightedMilestoneId === ms.id
                              ? "border-indigo-300 bg-indigo-50/40 ring-2 ring-indigo-400/70"
                              : msIdx % 2 === 1
                              ? "border-slate-300/80 bg-slate-100/90"
                              : "border-slate-200 bg-white"
                          }`}
                        >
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
                                  title: resolveMilestoneTitle(ms, { businessLineId: val }),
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
                              onChange={(e) => {
                                const val = e.target.value;
                                patchMs({
                                  departmentCode: val,
                                  title: resolveMilestoneTitle(ms, { departmentCode: val }),
                                });
                              }}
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
                              onChange={(e) => {
                                const val = e.target.value;
                                patchMs({
                                  startDate: val,
                                  title: resolveMilestoneTitle(ms, { startDate: val }),
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                            />
                            <input
                              type="date"
                              disabled={!canEdit}
                              value={ms.dueDate}
                              onChange={(e) => {
                                const val = e.target.value;
                                patchMs({
                                  dueDate: val,
                                  title: resolveMilestoneTitle(ms, { dueDate: val }),
                                });
                              }}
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
                          {renderSubtasksChecklist(ms)}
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
                    <div className="sticky bottom-3 pt-1 flex justify-end pointer-events-none">
                      <button
                        type="button"
                        onClick={() => scrollToQuarterTop(q)}
                        title={`Scroll to top of Q${q} milestones`}
                        className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur border border-slate-200 shadow-sm text-[11px] font-semibold text-slate-700 hover:text-indigo-600 hover:border-indigo-300 transition-colors cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                        Top of Q{q}
                      </button>
                    </div>
                  </>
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
                  {sortMilestonesByDate(payload.milestones.filter((m) => m.quarter === q)).map((m, mIdx) => (
                    <div
                      key={m.id}
                      className={`p-2 rounded-lg border text-xs ${
                        mIdx % 2 === 1
                          ? "bg-slate-100/90 border-slate-300/80"
                          : "bg-white border-slate-200"
                      }`}
                    >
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
                        {(m.subtasks || []).length > 0 && (
                          <span className="ml-1.5 font-semibold text-indigo-600">
                            · {(m.subtasks || []).filter((s) => s.completed).length}/{(m.subtasks || []).length} sub-tasks
                          </span>
                        )}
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
            {sortMilestonesByDate(payload.milestones).map((m, mIdx) => (
              <div
                key={m.id}
                className={`flex items-center gap-3 p-2.5 border rounded-xl text-xs ${
                  mIdx % 2 === 1
                    ? "bg-slate-100/90 border-slate-300/80"
                    : "bg-white border-slate-200"
                }`}
              >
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
            {sortMilestonesByDate(payload.milestones).map((m, mIdx) => (
              <div
                key={m.id}
                className={`px-4 py-3 space-y-2 text-xs ${
                  mIdx % 2 === 1 ? "bg-slate-100/80" : "bg-white"
                }`}
              >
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
                {((m.subtasks || []).length > 0 || canEdit) && renderSubtasksChecklist(m)}
              </div>
            ))}
          </div>
        )}
      </NexaCard>
      {(() => {
        const scheduledObjectives = payload.objectives.filter(
          (o) => o.quarter || o.startDate || o.endDate
        );
        if (scheduledObjectives.length === 0) return null;
        return (
          <NexaCard className="p-5 space-y-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">Scheduled Management Objectives</h4>
              <p className="text-xs text-slate-500">
                Linked departments and target windows defined in Stage 02.
              </p>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {scheduledObjectives.map((o) => {
                const deptName = o.departmentCode
                  ? departments.find((d) => d.code === o.departmentCode)?.name || o.departmentCode
                  : "Company-wide";
                const dateRange =
                  o.startDate && o.endDate
                    ? `${o.startDate} → ${o.endDate}`
                    : o.startDate || o.endDate || "Unscheduled dates";
                return (
                  <div key={o.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-800">{o.title || "Untitled Objective"}</span>
                      <span className="text-slate-500">
                        · {deptName}
                        {o.quarter ? ` · Q${o.quarter}` : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <NexaBadge
                        variant={
                          o.priority === "critical"
                            ? "danger"
                            : o.priority === "high"
                            ? "warning"
                            : "default"
                        }
                      >
                        {o.priority}
                      </NexaBadge>
                      <span className="text-slate-600">{dateRange}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </NexaCard>
        );
      })()}
    </div>
  );
}
