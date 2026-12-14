"use client";

import React, { useEffect, useState } from "react";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import type { PortalScope } from "./MissionControlView";

export function MonthlyCheckpointsView({ portalScope }: { portalScope: PortalScope }) {
  const [data, setData] = useState<any>({ checkpoints: [], eligibility: [] });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await strategyFetch("/api/erp/strategy/checkpoints");
      const j = await res.json();
      if (j.success) setData(j);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (id: string, action: string, reason = "") => {
    await strategyFetch("/api/erp/strategy/checkpoints", {
      method: "PATCH",
      body: JSON.stringify({ id, action, reason }),
    });
    await load();
  };

  return (
    <div className="space-y-5">
      <NexaCard className="p-4 bg-indigo-50/50 border-indigo-200">
        <p className="text-xs font-semibold text-indigo-900">
          Variable Compensation Safeguard: Monthly checkpoints determine variable performance bonus/commission eligibility only. Ordinary earned base salary is never withheld for missed targets, and approved HR leave is excluded from penalties.
        </p>
      </NexaCard>

      <NexaCard className="p-5">
        <h3 className="text-base font-bold text-slate-900 mb-4">Monthly Checkpoints & Eligibility</h3>
        {loading ? (
          <p className="text-xs text-slate-500">Loading checkpoints...</p>
        ) : data.checkpoints.length === 0 ? (
          <p className="text-xs text-slate-500">No monthly checkpoints generated yet.</p>
        ) : (
          <div className="space-y-3">
            {data.checkpoints.map((c: any) => (
              <div key={c.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{c.employee_name || c.employee_id}</span>
                    <NexaBadge variant={c.status === "locked" ? "success" : "warning"}>{c.status}</NexaBadge>
                    {c.dispute_status !== "none" && <NexaBadge variant="danger">Dispute: {c.dispute_status}</NexaBadge>}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Period: {c.period_year}-{String(c.period_month).padStart(2, "0")} • Approved: {c.approved_count}/{c.assigned_count} • Leave Days Excluded: {c.approved_leave_days} • Score: {c.final_execution_score}/100
                  </p>
                </div>
                <div className="flex gap-2">
                  {portalScope === "manager" && c.status !== "locked" && (
                    <NexaButton onClick={() => act(c.id, "approve_and_lock")}>Approve & Lock</NexaButton>
                  )}
                  {portalScope === "gm" && c.status !== "locked" && (
                    <NexaButton variant="outline" onClick={() => act(c.id, "gm_escalate")}>Escalate</NexaButton>
                  )}
                  {portalScope === "employee" && c.dispute_status === "none" && (
                    <NexaButton variant="outline" onClick={() => act(c.id, "dispute", "Requesting review of deliverables")}>Dispute</NexaButton>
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
