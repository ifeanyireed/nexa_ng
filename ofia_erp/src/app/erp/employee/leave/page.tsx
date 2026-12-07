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
import { Plus, Calendar, AlertTriangle } from "lucide-react";

function previewWeekdays(start: string, end: string): number {
  if (!start || !end || end < start) return 0;
  const s = new Date(`${start}T00:00:00Z`);
  const e = new Date(`${end}T00:00:00Z`);
  let count = 0;
  for (let d = new Date(s); d <= e; d.setUTCDate(d.getUTCDate() + 1)) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

export default function EmployeeLeavePage() {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);
  const { users } = useERPStore();
  const actor = useSignedInERPUser(users);

  const [balances, setBalances] = useState<any[]>([]);
  const [entitlementSummary, setEntitlementSummary] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [showExcessPrompt, setShowExcessPrompt] = useState(false);

  const [leaveType, setLeaveType] = useState("annual");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [documentUrl, setDocumentUrl] = useState("");
  const [uploading, setUploading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrCalendarFetch("/api/erp/hr-calendar/leave", {
        tenantSlug: activeTenant?.slug,
        actor,
      });
      setBalances(res.balances || []);
      setEntitlementSummary(res.entitlementSummary || null);
      setRequests(res.requests || []);
      setPolicies(res.policies || []);
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.slug, actor?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (activeTenant?.slug) formData.append("tenant", activeTenant.slug);
      const res = await fetch(`/api/upload?tenant=${encodeURIComponent(activeTenant?.slug || "")}`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data?.url) setDocumentUrl(data.url);
    } catch {}
    setUploading(false);
  };

  const submitLeave = async (confirmExcessRequest: boolean) => {
    setFeedback(null);
    setShowExcessPrompt(false);
    try {
      const res = await hrCalendarFetch("/api/erp/hr-calendar/leave", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { leaveType, startDate, endDate, reason, documentUrl, confirmExcessRequest },
      });
      setFeedback({
        type: "ok",
        msg: res.request?.isExcessRequest
          ? "Excess leave request submitted for HR review & unpaid classification."
          : "Leave application submitted to your Line Manager.",
      });
      setStartDate("");
      setEndDate("");
      setReason("");
      setDocumentUrl("");
      await loadData();
    } catch (err: any) {
      if (err?.data?.insufficientBalance && err?.data?.canSubmitAsExcess) {
        setShowExcessPrompt(true);
      }
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitLeave(false);
  };

  const handleCancel = async (id: string) => {
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/leave", {
        method: "PATCH",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { id, action: "cancel" },
      });
      setFeedback({ type: "ok", msg: "Leave application cancelled and reserved days released." });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const selectedBalance = balances.find((b) => b.leaveType === leaveType);
  const estWorkingDays = previewWeekdays(startDate, endDate);

  return (
    <BusinessShell
      title="My Leave Applications & Balance"
      subtitle="Authoritative leave entitlements, working-day validation, and Line Manager → HR → MD tracking."
    >
      {feedback && (
        <div className={`mb-4 p-3 rounded-lg text-sm font-medium border flex flex-wrap items-center justify-between gap-2 ${feedback.type === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"}`}>
          <div className="flex items-center gap-2">
            {feedback.type === "err" && <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{feedback.msg}</span>
          </div>
          {showExcessPrompt && (
            <NexaButton size="sm" variant="primary" onClick={() => submitLeave(true)}>
              Submit Excess Leave for HR Review
            </NexaButton>
          )}
        </div>
      )}

      {/* Leave Balances */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 mb-6">
        {balances.map((b) => (
          <NexaCard key={b.leaveType} className="p-3.5">
            <div className="text-[11px] font-bold uppercase text-[var(--nexa-text-secondary)]">{b.leaveType}</div>
            <div className="text-xl font-black mt-1">{b.availableBalance}d</div>
            <div className="text-[11px] text-[var(--nexa-text-secondary)]">
              Entitled: {b.entitledDays}d · Used: {b.usedDays}d · Pend: {b.pendingDays}d
            </div>
            {b.unpaidUsedDays > 0 && (
              <div className="text-[10px] font-semibold text-amber-700 mt-0.5">Unpaid: {b.unpaidUsedDays}d</div>
            )}
          </NexaCard>
        ))}
      </div>

      {entitlementSummary && (
        <div className="mb-4 text-xs text-[var(--nexa-text-secondary)]">
          Entitlement Group: <strong>{entitlementSummary.groupName}</strong> · Final Annual Entitlement: <strong>{entitlementSummary.finalAnnualEntitlement} days</strong>
          {entitlementSummary.totalUnpaidUsedDays > 0 && (
            <> · Total Unpaid Leave Taken: <strong>{entitlementSummary.totalUnpaidUsedDays} days</strong></>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* New Leave Form */}
        <NexaCard className="p-5">
          <h3 className="text-base font-bold mb-4 flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-600" /> New Leave Application
          </h3>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-xs font-semibold block mb-1">Leave Category</label>
              <select
                value={leaveType}
                onChange={(e) => {
                  setLeaveType(e.target.value);
                  setShowExcessPrompt(false);
                }}
                className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-3 py-2 text-sm"
              >
                {policies.map((p: any) => (
                  <option key={p.leave_type} value={p.leave_type}>
                    {p.display_name} {p.requires_document ? "(Doc Required)" : ""}
                  </option>
                ))}
              </select>
              {selectedBalance && (
                <div className="mt-1.5 text-[11px] text-[var(--nexa-text-secondary)]">
                  Available: <strong>{selectedBalance.availableBalance}d</strong> · Max per request:{" "}
                  <strong>{selectedBalance.exemptFromMaxDuration ? "Exempt" : `${selectedBalance.maxConsecutiveDays} working days`}</strong>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold block mb-1">Start Date</label>
                <NexaInput type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">End Date</label>
                <NexaInput type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
              </div>
            </div>
            {startDate && endDate && (
              <div className="text-xs font-semibold text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg">
                Estimated working days (excl. weekends): {estWorkingDays} day(s)
              </div>
            )}
            <div>
              <label className="text-xs font-semibold block mb-1">Reason</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                required
                className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-3 py-2 text-sm"
                placeholder="Reason for leave request..."
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Supporting Document (Optional / Sick & Maternity)</label>
              <input type="file" onChange={handleUploadDoc} className="text-xs block w-full" />
              {uploading && <span className="text-xs text-blue-600">Uploading...</span>}
              {documentUrl && <span className="text-xs text-emerald-700 break-all">Attached: {documentUrl}</span>}
            </div>
            <NexaButton type="submit" variant="primary" className="w-full">Submit Leave Request</NexaButton>
          </form>
        </NexaCard>

        {/* Application History */}
        <div className="lg:col-span-2 space-y-3">
          <h3 className="text-base font-bold flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-600" /> My Applications ({requests.length})
          </h3>
          {loading ? (
            <NexaCard className="p-6 text-center text-sm">Loading...</NexaCard>
          ) : requests.length === 0 ? (
            <NexaCard className="p-6 text-center text-sm text-[var(--nexa-text-secondary)]">You have no leave applications yet.</NexaCard>
          ) : (
            requests.map((r) => (
              <NexaCard key={r.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm uppercase">{r.leaveType}</span>
                    <NexaBadge variant={r.status === "approved" ? "success" : r.status === "rejected" || r.status === "cancelled" ? "danger" : "warning"}>
                      {r.status.replace(/_/g, " ")}
                    </NexaBadge>
                    <NexaBadge variant={r.leaveClassification === "unpaid" ? "warning" : "default"}>
                      {r.leaveClassification.replace(/_/g, " ").toUpperCase()}
                    </NexaBadge>
                  </div>
                  <p className="text-xs text-[var(--nexa-text-secondary)]">{r.startDate} → {r.endDate} ({r.daysCount} working days) — {r.reason}</p>
                  {r.approvals?.length > 0 && (
                    <p className="text-[11px] text-[var(--nexa-text-secondary)]">
                      {r.approvals.map((a: any) => `${a.stage}: ${a.decision} (${a.approverName})`).join(" → ")}
                    </p>
                  )}
                </div>
                {["pending_line_manager", "pending_hr"].includes(r.status) && (
                  <NexaButton size="sm" variant="outline" onClick={() => handleCancel(r.id)}>Cancel</NexaButton>
                )}
              </NexaCard>
            ))
          )}
        </div>
      </div>
    </BusinessShell>
  );
}
