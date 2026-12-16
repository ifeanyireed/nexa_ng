"use client";

import React, { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BusinessShell } from "@/components/business/BusinessShell";
import { StrategicRoadmapView } from "@/components/strategy/StrategicRoadmapView";
import { AnnualMissionWizardModal } from "@/components/strategy/wizard/AnnualMissionWizardModal";

function WizardModalRouteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode") === "ongoing_management" ? "ongoing_management" : "initial_setup";

  return (
    <AnnualMissionWizardModal
      isOpen={true}
      initialMode={mode}
      onClose={() => router.push("/erp/strategy/roadmap")}
    />
  );
}

export default function AnnualMissionWizardPage() {
  return (
    <BusinessShell
      title="Annual Strategic Roadmap"
      subtitle="Annual missions, business-line financial allocations, and quarterly objectives."
      activeModule="strategy"
    >
      <StrategicRoadmapView portalScope="gm" />
      <Suspense fallback={null}>
        <WizardModalRouteContent />
      </Suspense>
    </BusinessShell>
  );
}
