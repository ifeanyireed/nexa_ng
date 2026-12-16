"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { formatStrategyCurrency, strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { ErpStatGrid } from "@/components/erp/ErpStatCard";
import { Target, TrendingUp, AlertTriangle, CheckCircle2, Clock, ArrowUpRight, Calendar } from "lucide-react";

export type PortalScope = "gm" | "md" | "manager" | "employee" | "hr";

export function MissionControlView({ portalScope }: { portalScope: PortalScope }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [drillLevel, setDrillLevel] = useState<"company" | "business_line" | "department" | "employee" | "assignment">("company");
  const [selectedBlId, setSelectedBlId] = useState<string>("");
  const [selectedDeptCode, setSelectedDeptCode] = useState<string>("");
  const [selectedOwnerId, setSelectedOwnerId] = useState<string>("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const res = await strategyFetch("/api/erp/strategy/intelligence");
        const text = await res.text();
        let json: any = null;
        try {
          json = JSON.parse(text);
        } catch {}
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || `Failed to load Mission Control (HTTP ${res.status})`);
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
  const businessLines: any[] = mc.businessLines || [];
  const allDepartments: any[] = mc.departmentScorecards || [];
  const allEmployees: any[] = mc.employeeExecution || [];

  const filteredDepartments = selectedBlId
    ? allDepartments.filter((d) => !d.businessLineId || d.businessLineId === selectedBlId)
    : allDepartments;

  const filteredEmployees = selectedDeptCode
    ? allEmployees.filter((e) => e.departmentCode === selectedDeptCode)
    : allEmployees;

  const selectedEmployee = allEmployees.find((e) => e.ownerId === selectedOwnerId);
  const assignments = selectedEmployee
    ? selectedEmployee.deliverables || []
    : filteredEmployees.flatMap((e) =>
        (e.deliverables || []).map((d: any) => ({ ...d, ownerName: e.ownerName }))
      );

  const pendingTotal =
    (mc.pendingApprovals?.missionsPendingMd || 0) +
    (mc.pendingApprovals?.deptMissionsSubmitted || 0) +
    (mc.pendingApprovals?.deliverablesAwaitingReview || 0) +
    (mc.pendingApprovals?.claimsPendingGm || 0);

  return (
    <div className="space-y-6">
      {/* 5-Level Drill-Down Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-600">
          {[
            { id: "company", label: "Company" },
            { id: "business_line", label: "Business Lines" },
            { id: "department", label: selectedDeptCode ? `Dept: ${selectedDeptCode}` : "Departments" },
            { id: "employee", label: selectedEmployee ? `Staff: ${selectedEmployee.ownerName}` : "Employees" },
            { id: "assignment", label: "Assignments" },
          ].map((step, idx) => (
            <React.Fragment key={step.id}>
              {idx > 0 && <span className="text-slate-400">→</span>}
              <button
                onClick={() => {
                  setDrillLevel(step.id as any);
                  if (step.id === "company") {
                    setSelectedBlId("");
                    setSelectedDeptCode("");
                    setSelectedOwnerId("");
                  } else if (step.id === "business_line") {
                    setSelectedDeptCode("");
                    setSelectedOwnerId("");
                  } else if (step.id === "department") {
                    setSelectedOwnerId("");
                  }
                }}
                className={`px-2.5 py-1 rounded-lg transition ${
                  drillLevel === step.id ? "bg-indigo-600 text-white" : "hover:bg-slate-100"
                }`}
              >
                {step.label}
              </button>
            </React.Fragment>
          ))}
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
              My Operations Inbox <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Top KPI Strip */}
      <ErpStatGrid
        stats={[
          {
            label: "Annual Financial Mission",
            value: formatStrategyCurrency(mc.annualTarget || 0, currency),
            change: mc.activeMission?.title || "Configure in Strategic Roadmap",
            icon: <Target className="w-5 h-5 text-indigo-600" />,
          },
          {
            label: "Collected Revenue (Accounting)",
            value: formatStrategyCurrency(mc.collectedRevenue || 0, currency),
            change: `${mc.completionPct ?? 0}% achieved • Receivables ${formatStrategyCurrency(mc.receivablesBalance || 0, currency)}`,
            icon: <TrendingUp className="w-5 h-5 text-emerald-600" />,
          },
          {
            label: "Pending Approvals",
            value: String(pendingTotal),
            change: `${mc.awaitingApprovalCount || 0} deliverables • ${mc.activeDeliverablesCount || 0} active`,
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
              <h3 className="text-base font-bold text-slate-900">Business-Line Targets & Collections</h3>
              <p className="text-xs text-slate-500">Click any business line to drill into departments and execution.</p>
            </div>
            <Link href="/erp/strategy/roadmap" className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1">
              Manage Roadmap <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {businessLines.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No business-line targets configured yet. Create them in Strategic Roadmap.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {businessLines.map((bl: any) => (
                <button
                  key={bl.id}
                  type="button"
                  onClick={() => {
                    setSelectedBlId(bl.id);
                    setDrillLevel("department");
                  }}
                  className="text-left p-4 rounded-xl border border-slate-200 hover:border-indigo-400 bg-slate-50/50 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-800">{bl.name}</span>
                    <NexaBadge variant="neutral">{bl.code}</NexaBadge>
                  </div>
                  <p className="text-xl font-black text-indigo-600 mt-2">
                    {formatStrategyCurrency(Number(bl.annual_target || 0), currency)}
                  </p>
                  <div className="mt-2 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${Math.min(100, Number(bl.progressPct || 0))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1.5">
                    Collected: {formatStrategyCurrency(Number(bl.collectedRevenue || 0), currency)} ({bl.progressPct || 0}%)
                  </p>
                  <p className="text-[11px] text-slate-500">Owner: {bl.owner_name || "Unassigned"}</p>
                </button>
              ))}
            </div>
          )}
        </NexaCard>
      )}

      {/* Department Scorecards */}
      {(drillLevel === "company" || drillLevel === "business_line" || drillLevel === "department") && (
        <NexaCard className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Department Execution Scorecards</h3>
              <p className="text-xs text-slate-500">Click a department row to drill down to employees.</p>
            </div>
            <Link href="/erp/strategy/departments" className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1">
              View Departments <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {filteredDepartments.length === 0 ? (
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
                  {filteredDepartments.map((d: any) => (
                    <tr
                      key={d.departmentCode}
                      onClick={() => {
                        setSelectedDeptCode(d.departmentCode);
                        setDrillLevel("employee");
                      }}
                      className="border-b border-slate-100 hover:bg-indigo-50/40 cursor-pointer"
                    >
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
      )}

      {/* Employee Level Drill-Down */}
      {drillLevel === "employee" && (
        <NexaCard className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Employee Execution {selectedDeptCode ? `(${selectedDeptCode})` : ""}
            </h3>
            <span className="text-xs text-slate-500">Click an employee to view their assignments</span>
          </div>
          {filteredEmployees.length === 0 ? (
            <p className="text-xs text-slate-500">No employee deliverables found for this selection.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase">
                    <th className="py-2 pr-4">Employee</th>
                    <th className="py-2 pr-4">Department</th>
                    <th className="py-2 pr-4">Assigned</th>
                    <th className="py-2 pr-4">Approved</th>
                    <th className="py-2 pr-4">Overdue/Blocked</th>
                    <th className="py-2">Latest Checkpoint</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployees.map((e: any) => (
                    <tr
                      key={e.ownerId}
                      onClick={() => {
                        setSelectedOwnerId(e.ownerId);
                        setDrillLevel("assignment");
                      }}
                      className="border-b border-slate-100 hover:bg-indigo-50/40 cursor-pointer"
                    >
                      <td className="py-2.5 pr-4 font-bold text-slate-800">{e.ownerName}</td>
                      <td className="py-2.5 pr-4">{e.departmentCode}</td>
                      <td className="py-2.5 pr-4">{e.total}</td>
                      <td className="py-2.5 pr-4 text-emerald-700 font-semibold">{e.approved}</td>
                      <td className="py-2.5 pr-4 text-rose-600 font-semibold">{e.overdue + e.blocked}</td>
                      <td className="py-2.5 font-bold">
                        {e.latestCheckpointScore !== null ? `${e.latestCheckpointScore}/100` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </NexaCard>
      )}

      {/* Assignment Level Drill-Down */}
      {drillLevel === "assignment" && (
        <NexaCard className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900">
              Assignments {selectedEmployee ? `— ${selectedEmployee.ownerName}` : ""}
            </h3>
            <Link href="/erp/strategy/deliverables" className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1">
              Deliverables Workspace <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {assignments.length === 0 ? (
            <p className="text-xs text-slate-500">No assignments found.</p>
          ) : (
            <div className="space-y-2">
              {assignments.map((a: any) => (
                <div key={a.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{a.title}</span>
                    <p className="text-slate-500 mt-0.5">
                      {a.department_code} • Due {String(a.due_date || "").slice(0, 10)} • Weight {a.weight} pts
                    </p>
                  </div>
                  <NexaBadge variant={a.status === "approved" ? "success" : a.status === "overdue" || a.status === "blocked" ? "danger" : "warning"}>
                    {a.status}
                  </NexaBadge>
                </div>
              ))}
            </div>
          )}
        </NexaCard>
      )}

      {/* Monthly Pacing & Upcoming Milestones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <NexaCard className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Monthly Revenue Pacing</h3>
            <Link href="/erp/strategy/roadmap" className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1">
              Targets <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {(mc.monthlyTargets || []).length === 0 ? (
            <p className="text-xs text-slate-500">No monthly revenue targets configured yet.</p>
          ) : (
            <div className="space-y-2">
              {(mc.monthlyTargets || []).slice(0, 6).map((mt: any) => (
                <div key={mt.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">{mt.periodKey} (Q{mt.quarter})</span>
                  <span className="text-slate-600">
                    Actual: <strong>{formatStrategyCurrency(mt.actualRevenue || 0, currency)}</strong> / {formatStrategyCurrency(mt.revenue_target || 0, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </NexaCard>

        <NexaCard className="p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900">Upcoming Milestones (30 Days)</h3>
            </div>
            <Link href="/erp/strategy/calendar" className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1">
              Mission Calendar <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {(mc.upcomingMilestones || []).length === 0 ? (
            <p className="text-xs text-slate-500">No milestones due in the next 30 days.</p>
          ) : (
            <div className="space-y-2">
              {(mc.upcomingMilestones || []).slice(0, 6).map((m: any) => (
                <div key={m.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-slate-800">{m.title}</span>
                    <p className="text-[11px] text-slate-500">{m.department_code || "Company-wide"}</p>
                  </div>
                  <NexaBadge variant="neutral">{String(m.due_date).slice(0, 10)}</NexaBadge>
                </div>
              ))}
            </div>
          )}
        </NexaCard>
      </div>
    </div>
  );
}
