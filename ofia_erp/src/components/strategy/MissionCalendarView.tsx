"use client";

import React, { useEffect, useState } from "react";
import { CalendarClock, Copy, X } from "lucide-react";
import {
  fetchStrategyDirectory,
  strategyFetch,
  type StrategyDepartmentOption,
  type StrategyStaffMember,
} from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import type { PortalScope } from "./MissionControlView";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function MissionCalendarView({ portalScope }: { portalScope: PortalScope }) {
  const [viewMode, setViewMode] = useState<"calendar" | "timeline" | "list">("calendar");
  const [data, setData] = useState<any>({ milestones: [], dependencyWarnings: [], conflictAlerts: [] });
  const [departments, setDepartments] = useState<StrategyDepartmentOption[]>([]);
  const [staff, setStaff] = useState<StrategyStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [calDate, setCalDate] = useState(() => new Date());
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<{
    id: string;
    title: string;
    startDate: string;
    dueDate: string;
    reason: string;
  } | null>(null);
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  type MilestoneSubtask = { id: string; title: string; completed: boolean };

  const normalizeSubtasks = (raw: any): MilestoneSubtask[] => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  };

  const updateMilestoneSubtasks = async (m: any, nextSubtasks: MilestoneSubtask[]) => {
    setData((prev: any) => ({
      ...prev,
      milestones: (prev.milestones || []).map((item: any) =>
        item.id === m.id ? { ...item, subtasks: nextSubtasks } : item
      ),
    }));
    const res = await strategyFetch("/api/erp/strategy/calendar", {
      method: "PATCH",
      body: JSON.stringify({ id: m.id, subtasks: nextSubtasks }),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg(j.error || "Failed to update sub-tasks");
      await load();
    }
  };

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

  // Create form
  const [title, setTitle] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [category, setCategory] = useState("quarterly_milestone");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [predecessorId, setPredecessorId] = useState("");
  const [ownerId, setOwnerId] = useState("");

  const canCreate = portalScope === "gm" || portalScope === "md" || portalScope === "manager";

  const load = async () => {
    setLoading(true);
    try {
      const [res, dir] = await Promise.all([
        strategyFetch("/api/erp/strategy/calendar"),
        fetchStrategyDirectory(),
      ]);
      const j = await res.json();
      if (j.success) setData(j);
      setDepartments(dir.departments);
      setStaff(dir.staff);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setMsg("");
    try {
      const res = await strategyFetch("/api/erp/strategy/calendar", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          departmentCode: deptCode,
          category,
          startDate,
          dueDate,
          predecessorMilestoneId: predecessorId,
          ownerId,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to create milestone");
      setTitle("");
      setPredecessorId("");
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    const res = await strategyFetch("/api/erp/strategy/calendar", {
      method: "PATCH",
      body: JSON.stringify({ id, status }),
    });
    const j = await res.json();
    if (!res.ok) setMsg(j.error || "Failed to update milestone");
    await load();
  };

  const deleteMilestone = async (id: string) => {
    const res = await strategyFetch(`/api/erp/strategy/calendar?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const j = await res.json();
    if (!res.ok) setMsg(j.error || "Failed to delete milestone");
    await load();
  };

  const duplicateMilestone = async (m: any) => {
    setSaving(true);
    setMsg("");
    try {
      const res = await strategyFetch("/api/erp/strategy/calendar", {
        method: "POST",
        body: JSON.stringify({
          title: `${m.title} (Copy)`,
          departmentCode: m.department_code || "",
          category: m.category || "quarterly_milestone",
          startDate: String(m.start_date || m.due_date).slice(0, 10),
          dueDate: String(m.due_date).slice(0, 10),
          businessLineId: m.business_line_id || "",
          missionId: m.mission_id || "",
          ownerId: m.owner_id || "",
          description: m.description || "",
          status: "planned",
          subtasks: normalizeSubtasks(m.subtasks).map((st) => ({
            ...st,
            id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            completed: false,
          })),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to duplicate milestone");
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openReschedule = (m: any) => {
    setRescheduleTarget({
      id: m.id,
      title: m.title,
      startDate: String(m.start_date || m.due_date).slice(0, 10),
      dueDate: String(m.due_date).slice(0, 10),
      reason: "",
    });
  };

  const applyReschedule = async () => {
    if (!rescheduleTarget) return;
    setSaving(true);
    setMsg("");
    try {
      const res = await strategyFetch("/api/erp/strategy/calendar", {
        method: "PATCH",
        body: JSON.stringify({
          id: rescheduleTarget.id,
          startDate: rescheduleTarget.startDate,
          dueDate: rescheduleTarget.dueDate,
          reason: rescheduleTarget.reason.trim(),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to reschedule milestone");
      setRescheduleTarget(null);
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const ymPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Annual Mission Calendar</h3>
          <p className="text-xs text-slate-500">
            Parent scheduling layer for milestones, launches, campaigns, and checkpoints (separate from HR Corporate Calendar).
          </p>
        </div>
        <div className="flex gap-1.5 bg-white border border-slate-200 rounded-xl p-1">
          {(["calendar", "timeline", "list"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setViewMode(m)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize ${
                viewMode === m ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {m === "timeline" ? "Timeline / Gantt" : m}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{msg}</div>
      )}

      {canCreate && (
        <NexaCard className="p-5">
          <h4 className="text-sm font-bold text-slate-900 mb-3">Schedule Milestone / Launch / Checkpoint</h4>
          <form onSubmit={createMilestone} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Milestone title"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs md:col-span-2"
            />
            <select
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Company-Wide</option>
              {departments.map((d) => (
                <option key={d.departmentCode} value={d.departmentCode}>{d.departmentName}</option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="quarterly_milestone">Quarterly Milestone</option>
              <option value="product_launch">Product Launch</option>
              <option value="marketing_campaign">Marketing Campaign</option>
              <option value="engineering_release">Engineering Release</option>
              <option value="monthly_checkpoint">Monthly Checkpoint</option>
              <option value="deliverable_deadline">Deliverable Deadline</option>
            </select>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <select
              value={predecessorId}
              onChange={(e) => setPredecessorId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">No Predecessor</option>
              {data.milestones.map((m: any) => (
                <option key={m.id} value={m.id}>After: {m.title}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white flex-1 min-w-0"
              >
                <option value="">Owner</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <NexaButton type="submit" disabled={saving}>Add</NexaButton>
            </div>
          </form>
        </NexaCard>
      )}

      {(data.dependencyWarnings.length > 0 || data.conflictAlerts.length > 0) && (
        <NexaCard className="p-4 border-amber-200 bg-amber-50/60 space-y-2">
          <p className="text-xs font-bold text-amber-900">
            {data.dependencyWarnings.length} dependency warning(s) • {data.conflictAlerts.length} deadline conflict alert(s)
          </p>
          {data.dependencyWarnings.map((w: any, i: number) => (
            <p key={i} className="text-xs text-amber-800">• Dependency: <strong>{w.title}</strong> — {w.reason}</p>
          ))}
          {data.conflictAlerts.map((c: any, i: number) => (
            <p key={i} className="text-xs text-amber-800">
              • Conflict on {c.date} ({c.departmentCode}): {c.titles.join(", ")}
            </p>
          ))}
        </NexaCard>
      )}

      <NexaCard className="p-5">
        {canCreate && rescheduleTarget && (
          <div className="mb-4 p-4 rounded-xl border border-indigo-200 bg-indigo-50/70 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-indigo-900">
                Reschedule: {rescheduleTarget.title}
              </span>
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
                    onClick={() =>
                      setRescheduleTarget((prev) =>
                        prev
                          ? {
                              ...prev,
                              startDate: shiftIsoDate(prev.startDate, btn.days, btn.months) || prev.startDate,
                              dueDate: shiftIsoDate(prev.dueDate, btn.days, btn.months) || prev.dueDate,
                            }
                          : null
                      )
                    }
                    className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-indigo-100"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-600">Start Date</span>
                <input
                  type="date"
                  value={rescheduleTarget.startDate}
                  onChange={(e) =>
                    setRescheduleTarget((prev) => (prev ? { ...prev, startDate: e.target.value } : null))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[11px] font-semibold text-slate-600">Due Date</span>
                <input
                  type="date"
                  value={rescheduleTarget.dueDate}
                  onChange={(e) =>
                    setRescheduleTarget((prev) => (prev ? { ...prev, dueDate: e.target.value } : null))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                />
              </label>
              <label className="space-y-1 md:col-span-2">
                <span className="block text-[11px] font-semibold text-slate-600">Reason (optional)</span>
                <input
                  value={rescheduleTarget.reason}
                  onChange={(e) =>
                    setRescheduleTarget((prev) => (prev ? { ...prev, reason: e.target.value } : null))
                  }
                  placeholder="Why is this milestone being rescheduled?"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <NexaButton variant="outline" size="sm" onClick={() => setRescheduleTarget(null)}>
                Cancel
              </NexaButton>
              <NexaButton size="sm" disabled={saving} onClick={applyReschedule}>
                Save Reschedule
              </NexaButton>
            </div>
          </div>
        )}
        {loading ? (
          <p className="text-xs text-slate-500">Loading Mission Calendar...</p>
        ) : viewMode === "calendar" ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">
                {MONTHS[month]} {year}
              </h4>
              <div className="flex gap-2">
                <NexaButton variant="outline" onClick={() => setCalDate(new Date(year, month - 1, 1))}>Prev</NexaButton>
                <NexaButton variant="outline" onClick={() => setCalDate(new Date(year, month + 1, 1))}>Next</NexaButton>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1.5 text-[11px]">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="font-bold text-slate-500 text-center py-1">{d}</div>
              ))}
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <div key={`empty-${i}`} className="min-h-[76px] rounded-xl bg-slate-50/40" />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                const dayStr = `${ymPrefix}-${String(day).padStart(2, "0")}`;
                const dayItems = data.milestones.filter((m: any) => String(m.due_date).slice(0, 10) === dayStr);
                return (
                  <div key={day} className="min-h-[76px] p-1.5 rounded-xl border border-slate-200 bg-white">
                    <div className="font-bold text-slate-700 mb-1">{day}</div>
                    <div className="space-y-1">
                      {dayItems.map((m: any) => (
                        <div
                          key={m.id}
                          onClick={() => canCreate && openReschedule(m)}
                          className={`px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 font-semibold truncate ${
                            canCreate ? "cursor-pointer hover:bg-indigo-100" : ""
                          }`}
                          title={canCreate ? `${m.title} (click to reschedule)` : m.title}
                        >
                          {m.title}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : viewMode === "timeline" ? (
          <div className="overflow-x-auto">
            <div className="min-w-[780px] space-y-2">
              <div className="grid grid-cols-13 gap-1 text-[11px] font-bold text-slate-500 border-b border-slate-200 pb-2">
                <div className="col-span-3">Milestone</div>
                {MONTHS.map((m) => (
                  <div key={m} className="text-center">{m}</div>
                ))}
              </div>
              {data.milestones.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No milestones scheduled yet.</p>
              ) : (
                data.milestones.map((m: any) => {
                  const sM = Math.max(0, new Date(m.start_date || m.due_date).getMonth());
                  const eM = Math.max(sM, new Date(m.due_date).getMonth());
                  return (
                    <div key={m.id} className="grid grid-cols-13 gap-1 items-center text-xs py-1.5 border-b border-slate-100">
                      <div className="col-span-3 pr-2 flex items-center justify-between gap-1.5 min-w-0">
                        <span className="truncate font-semibold text-slate-800" title={m.title}>
                          {m.title}
                        </span>
                        {canCreate && (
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
                              className={rescheduleTarget?.id === m.id ? "text-indigo-600" : "text-slate-400 hover:text-indigo-600"}
                            >
                              <CalendarClock className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                      {MONTHS.map((_, idx) => {
                        const active = idx >= sM && idx <= eM;
                        return (
                          <div key={idx} className="h-5 flex items-center">
                            {active && (
                              <div className={`w-full h-3.5 rounded ${m.status === "completed" ? "bg-emerald-500" : m.status === "blocked" ? "bg-rose-500" : "bg-indigo-500"}`} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : data.milestones.length === 0 ? (
          <p className="text-xs text-slate-500">No milestones scheduled yet.</p>
        ) : (
          <div className="space-y-2.5">
            {data.milestones.map((m: any, mIdx: number) => {
              const subtasks = normalizeSubtasks(m.subtasks);
              const doneCount = subtasks.filter((s) => s.completed).length;
              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-xl border space-y-2.5 text-xs ${
                    mIdx % 2 === 1
                      ? "border-slate-300/80 bg-slate-100/90"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-bold text-slate-900">{m.title}</span>
                      <p className="text-slate-500 mt-0.5">
                        {m.department_code || "Company-wide"} • {String(m.start_date).slice(0, 10)} → {String(m.due_date).slice(0, 10)}
                        {subtasks.length > 0 && ` • ${doneCount}/${subtasks.length} sub-tasks`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <NexaBadge variant="neutral">{m.category}</NexaBadge>
                      {canCreate ? (
                        <select
                          value={m.status}
                          onChange={(e) => updateStatus(m.id, e.target.value)}
                          className="px-2 py-1 rounded-lg border border-slate-200 text-xs bg-white"
                        >
                          <option value="planned">planned</option>
                          <option value="in_progress">in_progress</option>
                          <option value="completed">completed</option>
                          <option value="delayed">delayed</option>
                          <option value="blocked">blocked</option>
                        </select>
                      ) : (
                        <NexaBadge variant={m.status === "completed" ? "success" : "warning"}>{m.status}</NexaBadge>
                      )}
                      {canCreate && (
                        <>
                          <button
                            type="button"
                            title="Duplicate milestone"
                            disabled={saving}
                            onClick={() => duplicateMilestone(m)}
                            className="text-slate-500 hover:text-indigo-600 inline-flex items-center gap-1 font-semibold"
                          >
                            <Copy className="w-3.5 h-3.5" /> Duplicate
                          </button>
                          <button
                            type="button"
                            title="Reschedule milestone"
                            onClick={() => openReschedule(m)}
                            className={`inline-flex items-center gap-1 font-semibold ${
                              rescheduleTarget?.id === m.id ? "text-indigo-600" : "text-slate-500 hover:text-indigo-600"
                            }`}
                          >
                            <CalendarClock className="w-3.5 h-3.5" /> Reschedule
                          </button>
                          <button onClick={() => deleteMilestone(m.id)} className="text-rose-600 hover:underline font-semibold">
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {(subtasks.length > 0 || canCreate) && (
                    <div className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700">Sub-tasks</span>
                        {subtasks.length > 0 && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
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
                                disabled={!canCreate}
                                checked={st.completed}
                                onChange={() =>
                                  updateMilestoneSubtasks(
                                    m,
                                    subtasks.map((item) =>
                                      item.id === st.id ? { ...item, completed: !item.completed } : item
                                    )
                                  )
                                }
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              />
                              <span className={`flex-1 ${st.completed ? "line-through text-slate-400" : "text-slate-700"}`}>
                                {st.title}
                              </span>
                              {canCreate && (
                                <button
                                  type="button"
                                  title="Remove sub-task"
                                  onClick={() =>
                                    updateMilestoneSubtasks(
                                      m,
                                      subtasks.filter((item) => item.id !== st.id)
                                    )
                                  }
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {canCreate && (
                        <div className="flex items-center gap-1.5">
                          <input
                            value={subtaskDrafts[m.id] || ""}
                            onChange={(e) => setSubtaskDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                const title = (subtaskDrafts[m.id] || "").trim();
                                if (!title) return;
                                updateMilestoneSubtasks(m, [
                                  ...subtasks,
                                  { id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, title, completed: false },
                                ]);
                                setSubtaskDrafts((prev) => ({ ...prev, [m.id]: "" }));
                              }
                            }}
                            placeholder="Add a milestone sub-task..."
                            className="flex-1 px-2.5 py-1 rounded-md border border-slate-200 text-xs bg-white focus:outline-none focus:border-indigo-400"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const title = (subtaskDrafts[m.id] || "").trim();
                              if (!title) return;
                              updateMilestoneSubtasks(m, [
                                ...subtasks,
                                { id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, title, completed: false },
                              ]);
                              setSubtaskDrafts((prev) => ({ ...prev, [m.id]: "" }));
                            }}
                            className="px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 shrink-0"
                          >
                            Add
                          </button>
                        </div>
                      )}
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
