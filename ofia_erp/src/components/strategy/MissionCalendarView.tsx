"use client";

import React, { useEffect, useState } from "react";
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
                        <div key={m.id} className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 font-semibold truncate" title={m.title}>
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
                      <div className="col-span-3 pr-2 truncate font-semibold text-slate-800" title={m.title}>
                        {m.title}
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
            {data.milestones.map((m: any) => (
              <div key={m.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-bold text-slate-900">{m.title}</span>
                  <p className="text-slate-500 mt-0.5">
                    {m.department_code || "Company-wide"} • {String(m.start_date).slice(0, 10)} → {String(m.due_date).slice(0, 10)}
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
                    <button onClick={() => deleteMilestone(m.id)} className="text-rose-600 hover:underline font-semibold">
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
