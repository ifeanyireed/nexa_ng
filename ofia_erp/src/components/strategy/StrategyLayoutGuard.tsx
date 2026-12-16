"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { RoleGuard } from "@/components/auth/RoleGuard";
import type { RoleKey } from "@/lib/access-control";

export function StrategyLayoutGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";

  let allowedRoles: RoleKey[] = ["admin", "md", "general_manager"];
  if (pathname.startsWith("/erp/strategy/roadmap/wizard")) {
    allowedRoles = ["admin", "md", "general_manager", "manager", "marketer"];
  } else if (pathname.startsWith("/erp/strategy/campaigns")) {
    allowedRoles = ["admin", "md", "general_manager", "marketer", "accountant"];
  }

  return (
    <RoleGuard allowedRoles={allowedRoles} requiredModule="strategy">
      {children}
    </RoleGuard>
  );
}
