"use client";

import React, { useEffect, useState } from "react";
import {
  fetchStrategyDirectory,
  strategyFetch,
  type StrategyStaffMember,
} from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import type { PortalScope } from "./MissionControlView";

export function MonthlyCheckpointsView({ portalScope }: { portalScope: PortalScope }) {
  const [data, setData] = useState<any>({ checkpoints: [], items: [], eligibility: [] });
  const [staff, setStaff] = useState<StrategyStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  // Generate form
  const [empId, setEmpId] = useState("");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [month, setMonth] = useState(String(new Date().getMonth() + 1));

  // Inline edit / modal states
  const [expandedId, setExpandedId] = useState("");
  const [editingScoresId, setEditingScoresId] = useState("");
  const [scoreEdit, setScoreEdit] = useState({ qualityPoints: 0, timelinessPoints: 0, reportingPoints: 0, collaborationPoints: 0, managerNotes: "" });
  const [disputeId, setDisputeId] = useState("");
  const [disputeReason, setDisputeReason] = useState("");
  const [unlockId, setUnlockId] = useState("");
  const [unlockReason, setUnlockReason] = useState("");
  const [bonusAmounts, setBonusAmounts] = useState<Record<string, string>>({});

  const canGenerate = portalScope === "manager" || portalScope === "gm" || portalScope === "md";

  const load = async () => {
    setLoading(true);
    try {
      const [res, dir] = await Promise.all([
        strategyFetch("/api/erp/strategy/checkpoints"),
        fetchStrategyDirectory(),
      ]);
      const j = await res.json();
      if (j.success) setData(j);
      setStaff(dir.staff);
      if (!empId && dir.staff[0]?.id) setEmpId(dir.staff[0].id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const generateCheckpoint = async (bulk = false) => {
    setSaving(true);
    setMsg("");
    try {
      const person = staff.find((s) => s.id === empId);
      const res = await strategyFetch("/api/erp/strategy/checkpoints", {
        method: "POST",
        body: JSON.stringify(
          bulk
            ? { kind: "bulk_generate", periodYear: Number(year), periodMonth: Number(month) }
            : {
                kind: "checkpoint",
                employeeId: empId,
                employeeName: person?.name || empId,
                departmentCode: person?.department || "",
                periodYear: Number(year),
                periodMonth: Number(month),
              }
        ),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to generate checkpoint");
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const act = async (payload: any) => {
    setMsg("");
    const res = await strategyFetch("/api/erp/strategy/checkpoints", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg(j.error || "Action failed");
      return;
    }
    setEditingScoresId("");
    setDisputeId("");
    setDisputeReason("");
    setUnlockId("");
    setUnlockReason("");
    await load();
  };

  return (
    <div className="space-y-5">
      <NexaCard className="p-4 bg-indigo-50/50 border-indigo-200">
        <p className="text-xs font-semibold text-indigo-900">
          Variable Compensation Safeguard: Monthly checkpoints determine variable performance bonus/commission eligibility only. Ordinary earned base salary is never withheld for missed targets, and approved HR leave is excluded from penalties.
        </p>
      </NexaCard>

      {msg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{msg}</div>
      )}

      {canGenerate && (
        <NexaCard className="p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Generate Monthly Checkpoints</h3>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <select value={empId} onChange={(e) => setEmpId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white md:col-span-2">
              <option value="">Select Employee</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.department || s.role})</option>
              ))}
            </select>
            <input type="number" value={year} onChange={(e) => setYear(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <select value={month} onChange={(e) => setMonth(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>Month {m}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <NexaButton disabled={saving || !empId} onClick={() => generateCheckpoint(false)}>Generate</NexaButton>
              <NexaButton variant="outline" disabled={saving} onClick={() => generateCheckpoint(true)}>Bulk All</NexaButton>
            </div>
          </div>
        </NexaCard>
      )}

      <NexaCard className="p-5">
        <h3 className="text-base font-bold text-slate-900 mb-4">Monthly Checkpoints</h3>
        {loading ? (
          <p className="text-xs text-slate-500">Loading checkpoints...</p>
        ) : data.checkpoints.length === 0 ? (
          <p className="text-xs text-slate-500">No monthly checkpoints generated yet.</p>
        ) : (
          <div className="space-y-3">
            {data.checkpoints.map((c: any) => {
              const chkItems = (data.items || []).filter((i: any) => i.checkpoint_id === c.id);
              return (
                <div key={c.id} className="p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{c.employee_name || c.employee_id}</span>
                        <NexaBadge variant={c.status === "locked" ? "success" : "warning"}>{c.status}</NexaBadge>
                        {c.dispute_status !== "none" && <NexaBadge variant="danger">Dispute: {c.dispute_status}</NexaBadge>}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Period: {c.period_year}-{String(c.period_month).padStart(2, "0")} • Approved: {c.approved_count}/{c.assigned_count} • Leave Excluded: {c.approved_leave_days}d • Score: <strong>{c.final_execution_score}/100</strong>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Deliverables: {c.deliverables_points} • Quality: {c.quality_points} • Timeliness: {c.timeliness_points} • Reporting: {c.reporting_points} • Collaboration: {c.collaboration_points}
                      </p>
                      {c.dispute_reason && <p className="text-xs text-rose-600 mt-1">Dispute Reason: {c.dispute_reason}</p>}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <NexaButton variant="outline" onClick={() => setExpandedId(expandedId === c.id ? "" : c.id)}>
                        {expandedId === c.id ? "Hide Items" : `Items (${chkItems.length})`}
                      </NexaButton>
                      {(portalScope === "manager" || portalScope === "gm") && c.status === "draft" && (
                        <>
                          <NexaButton
                            variant="outline"
                            onClick={() => {
                              setEditingScoresId(c.id);
                              setScoreEdit({
                                qualityPoints: Number(c.quality_points || 0),
                                timelinessPoints: Number(c.timeliness_points || 0),
                                reportingPoints: Number(c.reporting_points || 0),
                                collaborationPoints: Number(c.collaboration_points || 0),
                                managerNotes: c.manager_notes || "",
                              });
                            }}
                          >
                            Edit Scores
                          </NexaButton>
                          <NexaButton onClick={() => act({ id: c.id, action: "approve_and_lock" })}>Approve & Lock</NexaButton>
                        </>
                      )}
                      {portalScope === "gm" && c.status !== "locked" && (
                        <NexaButton variant="outline" onClick={() => act({ id: c.id, action: "gm_escalate" })}>Escalate</NexaButton>
                      )}
                      {(portalScope === "gm" || portalScope === "md") && c.dispute_status === "disputed" && (
                        <NexaButton onClick={() => act({ id: c.id, action: "resolve_dispute", resolutionNote: "Reviewed by executive" })}>
                          Resolve Dispute
                        </NexaButton>
                      )}
                      {portalScope === "md" && c.status === "locked" && (
                        <NexaButton variant="outline" onClick={() => setUnlockId(c.id)}>MD Unlock</NexaButton>
                      )}
                      {portalScope === "employee" && c.dispute_status === "none" && (
                        <NexaButton variant="outline" onClick={() => setDisputeId(c.id)}>Dispute</NexaButton>
                      )}
                    </div>
                  </div>

                  {editingScoresId === c.id && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
                      <input type="number" step="0.5" value={scoreEdit.qualityPoints} onChange={(e) => setScoreEdit((p) => ({ ...p, qualityPoints: Number(e.target.value) }))} placeholder="Quality" className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white" />
                      <input type="number" step="0.5" value={scoreEdit.timelinessPoints} onChange={(e) => setScoreEdit((p) => ({ ...p, timelinessPoints: Number(e.target.value) }))} placeholder="Timeliness" className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white" />
                      <input type="number" step="0.5" value={scoreEdit.reportingPoints} onChange={(e) => setScoreEdit((p) => ({ ...p, reportingPoints: Number(e.target.value) }))} placeholder="Reporting" className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white" />
                      <input type="number" step="0.5" value={scoreEdit.collaborationPoints} onChange={(e) => setScoreEdit((p) => ({ ...p, collaborationPoints: Number(e.target.value) }))} placeholder="Collab" className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white" />
                      <input value={scoreEdit.managerNotes} onChange={(e) => setScoreEdit((p) => ({ ...p, managerNotes: e.target.value }))} placeholder="Manager notes" className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white" />
                      <NexaButton onClick={() => act({ id: c.id, action: "update_scores", ...scoreEdit })}>Save Scores</NexaButton>
                    </div>
                  )}

                  {disputeId === c.id && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex gap-2 text-xs">
                      <input value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} placeholder="Explain why you are disputing this score..." className="px-3 py-1.5 rounded-lg border border-rose-200 flex-1 bg-white" />
                      <NexaButton onClick={() => act({ id: c.id, action: "dispute", reason: disputeReason })}>Submit Dispute</NexaButton>
                    </div>
                  )}

                  {unlockId === c.id && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex gap-2 text-xs">
                      <input value={unlockReason} onChange={(e) => setUnlockReason(e.target.value)} placeholder="Mandatory MD audit reason to unlock..." className="px-3 py-1.5 rounded-lg border border-amber-200 flex-1 bg-white" />
                      <NexaButton onClick={() => act({ id: c.id, action: "md_unlock_override", reason: unlockReason })}>Confirm Unlock</NexaButton>
                    </div>
                  )}

                  {expandedId === c.id && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-100">
                      {chkItems.length === 0 ? (
                        <p className="text-xs text-slate-400">No deliverable line items captured for this checkpoint.</p>
                      ) : (
                        chkItems.map((it: any) => (
                          <div key={it.id} className="p-2 rounded-lg bg-slate-50 flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800">{it.deliverable_title}</span>
                            <span className="text-slate-600">{it.status_at_checkpoint} • {it.timeliness_status} • {it.points_awarded} pts</span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </NexaCard>

      {/* Variable Payment Eligibility Table */}
      <NexaCard className="p-5">
        <h3 className="text-base font-bold text-slate-900 mb-3">Variable Payment Eligibility</h3>
        {(data.eligibility || []).length === 0 ? (
          <p className="text-xs text-slate-500">Lock a monthly checkpoint to generate variable bonus eligibility.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-4">Employee</th>
                  <th className="py-2 pr-4">Period</th>
                  <th className="py-2 pr-4">Score</th>
                  <th className="py-2 pr-4">Band</th>
                  <th className="py-2 pr-4">Eligibility %</th>
                  <th className="py-2 pr-4">Status</th>
                  {(portalScope === "gm" || portalScope === "md") && <th className="py-2">Queue to Accounting</th>}
                </tr>
              </thead>
              <tbody>
                {data.eligibility.map((el: any) => (
                  <tr key={el.id} className="border-b border-slate-100">
                    <td className="py-2.5 pr-4 font-bold text-slate-800">{el.employee_name || el.employee_id}</td>
                    <td className="py-2.5 pr-4">{el.period_year}-{String(el.period_month).padStart(2, "0")}</td>
                    <td className="py-2.5 pr-4 font-semibold">{el.execution_score}/100</td>
                    <td className="py-2.5 pr-4">{el.assessment_band}</td>
                    <td className="py-2.5 pr-4 font-bold text-indigo-600">{el.eligibility_pct}%</td>
                    <td className="py-2.5 pr-4"><NexaBadge variant={el.eligibility_status === "queued_to_accounting" ? "success" : "warning"}>{el.eligibility_status}</NexaBadge></td>
                    {(portalScope === "gm" || portalScope === "md") && (
                      <td className="py-2.5">
                        {el.eligibility_status !== "queued_to_accounting" && el.eligibility_pct > 0 && (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              value={bonusAmounts[el.id] || ""}
                              onChange={(e) => setBonusAmounts((p) => ({ ...p, [el.id]: e.target.value }))}
                              placeholder="Bonus ₦"
                              className="px-2 py-1 rounded-lg border border-slate-200 w-24"
                            />
                            <NexaButton onClick={() => act({ id: el.checkpoint_id, action: "queue_variable_payout", bonusAmount: Number(bonusAmounts[el.id] || 0) })}>
                              Queue AP
                            </NexaButton>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </NexaCard>
    </div>
  );
}
