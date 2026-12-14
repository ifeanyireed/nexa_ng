"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { MissionControlView } from "@/components/strategy/MissionControlView";

export default function StrategyMissionControlPage() {
  return (
    <BusinessShell
      title="Strategy & Operations — Mission Control"
      subtitle="General Manager operational command center: annual mission pacing, department execution, and bottlenecks."
      activeModule="strategy"
    >
      <MissionControlView portalScope="gm" />
    </BusinessShell>
  );
}
