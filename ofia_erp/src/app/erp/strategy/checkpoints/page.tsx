"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { MonthlyCheckpointsView } from "@/components/strategy/MonthlyCheckpointsView";

export default function StrategyCheckpointsPage() {
  return (
    <BusinessShell
      title="Monthly Checkpoints & Eligibility"
      subtitle="Operational verification, variable compensation eligibility, and HR handoff."
      activeModule="strategy"
    >
      <MonthlyCheckpointsView portalScope="gm" />
    </BusinessShell>
  );
}
