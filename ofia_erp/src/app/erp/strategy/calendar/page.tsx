"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { MissionCalendarView } from "@/components/strategy/MissionCalendarView";

export default function StrategyCalendarPage() {
  return (
    <BusinessShell
      title="Annual Mission Calendar"
      subtitle="Company-wide milestones, launches, campaigns, and monthly checkpoints."
      activeModule="strategy"
    >
      <MissionCalendarView portalScope="gm" />
    </BusinessShell>
  );
}
