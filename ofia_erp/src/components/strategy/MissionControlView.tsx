"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { ErpStatGrid } from "@/components/erp/ErpStatCard";
import { Target, TrendingUp, AlertTriangle, CheckCircle2, Clock, ArrowRight } from "lucide-react";

export type PortalScope = "gm" | "md" | "manager" | "employee" | "hr";

const formatCurrency = (amt: number, currency = "NGN") =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency, maximumFractionDigits: 0 }).format(amt || 0);

export function MissionControlView({ portalScope }: { portalScope: PortalScope }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [drillLevel, setDrillLevel] = useState<"company" | "business_line" | "department">("company");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const res = await strategyFetch("/api/erp/strategy/intelligence");
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || "Failed to load Mission Control");
        }
        if (active) setData(json.missionControl);
      } catch (e: any) {
        if (active) setError(e?.message || "Unable to load Mission Control");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="p-6 text-sm text-slate-500 animate-pulse">Loading Mission Control...</div>;
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-2xl text-sm text-red-700">
        {error}
      </div>
    );
  }

  const mc = data || {};
  const currency = mc.activeMission?.currency || "NGN";

  return (
    <div className="space-y-6">
      {/* Drill-down Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
          <button
            onClick={() => setDrillLevel("company")}
            className={`px-2.5 py-1 rounded-lg ${drillLevel === "company" ? "bg-indigo-600 text-white" : "hover:bg-slate-100"}`}
          >
            Company
          </button>
          <span>→</span>
          <button
            onClick={() => setDrillLevel("business_line")}
            className={`px-2.5 py-1 rounded-lg ${drillLevel === "business_line" ? "bg-indigo-600 text-white" : "hover:bg-slate-100"}`}
          >
            Business Lines
          </button>
          <span>→</span>
          <button
            onClick={() => setDrillLevel("department")}
            className={`px-2.5 py-1 rounded-lg ${drillLevel === "department" ? "bg-indigo-600 text-white" : "hover:bg-slate-100"}`}
          >
            Departments
          </button>
        </div>
        <div className="flex items-center gap-2">
          <NexaBadge variant={mc.atRiskDepartments?.length > 0 ? "warning" : "success"}>
            {mc.atRiskDepartments?.length > 0 ? `${mc.atRiskDepartments.length} Depts At Risk` : "On Track"}
          </NexaBadge>
          {portalScope === "gm" && (
            <Link
              href="/erp/strategy/inbox"
              className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
            >
              My Operations Inbox <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Top KPI Strip */}
      <ErpStatGrid
        stats={[
          {
            label: "Annual Financial Mission",
            value: formatCurrency(mc.annualTarget || 0, currency),
            change: mc.activeMission?.title || "Configure in Strategic Roadmap",
            icon: <Target className="w-5 h-5 text-indigo-600" />,
          },
          {
            label: "Collected Revenue (Accounting)",
            value: formatCurrency(mc.collectedRevenue || 0, currency),
            change: `${mc.completionPct ?? 0}% achieved`,
            icon: <TrendingUp className="w-5 h-5 text-emerald-600" />,
          },
          {
            label: "Awaiting Verification",
            value: String(mc.awaitingApprovalCount || 0),
            change: `${mc.activeDeliverablesCount || 0} active deliverables`,
            icon: <Clock className="w-5 h-5 text-amber-600" />,
          },
          {
            label: "Overdue & Blocked",
            value: String((mc.overdueCount || 0) + (mc.blockedCount || 0)),
            change: `${mc.overdueCount || 0} overdue • ${mc.blockedCount || 0} blocked`,
            icon: <AlertTriangle className="w-5 h-5 text-rose-600" />,
          },
        ]}
      />

      {/* Business-Line Targets */}
      {(drillLevel === "company" || drillLevel === "business_line") && (
        <NexaCard className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Business-Line Targets</h3>
              <p className="text-xs text-slate-500">Configurable annual allocations reconciled against Accounting collections.</p>
            </div>
            <Link href="/erp/strategy/roadmap" className="text-xs font-bold text-indigo-600 hover:underline">
              Manage Roadmap →
            </Link>
          </div>
          {(!mc.businessLines || mc.businessLines.length === 0) ? (
            <p className="text-xs text-slate-500 py-4">No business-line targets configured yet. Create an annual mission in Strategic Roadmap.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {mc.businessLines.map((bl: any) => (
                <div key={bl.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-800">{bl.name}</span>
                    <NexaBadge variant="neutral">{bl.code}</NexaBadge>
                  </div>
                  <p className="text-xl font-black text-indigo-600 mt-2">
                    {formatCurrency(Number(bl.annual_target || 0), currency)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">Owner: {bl.owner_name || "Unassigned"}</p>
                </div>
              ))}
            </div>
          )}
        </NexaCard>
      )}

      {/* Department Scorecards */}
      <NexaCard className="p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Department Execution Scorecards</h3>
            <p className="text-xs text-slate-500">Live deliverable completion, blockers, and monthly checkpoint averages.</p>
          </div>
          <Link href="/erp/strategy/departments" className="text-xs font-bold text-indigo-600 hover:underline">
            View Departments →
          </Link>
        </div>
        {(!mc.departmentScorecards || mc.departmentScorecards.length === 0) ? (
          <p className="text-xs text-slate-500 py-4">No department missions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2.5 pr-4">Department</th>
                  <th className="py-2.5 pr-4">Deliverables</th>
                  <th className="py-2.5 pr-4">Approved</th>
                  <th className="py-2.5 pr-4">Overdue / Blocked</th>
                  <th className="py-2.5">Execution Score</th>
                </tr>
              </thead>
              <tbody>
                {mc.departmentScorecards.map((d: any) => (
                  <tr key={d.departmentCode} className="border-b border-slate-100">
                    <td className="py-3 pr-4 font-bold text-slate-800">{d.departmentName}</td>
                    <td className="py-3 pr-4">{d.total}</td>
                    <td className="py-3 pr-4 text-emerald-700 font-semibold">{d.approved}</td>
                    <td className="py-3 pr-4 text-rose-600 font-semibold">{d.overdue + d.blocked}</td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {d.executionScore}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </NexaCard>
    </div>
  );
}
