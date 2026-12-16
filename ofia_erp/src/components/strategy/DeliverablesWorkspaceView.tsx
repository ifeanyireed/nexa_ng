"use client";

import React, { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import {
  fetchStrategyDirectory,
  strategyFetch,
  type StrategyCrmCampaignOption,
  type StrategyDepartmentOption,
  type StrategyStaffMember,
} from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import type { PortalScope } from "./MissionControlView";

const STATUS_BADGE: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  approved: "success",
  submitted_for_review: "warning",
  changes_requested: "danger",
  blocked: "danger",
  overdue: "danger",
};

const KANBAN_COLS = [
  { key: "open", label: "Not Started / Scheduled", statuses: ["draft", "scheduled", "not_started"] },
  { key: "in_progress", label: "In Progress", statuses: ["in_progress"] },
  { key: "review", label: "Submitted for Review", statuses: ["submitted_for_review"] },
  { key: "attention", label: "Changes / Blocked / Overdue", statuses: ["changes_requested", "blocked", "overdue"] },
  { key: "approved", label: "Approved", statuses: ["approved"] },
];

export function DeliverablesWorkspaceView({ portalScope }: { portalScope: PortalScope }) {
  const [viewMode, setViewMode] = useState<"list" | "kanban" | "dependencies" | "workload">("list");
  const [data, setData] = useState<any>({ deliverables: [], dependencies: [], contributors: [], evidence: [], comments: [], workload: [] });
  const [deptMissions, setDeptMissions] = useState<any[]>([]);
  const [milestones, setMilestones] = useState<any[]>([]);
  const [staff, setStaff] = useState<StrategyStaffMember[]>([]);
  const [departments, setDepartments] = useState<StrategyDepartmentOption[]>([]);
  const [campaigns, setCampaigns] = useState<StrategyCrmCampaignOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [filterDept, setFilterDept] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");

  // Create form
  const [title, setTitle] = useState("");
  const [deptCode, setDeptCode] = useState("");
  const [deptMissionId, setDeptMissionId] = useState("");
  const [milestoneId, setMilestoneId] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [priority, setPriority] = useState("medium");
  const [weight, setWeight] = useState("10");
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10));
  const [acceptanceCriteria, setAcceptanceCriteria] = useState("");

  // Dependencies form
  const [depDeliverableId, setDepDeliverableId] = useState("");
  const [depDependsOnId, setDepDependsOnId] = useState("");

  // Detail modal inputs
  const [submittedNotes, setSubmittedNotes] = useState("");
  const [submittedVal, setSubmittedVal] = useState("");
  const [blockerReason, setBlockerReason] = useState("");
  const [qualityRating, setQualityRating] = useState("8");
  const [evidenceLink, setEvidenceLink] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [evidenceNotes, setEvidenceNotes] = useState("");
  const [uploadingFile, setUploadingFile] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [contributorId, setContributorId] = useState("");

  const canCreate = portalScope === "gm" || portalScope === "md" || portalScope === "manager";

  const load = async () => {
    setLoading(true);
    try {
      const [res, dmRes, calRes, dir] = await Promise.all([
        strategyFetch("/api/erp/strategy/deliverables"),
        strategyFetch("/api/erp/strategy/departments"),
        strategyFetch("/api/erp/strategy/calendar"),
        fetchStrategyDirectory(),
      ]);
      const j = await res.json();
      const dmj = await dmRes.json();
      const cj = await calRes.json();
      if (j.success) setData(j);
      if (dmj.success) setDeptMissions(dmj.departmentMissions || []);
      if (cj.success) setMilestones(cj.milestones || []);
      setStaff(dir.staff);
      setDepartments(dir.departments);
      setCampaigns(dir.campaigns);
      if (!deptCode && dir.departments[0]?.departmentCode) setDeptCode(dir.departments[0].departmentCode);
      if (!ownerId && dir.staff[0]?.id) setOwnerId(dir.staff[0].id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !ownerId) return;
    setSaving(true);
    setMsg("");
    try {
      const owner = staff.find((s) => s.id === ownerId);
      const res = await strategyFetch("/api/erp/strategy/deliverables", {
        method: "POST",
        body: JSON.stringify({
          kind: "deliverable",
          title: title.trim(),
          departmentCode: deptCode,
          departmentMissionId: deptMissionId,
          milestoneId,
          crmCampaignId: campaignId,
          accountableOwnerId: ownerId,
          accountableOwnerName: owner?.name || ownerId,
          priority,
          weight: Number(weight || 10),
          dueDate,
          acceptanceCriteria: acceptanceCriteria.trim(),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to create assignment");
      setTitle("");
      setAcceptanceCriteria("");
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const patchDeliverable = async (payload: any) => {
    setMsg("");
    const res = await strategyFetch("/api/erp/strategy/deliverables", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg(j.error || "Failed to update deliverable");
      return;
    }
    await load();
  };

  const addDependency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depDeliverableId || !depDependsOnId) return;
    setMsg("");
    const res = await strategyFetch("/api/erp/strategy/deliverables", {
      method: "POST",
      body: JSON.stringify({
        kind: "dependency",
        deliverableId: depDeliverableId,
        dependsOnDeliverableId: depDependsOnId,
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg(j.error || "Failed to link dependency");
      return;
    }
    setDepDeliverableId("");
    setDepDependsOnId("");
    await load();
  };

  const removeSubRecord = async (kind: "dependency" | "contributor", id: string) => {
    await strategyFetch(`/api/erp/strategy/deliverables?kind=${kind}&id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  };

  const handleFileUpload = async (file: File) => {
    if (!selectedId) return;
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const up = await fetch("/api/upload", { method: "POST", body: fd });
      const upJson = await up.json();
      const fileUrl = upJson.url || upJson.secure_url || "";
      if (!fileUrl) throw new Error(upJson.error || "Upload failed");
      await strategyFetch("/api/erp/strategy/deliverables", {
        method: "POST",
        body: JSON.stringify({
          kind: "evidence",
          deliverableId: selectedId,
          fileUrl,
          fileName: file.name,
          evidenceType: "file",
          notes: evidenceNotes,
        }),
      });
      setEvidenceNotes("");
      await load();
    } catch (err: any) {
      setMsg(err.message || "File upload failed");
    } finally {
      setUploadingFile(false);
    }
  };

  const attachEvidenceLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || (!evidenceLink.trim() && !evidenceRef.trim())) return;
    await strategyFetch("/api/erp/strategy/deliverables", {
      method: "POST",
      body: JSON.stringify({
        kind: "evidence",
        deliverableId: selectedId,
        linkUrl: evidenceLink.trim(),
        crmRecordRef: evidenceRef.trim(),
        evidenceType: evidenceRef.trim() ? "crm_record" : "link",
        notes: evidenceNotes.trim(),
      }),
    });
    setEvidenceLink("");
    setEvidenceRef("");
    setEvidenceNotes("");
    await load();
  };

  const postComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !commentText.trim()) return;
    await strategyFetch("/api/erp/strategy/deliverables", {
      method: "POST",
      body: JSON.stringify({
        kind: "comment",
        deliverableId: selectedId,
        body: commentText.trim(),
      }),
    });
    setCommentText("");
    await load();
  };

  const addContributor = async () => {
    if (!selectedId || !contributorId) return;
    const person = staff.find((s) => s.id === contributorId);
    await strategyFetch("/api/erp/strategy/deliverables", {
      method: "POST",
      body: JSON.stringify({
        kind: "contributor",
        deliverableId: selectedId,
        userId: contributorId,
        userName: person?.name || contributorId,
      }),
    });
    setContributorId("");
    await load();
  };

  const filtered = (data.deliverables || []).filter((d: any) => {
    if (filterDept && d.department_code !== filterDept) return false;
    if (filterStatus && d.status !== filterStatus) return false;
    return true;
  });

  const selected = (data.deliverables || []).find((d: any) => d.id === selectedId);
  const selectedEvidence = (data.evidence || []).filter((e: any) => e.deliverable_id === selectedId);
  const selectedComments = (data.comments || []).filter((c: any) => c.deliverable_id === selectedId);
  const selectedContributors = (data.contributors || []).filter((c: any) => c.deliverable_id === selectedId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Deliverables & Assignments</h3>
          <p className="text-xs text-slate-500">
            Single accountable owner per assignment • 10-status lifecycle • Evidence, contributors & dependencies.
          </p>
        </div>
        <div className="flex gap-1.5 bg-white border border-slate-200 rounded-xl p-1">
          {(["list", "kanban", "dependencies", "workload"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setViewMode(m)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize ${
                viewMode === m ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{msg}</div>
      )}

      {canCreate && (
        <NexaCard className="p-5">
          <h4 className="text-sm font-bold text-slate-900 mb-3">Assign Deliverable</h4>
          <form onSubmit={createDeliverable} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Assignment title"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs md:col-span-2"
            />
            <select value={deptCode} onChange={(e) => setDeptCode(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Department</option>
              {departments.map((d) => (
                <option key={d.departmentCode} value={d.departmentCode}>{d.departmentName}</option>
              ))}
            </select>
            <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Accountable Owner</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.department || s.role})</option>
              ))}
            </select>
            <select value={deptMissionId} onChange={(e) => setDeptMissionId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Link Dept Mission (Optional)</option>
              {deptMissions.map((dm) => (
                <option key={dm.id} value={dm.id}>{dm.department_name}: {String(dm.mission_statement || "").slice(0, 40)}</option>
              ))}
            </select>
            <select value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Link Milestone (Optional)</option>
              {milestones.map((m) => (
                <option key={m.id} value={m.id}>{m.title}</option>
              ))}
            </select>
            <select value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Link CRM Campaign (Optional)</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
              <input type="number" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="Pts" className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs w-16" />
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-200 text-xs flex-1 min-w-0" />
            </div>
            <input
              value={acceptanceCriteria}
              onChange={(e) => setAcceptanceCriteria(e.target.value)}
              placeholder="Acceptance criteria (what verified completion looks like)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs md:col-span-3"
            />
            <NexaButton type="submit" disabled={saving}>{saving ? "Assigning..." : "Create Assignment"}</NexaButton>
          </form>
        </NexaCard>
      )}

      {/* Filters */}
      {(viewMode === "list" || viewMode === "kanban") && (
        <div className="flex flex-wrap gap-2">
          <select value={filterDept} onChange={(e) => setFilterDept(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white">
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.departmentCode} value={d.departmentCode}>{d.departmentName}</option>
            ))}
          </select>
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white">
            <option value="">All Statuses</option>
            {["not_started", "in_progress", "submitted_for_review", "changes_requested", "approved", "overdue", "blocked"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      )}

      <NexaCard className="p-5">
        {loading ? (
          <p className="text-xs text-slate-500">Loading deliverables...</p>
        ) : viewMode === "workload" ? (
          data.workload.length === 0 ? (
            <p className="text-xs text-slate-500">No active workload items.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {data.workload.map((w: any) => (
                <div key={w.ownerId} className="p-4 rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-slate-900">{w.ownerName}</p>
                    {(w.overdueCount > 0 || w.activeCount >= 6) && (
                      <NexaBadge variant="danger">Overloaded</NexaBadge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">{w.departmentCode}</p>
                  <p className="text-xs text-slate-700 mt-2">
                    Active: {w.activeCount} • High/Crit: {w.highPriorityCount} • Due Soon: {w.dueSoonCount} • Overdue: {w.overdueCount}
                  </p>
                </div>
              ))}
            </div>
          )
        ) : viewMode === "dependencies" ? (
          <div className="space-y-4">
            {canCreate && (
              <form onSubmit={addDependency} className="grid grid-cols-1 md:grid-cols-3 gap-3 pb-4 border-b border-slate-200">
                <select value={depDeliverableId} onChange={(e) => setDepDeliverableId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                  <option value="">Blocked Deliverable...</option>
                  {data.deliverables.map((d: any) => (
                    <option key={d.id} value={d.id}>{d.title}</option>
                  ))}
                </select>
                <select value={depDependsOnId} onChange={(e) => setDepDependsOnId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                  <option value="">Depends On Predecessor...</option>
                  {data.deliverables.map((d: any) => (
                    <option key={d.id} value={d.id}>{d.title}</option>
                  ))}
                </select>
                <NexaButton type="submit">Link Dependency</NexaButton>
              </form>
            )}
            {(data.dependencies || []).length === 0 ? (
              <p className="text-xs text-slate-500">No deliverable dependencies configured yet.</p>
            ) : (
              <div className="space-y-2">
                {data.dependencies.map((dep: any) => {
                  const child = data.deliverables.find((x: any) => x.id === dep.deliverable_id);
                  const parent = data.deliverables.find((x: any) => x.id === dep.depends_on_deliverable_id);
                  return (
                    <div key={dep.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                      <span>
                        <strong>{child?.title || dep.deliverable_id}</strong> depends on{" "}
                        <strong>{parent?.title || dep.depends_on_deliverable_id}</strong>{" "}
                        <NexaBadge variant={parent?.status === "approved" ? "success" : "warning"}>
                          {parent?.status || "unknown"}
                        </NexaBadge>
                      </span>
                      {canCreate && (
                        <button onClick={() => removeSubRecord("dependency", dep.id)} className="text-rose-600 hover:underline font-semibold">
                          Remove
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : viewMode === "kanban" ? (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {KANBAN_COLS.map((col) => {
              const colItems = filtered.filter((d: any) => col.statuses.includes(d.status));
              return (
                <div key={col.key} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>{col.label}</span>
                    <NexaBadge variant="neutral">{colItems.length}</NexaBadge>
                  </div>
                  <div className="space-y-2">
                    {colItems.map((d: any) => (
                      <div
                        key={d.id}
                        onClick={() => setSelectedId(d.id)}
                        className="p-3 rounded-xl bg-white border border-slate-200 hover:border-indigo-400 cursor-pointer space-y-1.5 text-xs"
                      >
                        <p className="font-bold text-slate-900">{d.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {d.accountable_owner_name || d.accountable_owner_id} • {String(d.due_date).slice(0, 10)}
                        </p>
                        <div className="flex items-center justify-between">
                          <NexaBadge variant={STATUS_BADGE[d.status] || "neutral"}>{d.status}</NexaBadge>
                          <span className="text-[11px] font-semibold text-slate-500">{d.weight} pts</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-xs text-slate-500">No deliverables match your filters.</p>
        ) : (
          <div className="space-y-3">
            {filtered.map((d: any) => (
              <div key={d.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="cursor-pointer" onClick={() => setSelectedId(d.id)}>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 hover:text-indigo-600">{d.title}</span>
                    <NexaBadge variant={STATUS_BADGE[d.status] || "neutral"}>{d.status}</NexaBadge>
                    <NexaBadge variant="neutral">{d.priority}</NexaBadge>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Owner: {d.accountable_owner_name || d.accountable_owner_id} • Dept: {d.department_code} • Due: {String(d.due_date).slice(0, 10)} • Weight: {d.weight} pts
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <NexaButton variant="outline" onClick={() => setSelectedId(d.id)}>Details & Evidence</NexaButton>
                  {portalScope === "employee" && ["not_started", "in_progress", "changes_requested"].includes(d.status) && (
                    <NexaButton onClick={() => patchDeliverable({ id: d.id, status: "submitted_for_review" })}>Submit for Review</NexaButton>
                  )}
                  {(portalScope === "manager" || portalScope === "gm") && d.status === "submitted_for_review" && (
                    <>
                      <NexaButton onClick={() => patchDeliverable({ id: d.id, status: "approved", qualityRating: Number(qualityRating || 8) })}>Approve</NexaButton>
                      <NexaButton variant="outline" onClick={() => patchDeliverable({ id: d.id, status: "changes_requested" })}>Request Changes</NexaButton>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </NexaCard>

      {/* Deliverable Detail Drawer / Panel */}
      {selected && (
        <NexaCard className="p-5 border-indigo-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-base font-bold text-slate-900">{selected.title}</h4>
                <NexaBadge variant={STATUS_BADGE[selected.status] || "neutral"}>{selected.status}</NexaBadge>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Owner: {selected.accountable_owner_name} • Acceptance: {selected.acceptance_criteria || "None specified"}
              </p>
            </div>
            <NexaButton variant="outline" onClick={() => setSelectedId("")}>Close</NexaButton>
          </div>

          {/* Workflow Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="font-bold text-slate-800">Submission & Blocker Controls</p>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={submittedVal}
                  onChange={(e) => setSubmittedVal(e.target.value)}
                  placeholder="Result value"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 w-28 bg-white"
                />
                <input
                  value={submittedNotes}
                  onChange={(e) => setSubmittedNotes(e.target.value)}
                  placeholder="Submission summary notes"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 flex-1 bg-white"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <NexaButton variant="outline" onClick={() => patchDeliverable({ id: selected.id, status: "in_progress" })}>
                  Mark In Progress
                </NexaButton>
                <NexaButton
                  onClick={() =>
                    patchDeliverable({
                      id: selected.id,
                      status: "submitted_for_review",
                      submittedResultValue: Number(submittedVal || 0),
                      submittedResultNotes: submittedNotes,
                    })
                  }
                >
                  Submit for Review
                </NexaButton>
              </div>
              <div className="flex gap-2 pt-2">
                <input
                  value={blockerReason}
                  onChange={(e) => setBlockerReason(e.target.value)}
                  placeholder="Blocker reason..."
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 flex-1 bg-white"
                />
                <NexaButton
                  variant="outline"
                  onClick={() =>
                    patchDeliverable({
                      id: selected.id,
                      status: "blocked",
                      blockerReason,
                      escalatedToGm: true,
                    })
                  }
                >
                  Block & Escalate GM
                </NexaButton>
              </div>
            </div>

            {(portalScope === "manager" || portalScope === "gm" || portalScope === "md") && (
              <div className="space-y-2 p-3 rounded-xl bg-indigo-50/40 border border-indigo-200">
                <p className="font-bold text-slate-800">Reviewer Acceptance</p>
                <div className="flex items-center gap-2">
                  <label className="text-slate-600">Quality (1–10):</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={qualityRating}
                    onChange={(e) => setQualityRating(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 w-20 bg-white"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <NexaButton onClick={() => patchDeliverable({ id: selected.id, status: "approved", qualityRating: Number(qualityRating || 8) })}>
                    Approve Deliverable
                  </NexaButton>
                  <NexaButton variant="outline" onClick={() => patchDeliverable({ id: selected.id, status: "changes_requested" })}>
                    Request Changes
                  </NexaButton>
                </div>
              </div>
            )}
          </div>

          {/* Evidence & Contributors */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2 p-3 rounded-xl border border-slate-200">
              <p className="font-bold text-slate-800">Evidence & Attachments ({selectedEvidence.length})</p>
              <form onSubmit={attachEvidenceLink} className="space-y-2">
                <input value={evidenceLink} onChange={(e) => setEvidenceLink(e.target.value)} placeholder="Evidence URL (doc, video, sheet)" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200" />
                <input value={evidenceRef} onChange={(e) => setEvidenceRef(e.target.value)} placeholder="CRM / Accounting Record Ref (optional)" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200" />
                <div className="flex items-center gap-2">
                  <NexaButton type="submit">Attach Link/Ref</NexaButton>
                  <label className="px-3 py-1.5 rounded-lg border border-slate-200 cursor-pointer font-semibold hover:bg-slate-50">
                    {uploadingFile ? "Uploading..." : "Upload File"}
                    <input type="file" className="hidden" onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])} />
                  </label>
                </div>
              </form>
              {selectedEvidence.map((ev: any) => (
                <div key={ev.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between">
                  <span className="truncate">{ev.file_name || ev.link_url || ev.crm_record_ref}</span>
                  {(ev.file_url || ev.link_url) && (
                    <a href={ev.file_url || ev.link_url} target="_blank" rel="noreferrer" aria-label="Open evidence" title="Open" className="text-indigo-600 hover:text-indigo-800 ml-2 inline-flex items-center">
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-3 p-3 rounded-xl border border-slate-200">
              <div>
                <p className="font-bold text-slate-800 mb-1.5">Contributors ({selectedContributors.length})</p>
                <div className="flex gap-2 mb-2">
                  <select value={contributorId} onChange={(e) => setContributorId(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 flex-1 bg-white">
                    <option value="">Add contributor...</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <NexaButton variant="outline" onClick={addContributor}>Add</NexaButton>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedContributors.map((c: any) => (
                    <span key={c.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                      {c.user_name}
                      <button onClick={() => removeSubRecord("contributor", c.id)} className="text-rose-500">×</button>
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-bold text-slate-800 mb-1.5">Comments ({selectedComments.length})</p>
                <form onSubmit={postComment} className="flex gap-2 mb-2">
                  <input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Add update or comment..." className="px-2.5 py-1.5 rounded-lg border border-slate-200 flex-1" />
                  <NexaButton type="submit">Post</NexaButton>
                </form>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {selectedComments.map((c: any) => (
                    <div key={c.id} className="p-2 rounded-lg bg-slate-50">
                      <span className="font-bold text-slate-800">{c.author_name}: </span>
                      <span className="text-slate-600">{c.body}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </NexaCard>
      )}
    </div>
  );
}
