"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { ManagementIntelligenceView } from "@/components/strategy/ManagementIntelligenceView";

export default function StrategyIntelligencePage() {
  return (
    <BusinessShell
      title="Management Intelligence"
      subtitle="Company, department, employee, revenue tracking, bottlenecks, and historical analytics."
      activeModule="strategy"
    >
      <ManagementIntelligenceView portalScope="gm" />
    </BusinessShell>
  );
}
