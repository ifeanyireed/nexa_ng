"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { StrategyAdminView } from "@/components/strategy/StrategyAdminView";

export default function StrategyAdminPage() {
  return (
    <BusinessShell
      title="Strategy Administration & Governance"
      subtitle="Mission templates, deliverable templates, scoring policies, workflows, notification rules, and audit logs."
      activeModule="strategy"
    >
      <StrategyAdminView portalScope="gm" />
    </BusinessShell>
  );
}
