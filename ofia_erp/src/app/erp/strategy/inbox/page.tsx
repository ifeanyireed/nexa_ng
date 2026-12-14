"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { OperationsInboxView } from "@/components/strategy/OperationsInboxView";

export default function StrategyInboxPage() {
  return (
    <BusinessShell
      title="My Operations Inbox"
      subtitle="Consolidated GM decision queue: proposals, escalated blockers, checkpoint anomalies, and agent claims."
      activeModule="strategy"
    >
      <OperationsInboxView portalScope="gm" />
    </BusinessShell>
  );
}
