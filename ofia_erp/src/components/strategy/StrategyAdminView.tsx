"use client";

import React, { useEffect, useState } from "react";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import type { PortalScope } from "./MissionControlView";

export function StrategyAdminView({ portalScope }: { portalScope: PortalScope }) {
  const [tab, setTab] = useState<"missions" | "deliverables" | "scoring" | "workflows" | "notifications" | "audit">("scoring");
  const [data, setData] = useState<any>({
    missionTemplates: [],
    deliverableTemplates: [],
    scoringPolicies: [],
    approvalWorkflows: [],
    notificationRules: [],
    auditLogs: [],
  });

  useEffect(() => {
    strategyFetch("/api/erp/strategy/admin")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setData(j);
      });
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "missions", label: "Mission Templates" },
          { id: "deliverables", label: "Deliverable Templates" },
          { id: "scoring", label: "Scoring Policies" },
          { id: "workflows", label: "Approval Workflows" },
          { id: "notifications", label: "Notification Rules" },
          { id: "audit", label: "Audit Logs" },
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
        <p className="text-xs font-bold text-slate-800 mb-3 capitalize">
          Strategy Administration — {tab} ({portalScope})
        </p>
        {tab === "audit" ? (
          <div className="space-y-2">
            {data.auditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No audit events recorded yet.</p>
            ) : (
              data.auditLogs.map((a: any) => (
                <div key={a.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    {a.entity_type} • {a.action} ({a.actor_role})
                  </span>
                  <NexaBadge variant="neutral">{String(a.created_at).slice(0, 10)}</NexaBadge>
                </div>
              ))
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Configured records: {
              tab === "missions" ? data.missionTemplates.length :
              tab === "deliverables" ? data.deliverableTemplates.length :
              tab === "scoring" ? data.scoringPolicies.length :
              tab === "workflows" ? data.approvalWorkflows.length :
              data.notificationRules.length
            }
          </p>
        )}
      </NexaCard>
    </div>
  );
}
