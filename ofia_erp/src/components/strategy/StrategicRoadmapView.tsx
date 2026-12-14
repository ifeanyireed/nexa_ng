"use client";

import React, { useEffect, useState } from "react";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import type { PortalScope } from "./MissionControlView";

export function StrategicRoadmapView({ portalScope }: { portalScope: PortalScope }) {
  const [tab, setTab] = useState<"roadmap" | "financial" | "objectives">("roadmap");
  const [data, setData] = useState<any>({ missions: [], businessLines: [], objectives: [], monthlyTargets: [] });
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [fiscalYear, setFiscalYear] = useState(String(new Date().getFullYear()));
  const [financialTarget, setFinancialTarget] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await strategyFetch("/api/erp/strategy/missions");
      const j = await res.json();
      if (j.success) setData(j);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await strategyFetch("/api/erp/strategy/missions", {
        method: "POST",
        body: JSON.stringify({
          kind: "mission",
          title: title.trim(),
          fiscalYear: Number(fiscalYear),
          financialTarget: Number(financialTarget || 0),
        }),
      });
      setTitle("");
      setFinancialTarget("");
      await load();
    } finally {
      setSaving(false);
    }
  };

  const mdApprove = async (missionId: string) => {
    await strategyFetch("/api/erp/strategy/missions", {
      method: "PATCH",
      body: JSON.stringify({ action: "md_approve", missionId }),
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "roadmap", label: "Annual Strategic Roadmap" },
          { id: "financial", label: "Financial Missions" },
          { id: "objectives", label: "Quarterly Objectives" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              tab === t.id ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {(portalScope === "gm" || portalScope === "md") && (
        <NexaCard className="p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Create Annual Mission</h3>
          <form onSubmit={createMission} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mission title (e.g., FY 2027 Revenue Mission)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              type="number"
              value={fiscalYear}
              onChange={(e) => setFiscalYear(e.target.value)}
              placeholder="Fiscal Year"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              type="number"
              value={financialTarget}
              onChange={(e) => setFinancialTarget(e.target.value)}
              placeholder="Financial Target"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <NexaButton type="submit" disabled={saving}>
              {saving ? "Saving..." : "Create Mission"}
            </NexaButton>
          </form>
        </NexaCard>
      )}

      <NexaCard className="p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          {tab === "roadmap" ? "Annual Missions" : tab === "financial" ? "Business-Line Financial Allocations" : "Quarterly Objectives"}
        </h3>
        {loading ? (
          <p className="text-xs text-slate-500">Loading...</p>
        ) : (
          <div className="space-y-3">
            {tab === "roadmap" &&
              data.missions.map((m: any) => (
                <div key={m.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{m.title}</span>
                      <NexaBadge variant={m.status === "active" ? "success" : "warning"}>{m.status}</NexaBadge>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      FY {m.fiscal_year} • Target: {m.currency} {Number(m.financial_target || 0).toLocaleString()} • Progress: {m.computed_progress_pct}%
                    </p>
                  </div>
                  {portalScope === "md" && m.status !== "active" && (
                    <NexaButton onClick={() => mdApprove(m.id)}>Approve Mission</NexaButton>
                  )}
                </div>
              ))}
            {tab === "financial" &&
              data.businessLines.map((bl: any) => (
                <div key={bl.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">{bl.name} ({bl.code})</span>
                  <span className="font-black text-indigo-600">{Number(bl.annual_target || 0).toLocaleString()}</span>
                </div>
              ))}
            {tab === "objectives" &&
              data.objectives.map((o: any) => (
                <div key={o.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">{o.title}</span>
                  <NexaBadge variant="neutral">{o.quarter ? `Q${o.quarter}` : "Annual"}</NexaBadge>
                </div>
              ))}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
