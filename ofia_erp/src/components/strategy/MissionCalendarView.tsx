"use client";

import React, { useEffect, useState } from "react";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import type { PortalScope } from "./MissionControlView";

export function MissionCalendarView({ portalScope }: { portalScope: PortalScope }) {
  const [viewMode, setViewMode] = useState<"calendar" | "timeline" | "list">("list");
  const [data, setData] = useState<any>({ milestones: [], dependencyWarnings: [], conflictAlerts: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    strategyFetch("/api/erp/strategy/calendar")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setData(j);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Annual Mission Calendar</h3>
          <p className="text-xs text-slate-500">
            Parent scheduling layer for milestones, launches, campaigns, and checkpoints (separate from HR Corporate Calendar).
          </p>
        </div>
        <div className="flex gap-1.5 bg-white border border-slate-200 rounded-xl p-1">
          {(["calendar", "timeline", "list"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setViewMode(m)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize ${
                viewMode === m ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {m === "timeline" ? "Timeline / Gantt" : m}
            </button>
          ))}
        </div>
      </div>

      {(data.dependencyWarnings.length > 0 || data.conflictAlerts.length > 0) && (
        <NexaCard className="p-4 border-amber-200 bg-amber-50/60">
          <p className="text-xs font-bold text-amber-800">
            {data.dependencyWarnings.length} dependency warning(s) • {data.conflictAlerts.length} deadline conflict alert(s)
          </p>
        </NexaCard>
      )}

      <NexaCard className="p-5">
        {loading ? (
          <p className="text-xs text-slate-500">Loading Mission Calendar...</p>
        ) : data.milestones.length === 0 ? (
          <p className="text-xs text-slate-500">No milestones scheduled yet. ({portalScope} view)</p>
        ) : (
          <div className="space-y-2.5">
            {data.milestones.map((m: any) => (
              <div key={m.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-bold text-slate-900">{m.title}</span>
                  <p className="text-slate-500 mt-0.5">
                    {m.department_code || "Company-wide"} • {String(m.start_date).slice(0, 10)} → {String(m.due_date).slice(0, 10)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <NexaBadge variant="neutral">{m.category}</NexaBadge>
                  <NexaBadge variant={m.status === "completed" ? "success" : "warning"}>{m.status}</NexaBadge>
                </div>
              </div>
            ))}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
