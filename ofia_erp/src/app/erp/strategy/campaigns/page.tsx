"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { CampaignOperationsView } from "@/components/strategy/CampaignOperationsView";

export default function StrategyCampaignsPage() {
  return (
    <BusinessShell
      title="Campaign Operations & Performance"
      subtitle="Post-activation campaign calendar, CRM funnel tracking, and Accounting budget oversight."
      activeModule="strategy"
    >
      <CampaignOperationsView />
    </BusinessShell>
  );
}
