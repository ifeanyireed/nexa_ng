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
import { ShieldCheck, Calendar, Sliders, AlertTriangle } from "lucide-react";

export default function HrLeaveManagementPage() {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);
  const { users } = useERPStore();
  const actor = useSignedInERPUser(users);

  const [tab, setTab] = useState<"approvals" | "calendar" | "policies">("approvals");
  const [requests, setRequests] = useState<any[]>([]);
  const [leaveCalendar, setLeaveCalendar] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [commentsById, setCommentsById] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [leaveRes, polRes] = await Promise.all([
        hrCalendarFetch("/api/erp/hr-calendar/leave", { tenantSlug: activeTenant?.slug, actor }),
        hrCalendarFetch("/api/erp/hr-calendar/leave/policies", { tenantSlug: activeTenant?.slug, actor }),
      ]);
      setRequests(leaveRes.requests || []);
      setLeaveCalendar(leaveRes.leaveCalendar || []);
      setPolicies(polRes.policies || []);
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.slug, actor?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDecision = async (reqItem: any, action: "approve" | "reject") => {
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/leave", {
        method: "PATCH",
        tenantSlug: activeTenant?.slug,
        actor,
        body: {
          id: reqItem.id,
          action,
          expectedStage: reqItem.currentStage,
          comments: commentsById[reqItem.id] || "",
        },
      });
      setFeedback({ type: "ok", msg: `Leave request ${action}d at stage '${reqItem.currentStage}'.` });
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

  return (
    <BusinessShell
      title="Leave Management & Availability Intelligence"
      subtitle="Multi-stage leave approvals (Manager → HR → MD), departmental quota policies, and restricted leave calendar."
      action={
        <div className="flex gap-2">
          <NexaButton size="sm" variant={tab === "approvals" ? "primary" : "outline"} onClick={() => setTab("approvals")}>
            <ShieldCheck className="w-3.5 h-3.5 mr-1.5" /> Approval Centre ({requests.length})
          </NexaButton>
          <NexaButton size="sm" variant={tab === "calendar" ? "primary" : "outline"} onClick={() => setTab("calendar")}>
            <Calendar className="w-3.5 h-3.5 mr-1.5" /> Restricted Calendar ({leaveCalendar.length})
          </NexaButton>
          <NexaButton size="sm" variant={tab === "policies" ? "primary" : "outline"} onClick={() => setTab("policies")}>
            <Sliders className="w-3.5 h-3.5 mr-1.5" /> Leave Policies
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
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm">{r.employeeName}</span>
                      <NexaBadge variant="info">{r.department || "General"}</NexaBadge>
                      <NexaBadge variant={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "warning"}>
                        {r.status.replace(/_/g, " ")}
                      </NexaBadge>
                      {r.hasPolicyConflict && (
                        <NexaBadge variant="warning">
                          <AlertTriangle className="w-3 h-3 mr-1 inline" /> Override Applied
                        </NexaBadge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--nexa-text-secondary)]">
                      <strong>{r.leaveType}</strong> · {r.startDate} to {r.endDate} ({r.daysCount} days) — {r.reason}
                    </p>
                    {r.approvals?.length > 0 && (
                      <div className="text-[11px] text-[var(--nexa-text-secondary)] pt-1">
                        History: {r.approvals.map((a: any) => `${a.stage}: ${a.decision} by ${a.approverName}`).join(" → ")}
                      </div>
                    )}
                  </div>
                  {["pending_line_manager", "pending_hr", "pending_md"].includes(r.status) && (
                    <div className="flex items-center gap-2 shrink-0">
                      <NexaInput
                        placeholder="Approval/rejection comment..."
                        value={commentsById[r.id] || ""}
                        onChange={(e) => setCommentsById({ ...commentsById, [r.id]: e.target.value })}
                        className="w-48"
                      />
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
                  <div className="font-bold text-sm">{item.employeeName}</div>
                  <div className="text-xs text-[var(--nexa-text-secondary)]">{item.department} · {item.leaveType}</div>
                  <div className="text-xs font-semibold mt-1">{item.startDate} → {item.endDate} ({item.daysCount}d)</div>
                </div>
              ))}
            </div>
          )}
        </NexaCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {policies.map((p, idx) => (
            <NexaCard key={p.id} className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm">{p.displayName}</span>
                <NexaBadge variant="info">{p.leaveType}</NexaBadge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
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
                <div>
                  <label className="font-semibold block mb-1">Monthly Dept Quota</label>
                  <NexaInput
                    type="number"
                    value={p.monthlyDeptQuota}
                    onChange={(e) => {
                      const next = [...policies];
                      next[idx] = { ...p, monthlyDeptQuota: Number(e.target.value) };
                      setPolicies(next);
                    }}
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Concurrent Absence Limit</label>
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
                <div>
                  <label className="font-semibold block mb-1">Min Staffing %</label>
                  <NexaInput
                    type="number"
                    value={p.minStaffingPercent}
                    onChange={(e) => {
                      const next = [...policies];
                      next[idx] = { ...p, minStaffingPercent: Number(e.target.value) };
                      setPolicies(next);
                    }}
                  />
                </div>
              </div>
              <NexaButton size="sm" variant="primary" onClick={() => handleSavePolicy(p)}>Save Policy</NexaButton>
            </NexaCard>
          ))}
        </div>
      )}
    </BusinessShell>
  );
}
