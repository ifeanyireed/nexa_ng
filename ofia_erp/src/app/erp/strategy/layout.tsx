import type { Metadata } from "next";
import { RoleGuard } from "@/components/auth/RoleGuard";

export const metadata: Metadata = {
  title: "Strategy & Operations | Ofia ERP",
};

export default function StrategyLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allowedRoles={["admin", "md", "general_manager"]} requiredModule="strategy">
      {children}
    </RoleGuard>
  );
}
