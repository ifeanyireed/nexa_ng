"use client";

import React, { useEffect, useState } from "react";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import type { PortalScope } from "./MissionControlView";

export function ManagementIntelligenceView({ portalScope }: { portalScope: PortalScope }) {
  const [tab, setTab] = useState<"company" | "department" | "employee" | "revenue" | "bottlenecks" | "historical">("company");
  const [mc, setMc] = useState<any>(null);

  useEffect(() => {
    strategyFetch("/api/erp/strategy/intelligence")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setMc(j.missionControl);
      });
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "company", label: "Company Performance" },
          { id: "department", label: "Department Performance" },
          { id: "employee", label: "Employee Execution" },
          { id: "revenue", label: "Revenue Mission Tracking" },
          { id: "bottlenecks", label: "Delays & Bottlenecks" },
          { id: "historical", label: "Historical Reports" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
              tab === t.id ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <NexaCard className="p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-2 capitalize">{tab} Intelligence ({portalScope})</h3>
        {!mc ? (
          <p className="text-xs text-slate-500">Loading analytics...</p>
        ) : (
          <div className="text-xs text-slate-600 space-y-2">
            <p>Annual Mission Completion: <strong>{mc.completionPct}%</strong></p>
            <p>Collected Revenue (Accounting): <strong>₦{Number(mc.collectedRevenue || 0).toLocaleString()}</strong></p>
            <p>Outstanding Receivables: <strong>₦{Number(mc.receivablesBalance || 0).toLocaleString()}</strong></p>
            <p>Departments At Risk: <strong>{mc.atRiskDepartments?.length || 0}</strong></p>
          </div>
        )}
      </NexaCard>
    </div>
  );
}
