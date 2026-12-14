"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { FieldOperationsView } from "@/components/strategy/FieldOperationsView";

export default function StrategyFieldOpsPage() {
  return (
    <BusinessShell
      title="Field Operations & Commissions"
      subtitle="School acquisition agents, Ofia storefront agents, territories, and commission claims."
      activeModule="strategy"
    >
      <FieldOperationsView portalScope="gm" />
    </BusinessShell>
  );
}
