"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { MonthlyCheckpointsView } from "@/components/strategy/MonthlyCheckpointsView";

export default function ManagerStrategyCheckpointsPage() {
  return (
    <BusinessShell
      title="Department Monthly Checkpoints"
      subtitle="Verify deliverables, review approved leave/exceptions, and lock monthly execution scores."
    >
      <MonthlyCheckpointsView portalScope="manager" />
    </BusinessShell>
  );
}
