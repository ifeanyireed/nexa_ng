"use client";

import React, { useMemo, useState } from "react";
import { useFinance } from "../../FinanceContext";
import { IconAlertTriangle, IconCheck } from "@tabler/icons-react";

export default function BudgetTrackerPage() {
  const { formatNaira, budgetTargets, setBudgetTargets, journalEntries } = useFinance();
  const [filterType, setFilterType] = useState<"All" | "Revenue" | "Expense" | "CapEx (Fixed Asset)">("All");

  // Only Posted GL entries count toward live Actuals
  const postedGL = useMemo(
    () => journalEntries.filter((j) => (j.status || "Posted") === "Posted"),
    [journalEntries]
  );

  const rows = useMemo(() => {
    return budgetTargets
      .filter((t) => filterType === "All" || t.accountType === filterType)
      .map((target) => {
        const acctCode = target.coaAccount.split(" - ")[0].trim().toLowerCase();
        const matchingGL = postedGL.filter(
          (j) =>
            j.accountName.toLowerCase() === target.coaAccount.toLowerCase() ||
            (acctCode && j.accountName.toLowerCase().startsWith(acctCode))
        );

        const actual =
          target.accountType === "Revenue"
            ? matchingGL.reduce((s, j) => s + (j.credit || 0) - (j.debit || 0), 0)
            : matchingGL.reduce((s, j) => s + (j.debit || 0) - (j.credit || 0), 0);

        // Variance: Actual - Planned for Revenue; Planned - Actual for Expense/CapEx
        const variance =
          target.accountType === "Revenue"
            ? actual - target.plannedAmount
            : target.plannedAmount - actual;

        const variancePct =
          target.plannedAmount > 0 ? (variance / target.plannedAmount) * 100 : 0;

        const available =
          target.accountType === "Revenue"
            ? 0
            : target.plannedAmount - actual - target.committedAmount;

        const utilizationPct =
          target.plannedAmount > 0
            ? ((actual + target.committedAmount) / target.plannedAmount) * 100
            : 0;

        return {
          ...target,
          actual,
          variance,
          variancePct,
          available,
          utilizationPct,
        };
      });
  }, [budgetTargets, postedGL, filterType]);

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            Budget Tracker (Live GL Budget vs. Actuals)
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Compares Budget Planner targets against live Posted General Ledger actuals and open commitments—triggering 80% warnings and 100% overspend blocks.
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(["All", "Revenue", "Expense", "CapEx (Fixed Asset)"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                filterType === t
                  ? "bg-[#1A56DB] text-white border-[#1A56DB]"
                  : "bg-white text-slate-600 border-gray-200 hover:bg-slate-50"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto min-h-60 px-2">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <th className="pb-3 px-2 min-w-[200px]">CoA Account</th>
              <th className="pb-3 px-2 min-w-[120px]">Budgeted</th>
              <th className="pb-3 px-2 min-w-[120px]">Actual (GL)</th>
              <th className="pb-3 px-2 min-w-[120px]">Committed (PO)</th>
              <th className="pb-3 px-2 min-w-[130px]">Variance (₦ / %)</th>
              <th className="pb-3 px-2 min-w-[120px]">Remaining</th>
              <th className="pb-3 px-2 min-w-[140px]">Status & Alert</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
            {rows.length > 0 ? (
              rows.map((r) => {
                const isRev = r.accountType === "Revenue";
                const isOver = !isRev && r.utilizationPct > 100;
                const isNear = !isRev && r.utilizationPct >= 80 && r.utilizationPct <= 100;
                const isFavorable = r.variance >= 0;

                return (
                  <tr key={r.id} className="hover:bg-slate-50/50">
                    <td className="py-4 px-2">
                      <div className="font-bold text-slate-800">{r.coaAccount}</div>
                      <div className="text-[11px] text-slate-400">
                        {r.department} · {r.project}
                      </div>
                    </td>
                    <td className="py-4 px-2 font-bold text-slate-800">{formatNaira(r.plannedAmount)}</td>
                    <td className="py-4 px-2 font-bold text-blue-700">{formatNaira(r.actual)}</td>
                    <td className="py-4 px-2">
                      {isRev ? (
                        <span className="text-slate-400">--</span>
                      ) : (
                        <input
                          type="number"
                          min="0"
                          step="100"
                          value={r.committedAmount}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            setBudgetTargets((prev) =>
                              prev.map((t) => (t.id === r.id ? { ...t, committedAmount: val } : t))
                            );
                          }}
                          className="w-28 px-2 py-1 bg-slate-50 border border-gray-200 rounded-lg font-mono text-xs font-bold outline-none"
                          title="Open PO / Commitment"
                        />
                      )}
                    </td>
                    <td className={`py-4 px-2 font-extrabold ${isFavorable ? "text-emerald-700" : "text-red-600"}`}>
                      {r.variance >= 0 ? "+" : ""}
                      {formatNaira(r.variance)} ({r.variancePct >= 0 ? "+" : ""}
                      {r.variancePct.toFixed(1)}%)
                    </td>
                    <td className={`py-4 px-2 font-black ${r.available >= 0 ? "text-slate-800" : "text-red-600"}`}>
                      {isRev ? "--" : formatNaira(r.available)}
                    </td>
                    <td className="py-4 px-2">
                      {isRev ? (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold border inline-flex items-center gap-1 ${
                            isFavorable
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          <IconCheck className="w-3 h-3" />
                          {isFavorable ? "Favorable" : "Below Target"}
                        </span>
                      ) : isOver ? (
                        <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-extrabold inline-flex items-center gap-1">
                          <IconAlertTriangle className="w-3 h-3" />
                          Over Budget ({Math.round(r.utilizationPct)}%)
                        </span>
                      ) : isNear ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold">
                          Near Limit ({Math.round(r.utilizationPct)}%)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold">
                          Under Budget ({Math.round(r.utilizationPct)}%)
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                  No CoA budget targets configured yet. Add targets in Budget Planner to track live GL actuals.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
