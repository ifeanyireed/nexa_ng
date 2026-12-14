"use client";

import React, { useEffect, useState } from "react";
import {
  fetchStrategyDirectory,
  strategyFetch,
  type StrategyStaffMember,
} from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";

export function HrCheckpointSummaryPanel({ employeeId }: { employeeId?: string }) {
  const [checkpoints, setCheckpoints] = useState<any[]>([]);
  const [quarterlyReviews, setQuarterlyReviews] = useState<any[]>([]);
  const [staff, setStaff] = useState<StrategyStaffMember[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState(employeeId || "");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [quarter, setQuarter] = useState(String(Math.ceil((new Date().getMonth() + 1) / 3)));
  const [devPlans, setDevPlans] = useState<Record<string, string>>({});
  const [pipFlags, setPipFlags] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState("");

  const load = async () => {
    const q = employeeId ? `?employeeId=${encodeURIComponent(employeeId)}` : "";
    const [res, dir] = await Promise.all([
      strategyFetch(`/api/erp/strategy/checkpoints${q}`),
      fetchStrategyDirectory(),
    ]);
    if (res.ok) {
      const j = await res.json();
      if (j?.success) {
        setCheckpoints((j.checkpoints || []).filter((c: any) => c.status === "locked"));
        setQuarterlyReviews(j.quarterlyReviews || []);
      }
    }
    setStaff(dir.staff);
    if (!selectedEmpId && !employeeId && dir.staff[0]?.id) {
      setSelectedEmpId(dir.staff[0].id);
    }
  };

  useEffect(() => {
    load().catch(() => {});
  }, [employeeId]);

  const generateQuarterly = async () => {
    const targetId = employeeId || selectedEmpId;
    if (!targetId) return;
    setMsg("");
    const person = staff.find((s) => s.id === targetId);
    const res = await strategyFetch("/api/erp/strategy/checkpoints", {
      method: "POST",
      body: JSON.stringify({
        kind: "quarterly_review",
        employeeId: targetId,
        employeeName: person?.name || targetId,
        departmentCode: person?.department || "",
        fiscalYear: Number(year),
        quarter: Number(quarter),
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg(j.error || "Failed to generate quarterly review");
      return;
    }
    await load();
  };

  const finalizeQuarterly = async (id: string) => {
    setMsg("");
    const res = await strategyFetch("/api/erp/strategy/checkpoints", {
      method: "PATCH",
      body: JSON.stringify({
        kind: "quarterly_review",
        id,
        action: "hr_finalize",
        developmentPlan: devPlans[id] || "",
        pipRequired: Boolean(pipFlags[id]),
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg(j.error || "Failed to finalize review");
      return;
    }
    await load();
  };

  const avg =
    checkpoints.length > 0
      ? Math.round((checkpoints.reduce((s, c) => s + Number(c.final_execution_score || 0), 0) / checkpoints.length) * 10) / 10
      : null;

  return (
    <NexaCard className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Operational Execution History (Read-Only) & Quarterly HR Appraisal</h3>
          <p className="text-xs text-slate-500">Locked monthly checkpoints feed 40% Operational Delivery into Quarterly HR Reviews.</p>
        </div>
        <NexaBadge variant="neutral">
          {avg !== null ? `Quarterly Avg: ${avg}/100` : "No Locked Checkpoints"}
        </NexaBadge>
      </div>

      {msg && <p className="text-xs font-semibold text-rose-600">{msg}</p>}

      {checkpoints.length > 0 && (
        <div className="space-y-1.5">
          {checkpoints.slice(0, 4).map((c) => (
            <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                {c.employee_name || c.employee_id} • {c.period_year}-{String(c.period_month).padStart(2, "0")} ({c.approved_count}/{c.assigned_count} deliverables)
              </span>
              <span className="font-bold text-emerald-700">{c.final_execution_score}/100 (Locked)</span>
            </div>
          ))}
        </div>
      )}

      {/* Generate Quarterly HR Review */}
      <div className="pt-3 border-t border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!employeeId && (
            <select value={selectedEmpId} onChange={(e) => setSelectedEmpId(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white">
              <option value="">Select Employee</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}
          <input type="number" value={year} onChange={(e) => setYear(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 w-20" />
          <select value={quarter} onChange={(e) => setQuarter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white">
            <option value="1">Q1</option>
            <option value="2">Q2</option>
            <option value="3">Q3</option>
            <option value="4">Q4</option>
          </select>
          <NexaButton onClick={generateQuarterly}>Generate Quarterly Review</NexaButton>
        </div>

        {quarterlyReviews.length > 0 && (
          <div className="space-y-2">
            {quarterlyReviews.map((qhr) => (
              <div key={qhr.id} className="p-3 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    {qhr.employee_name} — FY {qhr.fiscal_year} Q{qhr.quarter}
                  </span>
                  <NexaBadge variant={qhr.status === "hr_finalized" ? "success" : "warning"}>{qhr.status}</NexaBadge>
                </div>
                <p className="text-slate-600">
                  Operational Delivery (40%): <strong>{qhr.operational_delivery_score}/100</strong> • Composite Score: <strong>{qhr.final_quarterly_score}/100</strong>
                </p>
                {qhr.status !== "hr_finalized" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={devPlans[qhr.id] || ""}
                      onChange={(e) => setDevPlans((p) => ({ ...p, [qhr.id]: e.target.value }))}
                      placeholder="Development plan & training objectives..."
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 flex-1 min-w-[200px]"
                    />
                    <label className="inline-flex items-center gap-1 text-slate-600">
                      <input
                        type="checkbox"
                        checked={Boolean(pipFlags[qhr.id])}
                        onChange={(e) => setPipFlags((p) => ({ ...p, [qhr.id]: e.target.checked }))}
                      />
                      PIP
                    </label>
                    <NexaButton onClick={() => finalizeQuarterly(qhr.id)}>Finalize HR Record</NexaButton>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </NexaCard>
  );
}
