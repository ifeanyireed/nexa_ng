"use client";

import React, { useEffect, useState } from "react";
import {
  fetchStrategyDirectory,
  strategyFetch,
  type StrategyDepartmentOption,
} from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import type { PortalScope } from "./MissionControlView";

export function DepartmentMissionsView({ portalScope }: { portalScope: PortalScope }) {
  const [tab, setTab] = useState<"missions" | "directory">("missions");
  const [data, setData] = useState<any>({ departmentMissions: [], directory: [], deliverables: [] });
  const [missions, setMissions] = useState<any[]>([]);
  const [businessLines, setBusinessLines] = useState<any[]>([]);
  const [departments, setDepartments] = useState<StrategyDepartmentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [selectedDeptCode, setSelectedDeptCode] = useState<string>("");

  // Create form
  const [deptCode, setDeptCode] = useState("");
  const [missionId, setMissionId] = useState("");
  const [blId, setBlId] = useState("");
  const [statement, setStatement] = useState("");
  const [qTargets, setQTargets] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const canCreate = portalScope === "gm" || portalScope === "md" || portalScope === "manager";

  const load = async () => {
    setLoading(true);
    try {
      const [deptRes, misRes, dir] = await Promise.all([
        strategyFetch("/api/erp/strategy/departments"),
        strategyFetch("/api/erp/strategy/missions"),
        fetchStrategyDirectory(),
      ]);
      const dj = await deptRes.json();
      const mj = await misRes.json();
      if (dj.success) setData(dj);
      if (mj.success) {
        setMissions(mj.missions || []);
        setBusinessLines(mj.businessLines || []);
        if (!missionId && mj.missions?.[0]?.id) setMissionId(mj.missions[0].id);
      }
      setDepartments(dir.departments);
      if (!deptCode && dir.departments[0]?.departmentCode) setDeptCode(dir.departments[0].departmentCode);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createDeptMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptCode || !statement.trim()) return;
    setSaving(true);
    setMsg("");
    try {
      const deptObj = departments.find((d) => d.departmentCode === deptCode);
      const res = await strategyFetch("/api/erp/strategy/departments", {
        method: "POST",
        body: JSON.stringify({
          departmentCode: deptCode,
          departmentName: deptObj?.departmentName || deptCode,
          missionId,
          businessLineId: blId,
          missionStatement: statement.trim(),
          quarterlyTargets: qTargets.trim() ? { summary: qTargets.trim() } : {},
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to create department mission");
      setStatement("");
      setQTargets("");
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async (id: string, action: "gm_review" | "md_approve", recommendChanges = false) => {
    setMsg("");
    const res = await strategyFetch("/api/erp/strategy/departments", {
      method: "PATCH",
      body: JSON.stringify({ id, action, recommendChanges, notes: reviewNotes[id] || "" }),
    });
    const j = await res.json();
    if (!res.ok) setMsg(j.error || "Failed to update mission");
    await load();
  };

  const selectedDeptDeliverables = selectedDeptCode
    ? (data.deliverables || []).filter((d: any) => d.department_code === selectedDeptCode)
    : [];
  const selectedDeptMission = selectedDeptCode
    ? (data.departmentMissions || []).find((m: any) => m.department_code === selectedDeptCode)
    : null;

  return (
    <div className="space-y-5">
      <div className="flex gap-2">
        <button
          onClick={() => setTab("missions")}
          className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === "missions" ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-700"}`}
        >
          Department Missions
        </button>
        <button
          onClick={() => setTab("directory")}
          className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === "directory" ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-700"}`}
        >
          Department Directory
        </button>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{msg}</div>
      )}

      {canCreate && tab === "missions" && (
        <NexaCard className="p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Propose / Create Department Mission</h3>
          <form onSubmit={createDeptMission} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Select Department</option>
              {departments.map((d) => (
                <option key={d.departmentCode} value={d.departmentCode}>{d.departmentName}</option>
              ))}
            </select>
            <select
              value={missionId}
              onChange={(e) => setMissionId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Parent Annual Mission</option>
              {missions.map((m) => (
                <option key={m.id} value={m.id}>{m.title}</option>
              ))}
            </select>
            <select
              value={blId}
              onChange={(e) => setBlId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Business Line (Optional)</option>
              {businessLines.map((bl) => (
                <option key={bl.id} value={bl.id}>{bl.name}</option>
              ))}
            </select>
            <input
              value={qTargets}
              onChange={(e) => setQTargets(e.target.value)}
              placeholder="Quarterly Targets Summary"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="Department mission statement..."
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs md:col-span-3"
            />
            <NexaButton type="submit" disabled={saving}>
              {saving ? "Saving..." : "Submit Mission"}
            </NexaButton>
          </form>
        </NexaCard>
      )}

      <NexaCard className="p-5">
        {loading ? (
          <p className="text-xs text-slate-500">Loading departments...</p>
        ) : tab === "missions" ? (
          data.departmentMissions.length === 0 ? (
            <p className="text-xs text-slate-500">No department missions created yet.</p>
          ) : (
            <div className="space-y-3">
              {data.departmentMissions.map((m: any) => (
                <div key={m.id} className="p-4 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{m.department_name}</span>
                        <NexaBadge variant={m.proposal_status === "approved" ? "success" : m.proposal_status === "changes_requested" ? "danger" : "warning"}>
                          {m.proposal_status}
                        </NexaBadge>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{m.mission_statement}</p>
                      {m.quarterly_targets?.summary && (
                        <p className="text-[11px] text-slate-500 mt-0.5">Targets: {m.quarterly_targets.summary}</p>
                      )}
                      {m.gm_review_notes && (
                        <p className="text-[11px] text-indigo-700 mt-0.5">GM Notes: {m.gm_review_notes}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {portalScope === "gm" && (m.proposal_status === "submitted" || m.proposal_status === "changes_requested") && (
                        <>
                          <input
                            value={reviewNotes[m.id] || ""}
                            onChange={(e) => setReviewNotes((p) => ({ ...p, [m.id]: e.target.value }))}
                            placeholder="Review notes (optional)"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                          />
                          <NexaButton onClick={() => handleReview(m.id, "gm_review", false)}>Mark GM Reviewed</NexaButton>
                          <NexaButton variant="outline" onClick={() => handleReview(m.id, "gm_review", true)}>Request Changes</NexaButton>
                        </>
                      )}
                      {portalScope === "md" && m.proposal_status !== "approved" && (
                        <NexaButton onClick={() => handleReview(m.id, "md_approve")}>Approve Mission</NexaButton>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {data.directory.length === 0 ? (
                <p className="text-xs text-slate-500">No departments have missions or deliverables yet.</p>
              ) : (
                data.directory.map((d: any) => (
                  <button
                    key={d.departmentCode}
                    type="button"
                    onClick={() => setSelectedDeptCode(d.departmentCode)}
                    className={`text-left p-4 rounded-xl border transition cursor-pointer ${
                      selectedDeptCode === d.departmentCode
                        ? "border-indigo-500 bg-indigo-50/40"
                        : "border-slate-200 bg-slate-50/50 hover:border-indigo-300"
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-900">{d.departmentName}</p>
                    <p className="text-xs text-slate-500 mt-1">Head: {d.headName}</p>
                    <p className="text-xs text-slate-600 mt-2">
                      Deliverables: {d.approvedDeliverables}/{d.totalDeliverables} • Blocked/Overdue: {d.blockedDeliverables} • Score: {d.executionScore}%
                    </p>
                  </button>
                ))
              )}
            </div>

            {selectedDeptCode && (
              <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/30 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">{selectedDeptCode} Workspace</h4>
                  <button onClick={() => setSelectedDeptCode("")} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
                    Close
                  </button>
                </div>
                {selectedDeptMission && (
                  <p className="text-xs text-slate-700">Mission: {selectedDeptMission.mission_statement}</p>
                )}
                {selectedDeptDeliverables.length === 0 ? (
                  <p className="text-xs text-slate-500">No deliverables assigned to this department yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {selectedDeptDeliverables.map((d: any) => (
                      <div key={d.id} className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          {d.title} ({d.accountable_owner_name || d.accountable_owner_id})
                        </span>
                        <NexaBadge variant={d.status === "approved" ? "success" : d.status === "blocked" ? "danger" : "warning"}>
                          {d.status}
                        </NexaBadge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
