"use client";

import React, { useState } from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { OperationsInboxView } from "@/components/strategy/OperationsInboxView";
import { DeliverablesWorkspaceView } from "@/components/strategy/DeliverablesWorkspaceView";
import { MissionCalendarView } from "@/components/strategy/MissionCalendarView";
import { MonthlyCheckpointsView } from "@/components/strategy/MonthlyCheckpointsView";
import { ManagementIntelligenceView } from "@/components/strategy/ManagementIntelligenceView";

export default function EmployeeStrategyExtensionPage() {
  const [tab, setTab] = useState<"inbox" | "deliverables" | "calendar" | "checkpoints" | "history">("inbox");

  return (
    <BusinessShell
      title="My Missions & Deliverables"
      subtitle="Personal execution extension: assignments, deadlines, evidence submissions, and monthly results."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "inbox", label: "My Mission Inbox" },
            { id: "deliverables", label: "My Deliverables" },
            { id: "calendar", label: "Mission Calendar" },
            { id: "checkpoints", label: "Monthly Results" },
            { id: "history", label: "My Execution History" },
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

        {tab === "inbox" && <OperationsInboxView portalScope="employee" />}
        {tab === "deliverables" && <DeliverablesWorkspaceView portalScope="employee" />}
        {tab === "calendar" && <MissionCalendarView portalScope="employee" />}
        {tab === "checkpoints" && <MonthlyCheckpointsView portalScope="employee" />}
        {tab === "history" && <ManagementIntelligenceView portalScope="employee" />}
      </div>
    </BusinessShell>
  );
}
