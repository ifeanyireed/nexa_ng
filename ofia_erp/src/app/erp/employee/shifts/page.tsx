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
import { Sliders, Clock } from "lucide-react";

export default function EmployeeShiftsPage() {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);
  const { users } = useERPStore();
  const actor = useSignedInERPUser(users);

  const [definitions, setDefinitions] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const [requestType, setRequestType] = useState<"change" | "swap">("change");
  const [proposedDate, setProposedDate] = useState("");
  const [proposedShiftId, setProposedShiftId] = useState("");
  const [swapWithEmployeeId, setSwapWithEmployeeId] = useState("");
  const [reason, setReason] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrCalendarFetch("/api/erp/hr-calendar/shifts", {
        tenantSlug: activeTenant?.slug,
        actor,
      });
      setDefinitions(res.definitions || []);
      setAssignments(res.assignments || []);
      setRequests(res.requests || []);
      if (!proposedShiftId && res.definitions?.[0]?.id) {
        setProposedShiftId(res.definitions[0].id);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/shifts", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: {
          requestType,
          proposedDate,
          proposedShiftId,
          swapWithEmployeeId: requestType === "swap" ? swapWithEmployeeId : undefined,
          reason,
        },
      });
      setFeedback({ type: "ok", msg: "Shift request submitted for approval." });
      setProposedDate("");
      setReason("");
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleWithdraw = async (id: string) => {
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/shifts", {
        method: "PATCH",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { id, action: "withdraw" },
      });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  return (
    <BusinessShell
      title="My Shift Schedule & Requests"
      subtitle="View your assigned shift and submit shift change or swap requests."
    >
      {feedback && (
        <div className={`mb-4 p-3 rounded-lg text-sm font-medium border ${feedback.type === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"}`}>
          {feedback.msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <NexaCard className="p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2 mb-2">
              <Clock className="w-4 h-4 text-blue-600" /> Current Assigned Shift
            </h3>
            {assignments.length === 0 ? (
              <p className="text-xs text-[var(--nexa-text-secondary)]">No shift assigned yet.</p>
            ) : (
              assignments.map((a) => (
                <div key={a.id} className="p-3 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-xs">
                  <div className="font-bold">{a.shiftName}</div>
                  <div className="text-[var(--nexa-text-secondary)]">Effective: {a.effectiveDate}</div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 pt-3 border-t border-[var(--nexa-border)]">
            <h4 className="text-sm font-bold">Request Shift Change / Swap</h4>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold block mb-1">Request Type</label>
                <select
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value as any)}
                  className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-2.5 py-2 text-sm"
                >
                  <option value="change">Shift Change</option>
                  <option value="swap">Shift Swap</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Proposed Date</label>
                <NexaInput type="date" value={proposedDate} onChange={(e) => setProposedDate(e.target.value)} required />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Proposed Shift</label>
              <select
                value={proposedShiftId}
                onChange={(e) => setProposedShiftId(e.target.value)}
                required
                className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-2.5 py-2 text-sm"
              >
                {definitions.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.startTime}–{d.endTime})</option>
                ))}
              </select>
            </div>
            {requestType === "swap" && (
              <div>
                <label className="text-xs font-semibold block mb-1">Swap With Colleague</label>
                <select
                  value={swapWithEmployeeId}
                  onChange={(e) => setSwapWithEmployeeId(e.target.value)}
                  required
                  className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-2.5 py-2 text-sm"
                >
                  <option value="">Select colleague...</option>
                  {users.filter((u) => u.id !== actor?.id).map((u) => (
                    <option key={u.id} value={u.id}>{u.name} ({u.department})</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="text-xs font-semibold block mb-1">Reason</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                required
                className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-3 py-2 text-sm"
              />
            </div>
            <NexaButton type="submit" variant="primary" className="w-full">Submit Request</NexaButton>
          </form>
        </NexaCard>

        <div className="lg:col-span-2 space-y-3">
          <h3 className="text-base font-bold flex items-center gap-2">
            <Sliders className="w-4 h-4 text-blue-600" /> My Shift Requests ({requests.length})
          </h3>
          {loading ? (
            <NexaCard className="p-6 text-center text-sm">Loading...</NexaCard>
          ) : requests.length === 0 ? (
            <NexaCard className="p-6 text-center text-sm text-[var(--nexa-text-secondary)]">No shift requests yet.</NexaCard>
          ) : (
            requests.map((r) => (
              <NexaCard key={r.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{r.proposedShiftName}</span>
                    <NexaBadge variant="info">{r.requestType}</NexaBadge>
                    <NexaBadge variant={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "warning"}>{r.status}</NexaBadge>
                  </div>
                  <p className="text-xs text-[var(--nexa-text-secondary)] mt-1">
                    Date: {r.proposedDate} · {r.reason}
                  </p>
                </div>
                {r.status === "pending" && (
                  <NexaButton size="sm" variant="outline" onClick={() => handleWithdraw(r.id)}>Withdraw</NexaButton>
                )}
              </NexaCard>
            ))
          )}
        </div>
      </div>
    </BusinessShell>
  );
}
