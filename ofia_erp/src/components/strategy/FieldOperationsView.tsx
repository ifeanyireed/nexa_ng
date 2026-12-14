"use client";

import React, { useEffect, useState } from "react";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import type { PortalScope } from "./MissionControlView";

export function FieldOperationsView({ portalScope }: { portalScope: PortalScope }) {
  const [tab, setTab] = useState<"directory" | "school" | "storefront" | "territories" | "commissions">("directory");
  const [data, setData] = useState<any>({ agents: [], territories: [], visits: [], activations: [], claims: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    strategyFetch("/api/erp/strategy/field-ops")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setData(j);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "directory", label: "Agent Directory" },
          { id: "school", label: "School Acquisition Agents" },
          { id: "storefront", label: "Ofia Storefront Agents" },
          { id: "territories", label: "Territories & Assignments" },
          { id: "commissions", label: "Agent Commissions" },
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
        <p className="text-[11px] text-slate-500 mb-3">
          Field Operations is strictly separate from salaried employee scoring ({portalScope} view). Single-agent attribution & activation/payment verification enforced.
        </p>
        {loading ? (
          <p className="text-xs text-slate-500">Loading Field Operations...</p>
        ) : (
          <div className="space-y-2 text-xs">
            {tab === "directory" && (
              <p className="text-slate-600">Registered Field Agents: {data.agents.length}</p>
            )}
            {tab === "school" && (
              <p className="text-slate-600">
                NYSC / School Agents: {data.agents.filter((a: any) => a.agent_type === "nysc_school").length}
              </p>
            )}
            {tab === "storefront" && (
              <p className="text-slate-600">
                Ofia Storefront Agents: {data.agents.filter((a: any) => a.agent_type === "ofia_storefront").length}
              </p>
            )}
            {tab === "territories" && (
              <p className="text-slate-600">Configured Territories: {data.territories.length}</p>
            )}
            {tab === "commissions" && (
              <div className="space-y-2">
                {data.claims.length === 0 ? (
                  <p className="text-slate-500">No commission claims submitted yet.</p>
                ) : (
                  data.claims.map((c: any) => (
                    <div key={c.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                      <span className="font-bold text-slate-800">Claim {c.id} • ₦{Number(c.claim_amount || 0).toLocaleString()}</span>
                      <NexaBadge variant={c.status === "paid" ? "success" : "warning"}>{c.status}</NexaBadge>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
