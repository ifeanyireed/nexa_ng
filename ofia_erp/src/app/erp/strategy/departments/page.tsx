"use client";

import React from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { DepartmentMissionsView } from "@/components/strategy/DepartmentMissionsView";

export default function StrategyDepartmentsPage() {
  return (
    <BusinessShell
      title="Department Missions & Directory"
      subtitle="Departmental objectives, proposal reviews, and execution scorecards."
      activeModule="strategy"
    >
      <DepartmentMissionsView portalScope="gm" />
    </BusinessShell>
  );
}
