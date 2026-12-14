"use client";

import React, { useEffect, useState } from "react";
import { strategyFetch } from "@/lib/strategy-client";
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

export function DeliverablesWorkspaceView({ portalScope }: { portalScope: PortalScope }) {
  const [viewMode, setViewMode] = useState<"list" | "kanban" | "dependencies" | "workload">("list");
  const [data, setData] = useState<any>({ deliverables: [], dependencies: [], workload: [] });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await strategyFetch("/api/erp/strategy/deliverables");
      const j = await res.json();
      if (j.success) setData(j);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id: string, status: string) => {
    await strategyFetch("/api/erp/strategy/deliverables", {
      method: "PATCH",
      body: JSON.stringify({ id, status }),
    });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Deliverables & Assignments</h3>
          <p className="text-xs text-slate-500">
            Single accountable owner per assignment • 10-status lifecycle • One shared record across portals.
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

      <NexaCard className="p-5">
        {loading ? (
          <p className="text-xs text-slate-500">Loading deliverables...</p>
        ) : viewMode === "workload" ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.workload.map((w: any) => (
              <div key={w.ownerId} className="p-4 rounded-xl border border-slate-200">
                <p className="text-sm font-bold text-slate-900">{w.ownerName}</p>
                <p className="text-xs text-slate-500">{w.departmentCode}</p>
                <p className="text-xs text-slate-700 mt-2">
                  Active: {w.activeCount} • High/Crit: {w.highPriorityCount} • Overdue: {w.overdueCount}
                </p>
              </div>
            ))}
          </div>
        ) : data.deliverables.length === 0 ? (
          <p className="text-xs text-slate-500">No deliverables assigned yet.</p>
        ) : (
          <div className="space-y-3">
            {data.deliverables.map((d: any) => (
              <div key={d.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{d.title}</span>
                    <NexaBadge variant={STATUS_BADGE[d.status] || "neutral"}>{d.status}</NexaBadge>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Owner: {d.accountable_owner_name || d.accountable_owner_id} • Dept: {d.department_code} • Due: {String(d.due_date).slice(0, 10)} • Weight: {d.weight} pts
                  </p>
                </div>
                <div className="flex gap-2">
                  {portalScope === "employee" && ["not_started", "in_progress", "changes_requested"].includes(d.status) && (
                    <NexaButton onClick={() => updateStatus(d.id, "submitted_for_review")}>Submit for Review</NexaButton>
                  )}
                  {(portalScope === "manager" || portalScope === "gm") && d.status === "submitted_for_review" && (
                    <>
                      <NexaButton onClick={() => updateStatus(d.id, "approved")}>Approve</NexaButton>
                      <NexaButton variant="outline" onClick={() => updateStatus(d.id, "changes_requested")}>Request Changes</NexaButton>
                    </>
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
