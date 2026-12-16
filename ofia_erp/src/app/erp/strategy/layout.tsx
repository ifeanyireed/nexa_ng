import type { Metadata } from "next";
import { StrategyLayoutGuard } from "@/components/strategy/StrategyLayoutGuard";

export const metadata: Metadata = {
  title: "Strategy & Operations | Ofia ERP",
};

export default function StrategyLayout({ children }: { children: React.ReactNode }) {
  return <StrategyLayoutGuard>{children}</StrategyLayoutGuard>;
}
