"use client";

import React, { useEffect, useState } from "react";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";

export function HrCheckpointSummaryPanel({ employeeId }: { employeeId?: string }) {
  const [checkpoints, setCheckpoints] = useState<any[]>([]);

  useEffect(() => {
    const q = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : "";
    strategyFetch(`/api/erp/strategy/checkpoints${q}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.success) {
          setCheckpoints((j.checkpoints || []).filter((c: any) => c.status === "locked"));
        }
      })
      .catch(() => {});
  }, [employeeId]);

  const avg =
    checkpoints.length > 0
      ? Math.round((checkpoints.reduce((s, c) => s + Number(c.final_execution_score || 0), 0) / checkpoints.length) * 10) / 10
      : null;

  return (
    <NexaCard className="p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Operational Execution History (Read-Only)</h3>
          <p className="text-xs text-slate-500">Locked monthly checkpoints from Strategy & Operations.</p>
        </div>
        <NexaBadge variant="neutral">
          {avg !== null ? `Quarterly Avg: ${avg}/100` : "No Locked Checkpoints"}
        </NexaBadge>
      </div>
      {checkpoints.length > 0 && (
        <div className="space-y-2">
          {checkpoints.slice(0, 3).map((c) => (
            <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                {c.period_year}-{String(c.period_month).padStart(2, "0")} • {c.approved_count}/{c.assigned_count} deliverables
              </span>
              <span className="font-bold text-emerald-700">{c.final_execution_score}/100 (Locked)</span>
            </div>
          ))}
        </div>
      )}
    </NexaCard>
  );
}
