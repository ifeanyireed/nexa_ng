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
import { Sliders, UserCheck, AlertCircle } from "lucide-react";

export default function HrShiftsManagementPage() {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);
  const { users } = useERPStore();
  const actor = useSignedInERPUser(users);

  const [definitions, setDefinitions] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const [assignEmpId, setAssignEmpId] = useState("");
  const [assignShiftId, setAssignShiftId] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));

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
      if (!assignShiftId && res.definitions?.[0]?.id) {
        setAssignShiftId(res.definitions[0].id);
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

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/shifts", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { action: "assign", employeeId: assignEmpId, shiftId: assignShiftId, effectiveDate },
      });
      setFeedback({ type: "ok", msg: "Shift assigned successfully." });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleReview = async (id: string, action: "approve" | "reject") => {
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/shifts", {
        method: "PATCH",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { id, action },
      });
      setFeedback({ type: "ok", msg: `Shift request ${action}d.` });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  return (
    <BusinessShell
      title="Shift Request Management & Rosters"
      subtitle="Review employee shift change and swap requests. Schedules update only after manager or HR approval."
    >
      {feedback && (
        <div className={`mb-4 p-3 rounded-lg text-sm font-medium border ${feedback.type === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"}`}>
          {feedback.msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <NexaCard className="p-5">
          <h3 className="text-base font-bold mb-4 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-blue-600" /> Assign Employee Shift
          </h3>
          <form onSubmit={handleAssign} className="space-y-3">
            <div>
              <label className="text-xs font-semibold block mb-1">Employee</label>
              <select
                value={assignEmpId}
                onChange={(e) => setAssignEmpId(e.target.value)}
                required
                className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-3 py-2 text-sm"
              >
                <option value="">Select employee...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.department})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Shift</label>
              <select
                value={assignShiftId}
                onChange={(e) => setAssignShiftId(e.target.value)}
                required
                className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-3 py-2 text-sm"
              >
                {definitions.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.startTime}–{d.endTime})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Effective Date</label>
              <NexaInput type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} required />
            </div>
            <NexaButton type="submit" variant="primary" className="w-full">Save Shift Assignment</NexaButton>
          </form>

          <div className="mt-6 pt-4 border-t border-[var(--nexa-border)]">
            <h4 className="text-xs font-bold uppercase text-[var(--nexa-text-secondary)] mb-2">Active Assignments ({assignments.length})</h4>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {assignments.map((a) => (
                <div key={a.id} className="p-2 rounded border border-[var(--nexa-border)] text-xs">
                  <div className="font-semibold">{a.employeeName}</div>
                  <div className="text-[var(--nexa-text-secondary)]">{a.shiftName} · From {a.effectiveDate}</div>
                </div>
              ))}
            </div>
          </div>
        </NexaCard>

        <div className="lg:col-span-2 space-y-3">
          <h3 className="text-base font-bold flex items-center gap-2">
            <Sliders className="w-4 h-4 text-blue-600" /> Shift Change & Swap Requests ({requests.length})
          </h3>
          {loading ? (
            <NexaCard className="p-6 text-center text-sm">Loading shift requests...</NexaCard>
          ) : requests.length === 0 ? (
            <NexaCard className="p-6 text-center text-sm text-[var(--nexa-text-secondary)]">No shift requests submitted yet.</NexaCard>
          ) : (
            requests.map((r) => (
              <NexaCard key={r.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{r.employeeName}</span>
                    <NexaBadge variant="info">{r.requestType.toUpperCase()}</NexaBadge>
                    <NexaBadge variant={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "warning"}>
                      {r.status}
                    </NexaBadge>
                  </div>
                  <p className="text-xs text-[var(--nexa-text-secondary)]">
                    Date: <strong>{r.proposedDate}</strong> · {r.currentShiftName} → <strong>{r.proposedShiftName}</strong>
                    {r.swapWithEmployeeName ? ` (Swap with ${r.swapWithEmployeeName})` : ""}
                  </p>
                  <p className="text-xs">{r.reason}</p>
                  {r.conflictNotes && (
                    <p className="text-xs text-amber-700 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" /> {r.conflictNotes}
                    </p>
                  )}
                </div>
                {r.status === "pending" && (
                  <div className="flex gap-2 shrink-0">
                    <NexaButton size="sm" variant="primary" onClick={() => handleReview(r.id, "approve")}>Approve</NexaButton>
                    <NexaButton size="sm" variant="outline" onClick={() => handleReview(r.id, "reject")}>Reject</NexaButton>
                  </div>
                )}
              </NexaCard>
            ))
          )}
        </div>
      </div>
    </BusinessShell>
  );
}
