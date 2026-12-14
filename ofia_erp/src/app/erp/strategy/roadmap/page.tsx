"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { StrategicRoadmapView } from "@/components/strategy/StrategicRoadmapView";

export default function StrategyRoadmapPage() {
  return (
    <BusinessShell
      title="Annual Strategic Roadmap"
      subtitle="Annual missions, business-line financial allocations, and quarterly objectives."
      activeModule="strategy"
    >
      <StrategicRoadmapView portalScope="gm" />
    </BusinessShell>
  );
}
