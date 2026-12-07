"use client";

import React, { useState, useEffect, useCallback } from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaInput } from "@/components/nexa/NexaInput";
import { useERPStore } from "@/lib/erp-store";
import { useActiveTenant } from "@/lib/tenant-context";
import { useAuth } from "@/components/nexa/AuthContext";
import { hrCalendarFetch, useSignedInERPUser } from "@/lib/hr-calendar-client";
import { ShieldCheck, Calendar, Sliders, AlertTriangle, Award } from "lucide-react";

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function HrLeaveManagementPage() {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);
  const { users } = useERPStore();
  const actor = useSignedInERPUser(users);

  const [tab, setTab] = useState<"approvals" | "calendar" | "policies" | "entitlements">("approvals");
  const [requests, setRequests] = useState<any[]>([]);
  const [leaveCalendar, setLeaveCalendar] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [globalBlackoutMonths, setGlobalBlackoutMonths] = useState<number[]>([1, 12]);
  const [groups, setGroups] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [commentsById, setCommentsById] = useState<Record<string, string>>({});

  // Entitlement Group / Assignment form state
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDays, setNewGroupDays] = useState(20);
  const [assignEmpId, setAssignEmpId] = useState("");
  const [assignGroupId, setAssignGroupId] = useState("");
  const [assignPctAdj, setAssignPctAdj] = useState(0);
  const [assignFixedOverride, setAssignFixedOverride] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [leaveRes, polRes, entRes] = await Promise.all([
        hrCalendarFetch("/api/erp/hr-calendar/leave", { tenantSlug: activeTenant?.slug, actor }),
        hrCalendarFetch("/api/erp/hr-calendar/leave/policies", { tenantSlug: activeTenant?.slug, actor }),
        hrCalendarFetch("/api/erp/hr-calendar/leave/entitlements", { tenantSlug: activeTenant?.slug, actor }),
      ]);
      setRequests(leaveRes.requests || []);
      setLeaveCalendar(leaveRes.leaveCalendar || []);
      setPolicies(polRes.policies || []);
      if (polRes.globalSettings?.blackoutMonths) {
        setGlobalBlackoutMonths(polRes.globalSettings.blackoutMonths);
      }
      setGroups(entRes.groups || []);
      setAssignments(entRes.assignments || []);
      if (!assignGroupId && entRes.groups?.[0]?.id) {
        setAssignGroupId(entRes.groups[0].id);
      }
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.slug, actor?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDecision = async (reqItem: any, action: "approve" | "reject" | "classify_unpaid") => {
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/leave", {
        method: "PATCH",
        tenantSlug: activeTenant?.slug,
        actor,
        body: {
          id: reqItem.id,
          action,
          expectedStage: action === "classify_unpaid" ? undefined : reqItem.currentStage,
          comments: commentsById[reqItem.id] || "",
        },
      });
      setFeedback({
        type: "ok",
        msg:
          action === "classify_unpaid"
            ? "Excess leave classified as Unpaid Leave and employee notified."
            : `Leave request ${action}d at stage '${reqItem.currentStage}'.`,
      });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleSaveGlobalBlackout = async () => {
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/leave/policies", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { action: "save_global_settings", blackoutMonths: globalBlackoutMonths },
      });
      setFeedback({ type: "ok", msg: "Global Leave Blackout Months updated across all leave types." });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleSavePolicy = async (p: any) => {
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/leave/policies", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: p,
      });
      setFeedback({ type: "ok", msg: `Updated policy for ${p.displayName}.` });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/leave/entitlements", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { action: "save_group", name: newGroupName, baseAnnualDays: Number(newGroupDays) },
      });
      setNewGroupName("");
      setFeedback({ type: "ok", msg: "Entitlement group saved." });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleAssignEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/leave/entitlements", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: {
          action: "assign_employee",
          employeeId: assignEmpId,
          groupId: assignGroupId,
          percentageAdjustment: Number(assignPctAdj),
          fixedDayOverride: assignFixedOverride !== "" ? Number(assignFixedOverride) : null,
        },
      });
      setFeedback({ type: "ok", msg: "Employee entitlement updated." });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  return (
    <BusinessShell
      title="Leave Management, Policies & Entitlement Matrix"
      subtitle="Multi-stage approvals, 5-day duration limits, blackout periods, annual entitlement groups, and unpaid leave classification."
      action={
        <div className="flex flex-wrap gap-2">
          <NexaButton size="sm" variant={tab === "approvals" ? "primary" : "outline"} onClick={() => setTab("approvals")}>
            <ShieldCheck className="w-3.5 h-3.5 mr-1.5" /> Approval Centre ({requests.length})
          </NexaButton>
          <NexaButton size="sm" variant={tab === "calendar" ? "primary" : "outline"} onClick={() => setTab("calendar")}>
            <Calendar className="w-3.5 h-3.5 mr-1.5" /> Restricted Calendar ({leaveCalendar.length})
          </NexaButton>
          <NexaButton size="sm" variant={tab === "policies" ? "primary" : "outline"} onClick={() => setTab("policies")}>
            <Sliders className="w-3.5 h-3.5 mr-1.5" /> Leave Policies
          </NexaButton>
          <NexaButton size="sm" variant={tab === "entitlements" ? "primary" : "outline"} onClick={() => setTab("entitlements")}>
            <Award className="w-3.5 h-3.5 mr-1.5" /> Entitlement Matrix
          </NexaButton>
        </div>
      }
    >
      {feedback && (
        <div className={`mb-4 p-3 rounded-lg text-sm font-medium border ${feedback.type === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"}`}>
          {feedback.msg}
        </div>
      )}

      {loading ? (
        <NexaCard className="p-8 text-center text-sm">Loading leave management...</NexaCard>
      ) : tab === "approvals" ? (
        <div className="space-y-3">
          {requests.length === 0 ? (
            <NexaCard className="p-8 text-center text-sm text-[var(--nexa-text-secondary)]">No leave applications found.</NexaCard>
          ) : (
            requests.map((r) => (
              <NexaCard key={r.id} className="p-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm">{r.employeeName}</span>
                      <NexaBadge variant="info">{r.department || "General"}</NexaBadge>
                      <NexaBadge variant={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "warning"}>
                        {r.status.replace(/_/g, " ")}
                      </NexaBadge>
                      <NexaBadge variant={r.leaveClassification === "unpaid" ? "warning" : "default"}>
                        {r.leaveClassification.replace(/_/g, " ").toUpperCase()}
                      </NexaBadge>
                      {r.isExcessRequest && (
                        <NexaBadge variant="danger">
                          <AlertTriangle className="w-3 h-3 mr-1 inline" /> Excess Leave (0 Paid Bal)
                        </NexaBadge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--nexa-text-secondary)]">
                      <strong>{r.leaveType}</strong> · {r.startDate} to {r.endDate} ({r.daysCount} working days) — {r.reason}
                    </p>
                    {r.hrClassificationNotes && (
                      <p className="text-xs text-amber-800">HR Classification Note: {r.hrClassificationNotes}</p>
                    )}
                    {r.approvals?.length > 0 && (
                      <div className="text-[11px] text-[var(--nexa-text-secondary)] pt-1">
                        History: {r.approvals.map((a: any) => `${a.stage}: ${a.decision} by ${a.approverName}`).join(" → ")}
                      </div>
                    )}
                  </div>
                  {["pending_line_manager", "pending_hr", "pending_md"].includes(r.status) && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <NexaInput
                        placeholder="Decision / justification..."
                        value={commentsById[r.id] || ""}
                        onChange={(e) => setCommentsById({ ...commentsById, [r.id]: e.target.value })}
                        className="w-48"
                      />
                      {r.isExcessRequest && r.leaveClassification !== "unpaid" && (
                        <NexaButton size="sm" variant="primary" onClick={() => handleDecision(r, "classify_unpaid")}>
                          Approve as Unpaid
                        </NexaButton>
                      )}
                      <NexaButton size="sm" variant="primary" onClick={() => handleDecision(r, "approve")}>Approve</NexaButton>
                      <NexaButton size="sm" variant="outline" onClick={() => handleDecision(r, "reject")}>Reject</NexaButton>
                    </div>
                  )}
                </div>
              </NexaCard>
            ))
          )}
        </div>
      ) : tab === "calendar" ? (
        <NexaCard className="p-5">
          <h3 className="text-base font-bold mb-3">Restricted Approved Leave Calendar</h3>
          {leaveCalendar.length === 0 ? (
            <p className="text-sm text-[var(--nexa-text-secondary)]">No approved leave entries yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {leaveCalendar.map((item) => (
                <div key={item.id} className="p-3 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">{item.employeeName}</span>
                    <NexaBadge variant={item.leaveClassification === "unpaid" ? "warning" : "success"}>
                      {item.leaveClassification}
                    </NexaBadge>
                  </div>
                  <div className="text-xs text-[var(--nexa-text-secondary)]">{item.department} · {item.leaveType}</div>
                  <div className="text-xs font-semibold mt-1">{item.startDate} → {item.endDate} ({item.daysCount} working days)</div>
                </div>
              ))}
            </div>
          )}
        </NexaCard>
      ) : tab === "policies" ? (
        <div className="space-y-6">
          {/* One Global Leave Blackout Months Setting */}
          <NexaCard className="p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold">Global Leave Blackout Months</h3>
                <p className="text-xs text-[var(--nexa-text-secondary)]">
                  Applies company-wide across all leave categories (initially January &amp; December).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {MONTH_LABELS.map((mLabel, mIdx) => {
                  const mNum = mIdx + 1;
                  const active = globalBlackoutMonths.includes(mNum);
                  return (
                    <button
                      key={mNum}
                      type="button"
                      onClick={() => {
                        setGlobalBlackoutMonths((prev) =>
                          active ? prev.filter((x) => x !== mNum) : [...prev, mNum]
                        );
                      }}
                      className={`px-2.5 py-1 rounded border text-xs font-semibold ${
                        active ? "bg-rose-600 text-white border-rose-600" : "border-[var(--nexa-border)]"
                      }`}
                    >
                      {mLabel}
                    </button>
                  );
                })}
                <NexaButton size="sm" variant="primary" onClick={handleSaveGlobalBlackout} className="ml-2">
                  Save Blackout Months
                </NexaButton>
              </div>
            </div>
          </NexaCard>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {policies.map((p, idx) => (
            <NexaCard key={p.id} className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm">{p.displayName}</span>
                <div className="flex gap-1.5">
                  <NexaBadge variant={p.isPaidCategory ? "success" : "warning"}>{p.isPaidCategory ? "Paid" : "Unpaid"}</NexaBadge>
                  {p.exemptFromMaxDuration && <NexaBadge variant="info">Max-Duration Exempt</NexaBadge>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {p.leaveType !== "annual" ? (
                  <div>
                    <label className="font-semibold block mb-1">Annual Entitlement (Days)</label>
                    <NexaInput
                      type="number"
                      value={p.annualEntitlementDays}
                      onChange={(e) => {
                        const next = [...policies];
                        next[idx] = { ...p, annualEntitlementDays: Number(e.target.value) };
                        setPolicies(next);
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex items-center px-2.5 py-2 rounded-lg bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-[11px] text-[var(--nexa-text-secondary)]">
                    Entitlement days managed in <strong className="ml-1">Entitlement Matrix</strong>
                  </div>
                )}
                <div>
                  <label className="font-semibold block mb-1">Max Consecutive Working Days</label>
                  <NexaInput
                    type="number"
                    value={p.maxConsecutiveDays}
                    onChange={(e) => {
                      const next = [...policies];
                      next[idx] = { ...p, maxConsecutiveDays: Number(e.target.value) };
                      setPolicies(next);
                    }}
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Max Concurrent Staff on Leave</label>
                  <NexaInput
                    type="number"
                    value={p.concurrentAbsenceLimit}
                    onChange={(e) => {
                      const next = [...policies];
                      next[idx] = { ...p, concurrentAbsenceLimit: Number(e.target.value) };
                      setPolicies(next);
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs pt-1">
                <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(p.exemptFromMaxDuration)}
                    onChange={(e) => {
                      const next = [...policies];
                      next[idx] = { ...p, exemptFromMaxDuration: e.target.checked };
                      setPolicies(next);
                    }}
                  />
                  Exempt from Maximum Leave Duration
                </label>
                <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(p.isPaidCategory)}
                    onChange={(e) => {
                      const next = [...policies];
                      next[idx] = { ...p, isPaidCategory: e.target.checked };
                      setPolicies(next);
                    }}
                  />
                  Paid Leave Category
                </label>
              </div>

              <NexaButton size="sm" variant="primary" onClick={() => handleSavePolicy(p)}>Save Policy</NexaButton>
            </NexaCard>
          ))}
          </div>
        </div>
      ) : (
        /* Annual Leave Entitlement Matrix */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <NexaCard className="p-5 space-y-4">
            <h3 className="text-base font-bold">Annual Leave Entitlement Groups</h3>
            <form onSubmit={handleSaveGroup} className="flex gap-2">
              <NexaInput value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="Group name (e.g. Executive)" required />
              <NexaInput type="number" value={newGroupDays} onChange={(e) => setNewGroupDays(Number(e.target.value))} className="w-24" required />
              <NexaButton type="submit" variant="primary">Add Group</NexaButton>
            </form>
            <div className="space-y-2">
              {groups.map((g) => (
                <div key={g.id} className="p-3 rounded-lg border border-[var(--nexa-border)] flex items-center justify-between text-sm">
                  <div>
                    <div className="font-bold">{g.name} {g.isDefault && <NexaBadge variant="info">Default</NexaBadge>}</div>
                    <div className="text-xs text-[var(--nexa-text-secondary)]">{g.description}</div>
                  </div>
                  <span className="font-black text-blue-600">{g.baseAnnualDays} days</span>
                </div>
              ))}
            </div>
          </NexaCard>

          <NexaCard className="p-5 space-y-4">
            <h3 className="text-base font-bold">Employee Entitlement Assignments & Adjustments</h3>
            <form onSubmit={handleAssignEmployee} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold block mb-1">Employee</label>
                  <select
                    value={assignEmpId}
                    onChange={(e) => setAssignEmpId(e.target.value)}
                    required
                    className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-2.5 py-2 text-sm"
                  >
                    <option value="">Select employee...</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{u.name} ({u.department})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Entitlement Group</label>
                  <select
                    value={assignGroupId}
                    onChange={(e) => setAssignGroupId(e.target.value)}
                    required
                    className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-2.5 py-2 text-sm"
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>{g.name} ({g.baseAnnualDays}d)</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold block mb-1">Percentage Adjustment (%)</label>
                  <NexaInput type="number" value={assignPctAdj} onChange={(e) => setAssignPctAdj(Number(e.target.value))} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Fixed-Day Override (Optional)</label>
                  <NexaInput type="number" value={assignFixedOverride} onChange={(e) => setAssignFixedOverride(e.target.value)} placeholder="Leave blank for group" />
                </div>
              </div>
              <NexaButton type="submit" variant="primary" className="w-full">Assign Entitlement</NexaButton>
            </form>

            <div className="space-y-2 max-h-64 overflow-y-auto pt-2 border-t border-[var(--nexa-border)]">
              {assignments.map((a) => (
                <div key={a.id} className="p-2.5 rounded border border-[var(--nexa-border)] text-xs flex items-center justify-between">
                  <span className="font-semibold">{a.employeeName}</span>
                  <span>
                    Adj: {a.percentageAdjustment}% · Override: {a.fixedDayOverride ?? "None"}
                  </span>
                </div>
              ))}
            </div>
          </NexaCard>
        </div>
      )}
    </BusinessShell>
  );
}
