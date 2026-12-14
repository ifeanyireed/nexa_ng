"use client";

import React, { useEffect, useState } from "react";
import { formatStrategyCurrency, strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import type { PortalScope } from "./MissionControlView";

export function ManagementIntelligenceView({ portalScope }: { portalScope: PortalScope }) {
  const [tab, setTab] = useState<"company" | "department" | "employee" | "revenue" | "bottlenecks" | "historical">("company");
  const [mc, setMc] = useState<any>(null);

  useEffect(() => {
    strategyFetch("/api/erp/strategy/intelligence")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setMc(j.missionControl);
      });
  }, []);

  const exportCsv = () => {
    if (!mc) return;
    const rows = [
      ["Department", "Deliverables", "Approved", "Overdue", "Blocked", "Execution Score %"],
      ...(mc.departmentScorecards || []).map((d: any) => [
        d.departmentName,
        d.total,
        d.approved,
        d.overdue,
        d.blocked,
        d.executionScore,
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `strategy-intelligence-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "company", label: "Company Performance" },
            { id: "department", label: "Department Performance" },
            { id: "employee", label: "Employee Execution" },
            { id: "revenue", label: "Revenue Mission Tracking" },
            { id: "bottlenecks", label: "Delays & Bottlenecks" },
            { id: "historical", label: "Historical Reports" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                tab === t.id ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <NexaButton variant="outline" onClick={exportCsv}>Export CSV</NexaButton>
      </div>

      <NexaCard className="p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900 capitalize">{tab} Intelligence ({portalScope})</h3>
        {!mc ? (
          <p className="text-xs text-slate-500">Loading analytics...</p>
        ) : tab === "company" ? (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-slate-500">Annual Target</p>
              <p className="text-lg font-black text-slate-900 mt-1">{formatStrategyCurrency(mc.annualTarget)}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-slate-500">Collected Revenue</p>
              <p className="text-lg font-black text-emerald-700 mt-1">{formatStrategyCurrency(mc.collectedRevenue)} ({mc.completionPct}%)</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-slate-500">Verified Field Activations</p>
              <p className="text-lg font-black text-indigo-600 mt-1">{mc.fieldAgentSummary?.verifiedActivations ?? 0}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-slate-500">Departments At Risk</p>
              <p className="text-lg font-black text-rose-600 mt-1">{mc.atRiskDepartments?.length ?? 0}</p>
            </div>
          </div>
        ) : tab === "department" ? (
          <div className="space-y-2.5 text-xs">
            {(mc.departmentScorecards || []).length === 0 ? (
              <p className="text-slate-500">No department data recorded yet.</p>
            ) : (
              mc.departmentScorecards.map((d: any) => (
                <div key={d.departmentCode} className="p-3 rounded-xl border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{d.departmentName}</span>
                    <span className="font-black text-indigo-600">{d.executionScore}%</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${Math.min(100, d.executionScore)}%` }} />
                  </div>
                  <p className="text-slate-500">
                    Approved: {d.approved}/{d.total} • Overdue: {d.overdue} • Blocked: {d.blocked} • Members: {d.membersCount}
                  </p>
                </div>
              ))
            )}
          </div>
        ) : tab === "employee" ? (
          <div className="overflow-x-auto text-xs">
            {(mc.employeeExecution || []).length === 0 ? (
              <p className="text-slate-500">No employee execution records yet.</p>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 pr-4">Employee</th>
                    <th className="py-2 pr-4">Dept</th>
                    <th className="py-2 pr-4">Assigned</th>
                    <th className="py-2 pr-4">Approved</th>
                    <th className="py-2 pr-4">Overdue</th>
                    <th className="py-2 pr-4">Avg Quality</th>
                    <th className="py-2">Latest Checkpoint</th>
                  </tr>
                </thead>
                <tbody>
                  {mc.employeeExecution.map((e: any) => (
                    <tr key={e.ownerId} className="border-b border-slate-100">
                      <td className="py-2 pr-4 font-bold text-slate-800">{e.ownerName}</td>
                      <td className="py-2 pr-4">{e.departmentCode}</td>
                      <td className="py-2 pr-4">{e.total}</td>
                      <td className="py-2 pr-4 text-emerald-700 font-semibold">{e.approved}</td>
                      <td className="py-2 pr-4 text-rose-600 font-semibold">{e.overdue}</td>
                      <td className="py-2 pr-4">{e.avgQuality || "—"}</td>
                      <td className="py-2 font-bold">{e.latestCheckpointScore !== null ? `${e.latestCheckpointScore}/100` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : tab === "revenue" ? (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(mc.businessLines || []).map((bl: any) => (
                <div key={bl.id} className="p-3.5 rounded-xl border border-slate-200">
                  <p className="font-bold text-slate-900">{bl.name}</p>
                  <p className="text-slate-600 mt-1">
                    Collected: <strong>{formatStrategyCurrency(bl.collectedRevenue)}</strong> / {formatStrategyCurrency(bl.annual_target)} ({bl.progressPct}%)
                  </p>
                  <p className="text-slate-500">Receivables: {formatStrategyCurrency(bl.receivablesBalance)}</p>
                </div>
              ))}
            </div>
            {(mc.monthlyTargets || []).length > 0 && (
              <div className="space-y-1.5">
                <p className="font-bold text-slate-800">Monthly Target vs Actual</p>
                {mc.monthlyTargets.map((mt: any) => (
                  <div key={mt.id} className="p-2.5 rounded-lg bg-slate-50 flex items-center justify-between">
                    <span className="font-semibold">{mt.periodKey}</span>
                    <span>{formatStrategyCurrency(mt.actualRevenue)} / {formatStrategyCurrency(mt.revenue_target)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : tab === "bottlenecks" ? (
          <div className="space-y-2 text-xs">
            {(mc.bottlenecks || []).length === 0 ? (
              <p className="text-emerald-700 font-semibold">No overdue or blocked deliverables detected.</p>
            ) : (
              mc.bottlenecks.map((b: any) => (
                <div key={b.id} className="p-3 rounded-xl border border-rose-200 bg-rose-50/40 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900">{b.title}</span>
                    <p className="text-slate-600 mt-0.5">
                      {b.ownerName} ({b.departmentCode}) • {b.daysOverdue}d overdue • {b.dependencyCount} downstream blocked
                      {b.blockerReason ? ` • Reason: ${b.blockerReason}` : ""}
                    </p>
                  </div>
                  <NexaBadge variant="danger">{b.status}</NexaBadge>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            {(mc.historicalTrends || []).length === 0 ? (
              <p className="text-slate-500">No historical periods recorded yet.</p>
            ) : (
              mc.historicalTrends.map((t: any) => (
                <div key={t.period} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{t.period}</span>
                  <span className="text-slate-600">
                    Approved Deliverables: <strong>{t.approvedDeliverables}</strong> • Avg Checkpoint: <strong>{t.avgCheckpointScore ?? "—"}</strong> • Revenue: <strong>{formatStrategyCurrency(t.collectedRevenue)}</strong>
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
