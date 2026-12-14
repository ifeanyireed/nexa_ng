"use client";

import React, { useState } from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { MissionControlView } from "@/components/strategy/MissionControlView";
import { StrategicRoadmapView } from "@/components/strategy/StrategicRoadmapView";
import { ManagementIntelligenceView } from "@/components/strategy/ManagementIntelligenceView";
import { MonthlyCheckpointsView } from "@/components/strategy/MonthlyCheckpointsView";

export default function MdStrategyExtensionPage() {
  const [tab, setTab] = useState<"control" | "roadmap" | "intelligence" | "checkpoints">("control");

  return (
    <BusinessShell
      title="Executive Strategy & Approvals"
      subtitle="MD oversight: company mission progress, strategic approvals, department scorecards, and GM intelligence."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "control", label: "Mission Control" },
            { id: "roadmap", label: "Strategic Roadmap & Approvals" },
            { id: "intelligence", label: "GM Reports & Intelligence" },
            { id: "checkpoints", label: "Checkpoints Oversight" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                tab === t.id ? "bg-purple-600 text-white" : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "control" && <MissionControlView portalScope="md" />}
        {tab === "roadmap" && <StrategicRoadmapView portalScope="md" />}
        {tab === "intelligence" && <ManagementIntelligenceView portalScope="md" />}
        {tab === "checkpoints" && <MonthlyCheckpointsView portalScope="md" />}
      </div>
    </BusinessShell>
  );
}
