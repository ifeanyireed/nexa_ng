"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { DeliverablesWorkspaceView } from "@/components/strategy/DeliverablesWorkspaceView";

export default function StrategyDeliverablesPage() {
  return (
    <BusinessShell
      title="Deliverables & Assignments"
      subtitle="Execution pipeline, dependencies, and team workload distribution."
      activeModule="strategy"
    >
      <DeliverablesWorkspaceView portalScope="gm" />
    </BusinessShell>
  );
}
