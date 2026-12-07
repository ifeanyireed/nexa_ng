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
import { Calendar } from "lucide-react";

export default function MdLeaveApprovalsPage() {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);
  const { users } = useERPStore();
  const actor = useSignedInERPUser(users);

  const [leaveRequests, setLeaveRequests] = useState<any[]>([]);
  const [leaveCalendar, setLeaveCalendar] = useState<any[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await hrCalendarFetch("/api/erp/hr-calendar/leave", {
        tenantSlug: activeTenant?.slug,
        actor,
      });
      setLeaveRequests(res.requests || []);
      setLeaveCalendar(res.leaveCalendar || []);
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  }, [activeTenant?.slug, actor?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleMdDecision = async (reqItem: any, action: "approve" | "reject") => {
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/leave", {
        method: "PATCH",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { id: reqItem.id, action, expectedStage: "md", comments: comments[reqItem.id] || "" },
      });
      setFeedback({ type: "ok", msg: `Final MD decision (${action}) recorded.` });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  return (
    <BusinessShell
      title="Executive Leave Approvals & Restricted Calendar"
      subtitle="Managing Director final approval queue and company-wide approved leave visibility."
    >
      {feedback && (
        <div className={`mb-4 p-3 rounded-lg text-sm font-medium border ${feedback.type === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"}`}>
          {feedback.msg}
        </div>
      )}

      <div className="space-y-6">
        <NexaCard className="p-5">
          <h3 className="text-base font-bold mb-3 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-600" /> Leave Applications ({leaveRequests.length})
          </h3>
          <div className="space-y-3">
            {leaveRequests.map((r) => (
              <div key={r.id} className="p-3 rounded-lg border border-[var(--nexa-border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{r.employeeName}</span>
                    <NexaBadge variant="info">{r.department}</NexaBadge>
                    <NexaBadge variant={r.status === "approved" ? "success" : "warning"}>{r.status.replace(/_/g, " ")}</NexaBadge>
                  </div>
                  <p className="text-xs text-[var(--nexa-text-secondary)] mt-1">{r.leaveType} · {r.startDate} → {r.endDate} ({r.daysCount}d) — {r.reason}</p>
                </div>
                {r.status === "pending_md" && (
                  <div className="flex items-center gap-2">
                    <NexaInput placeholder="Executive comment..." value={comments[r.id] || ""} onChange={(e) => setComments({ ...comments, [r.id]: e.target.value })} className="w-48" />
                    <NexaButton size="sm" variant="primary" onClick={() => handleMdDecision(r, "approve")}>Final Approve</NexaButton>
                    <NexaButton size="sm" variant="outline" onClick={() => handleMdDecision(r, "reject")}>Reject</NexaButton>
                  </div>
                )}
              </div>
            ))}
          </div>
        </NexaCard>

        <NexaCard className="p-5">
          <h3 className="text-base font-bold mb-2">Full Restricted Approved Leave Calendar ({leaveCalendar.length})</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {leaveCalendar.map((c) => (
              <div key={c.id} className="p-2.5 rounded border border-[var(--nexa-border)] text-xs">
                <div className="font-bold">{c.employeeName} ({c.department})</div>
                <div className="text-[var(--nexa-text-secondary)]">{c.startDate} → {c.endDate} · {c.leaveType}</div>
              </div>
            ))}
          </div>
        </NexaCard>
      </div>
    </BusinessShell>
  );
}
