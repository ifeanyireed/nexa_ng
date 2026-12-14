"use client";

import React, { useState } from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { OperationsInboxView } from "@/components/strategy/OperationsInboxView";
import { DepartmentMissionsView } from "@/components/strategy/DepartmentMissionsView";
import { DeliverablesWorkspaceView } from "@/components/strategy/DeliverablesWorkspaceView";
import { MissionCalendarView } from "@/components/strategy/MissionCalendarView";
import { ManagementIntelligenceView } from "@/components/strategy/ManagementIntelligenceView";

export default function ManagerStrategyExtensionPage() {
  const [tab, setTab] = useState<"inbox" | "department" | "deliverables" | "calendar" | "reports">("inbox");

  return (
    <BusinessShell
      title="Department Strategy & Execution"
      subtitle="Manager extension: department mission board, team deliverables, workload, and performance reports."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "inbox", label: "Operations Inbox" },
            { id: "department", label: "Department Mission" },
            { id: "deliverables", label: "Deliverables & Workload" },
            { id: "calendar", label: "Mission Calendar" },
            { id: "reports", label: "Department Reports" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                tab === t.id ? "bg-amber-600 text-white" : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "inbox" && <OperationsInboxView portalScope="manager" />}
        {tab === "department" && <DepartmentMissionsView portalScope="manager" />}
        {tab === "deliverables" && <DeliverablesWorkspaceView portalScope="manager" />}
        {tab === "calendar" && <MissionCalendarView portalScope="manager" />}
        {tab === "reports" && <ManagementIntelligenceView portalScope="manager" />}
      </div>
    </BusinessShell>
  );
}
