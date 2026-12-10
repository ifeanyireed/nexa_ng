"use client";

import React, { useEffect, useState } from "react";
import { useFinance } from "../../FinanceContext";
import { accountingFetch } from "@/lib/accounting-client";
import { IconAlertTriangle, IconPlus } from "@tabler/icons-react";

interface BudgetLineTracker {
  id: string;
  department: string;
  project: string;
  approved: number;
  committed: number;
  paid: number;
  actual: number;
}

export default function BudgetTrackerPage() {
  const { formatNaira } = useFinance();
  const [lines, setLines] = useState<BudgetLineTracker[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    department: "Fleet Operations",
    project: "Lagos Corridor",
    approved: "",
    committed: "0",
    paid: "0",
    actual: "0",
  });

  const loadTracker = async () => {
    const res = await accountingFetch("/api/erp/accounting/budgets").catch(() => null);
    if (res && res.ok) {
      const data = await res.json();
      if (Array.isArray(data.budgets)) {
        setLines(
          data.budgets.map((b: any) => ({
            id: b.id,
            department: b.department,
            project: b.name || b.category,
            approved: b.approvedAmount || b.proposedAmount,
            committed: b.committedAmount || 0,
            paid: b.actualAmount || 0,
            actual: b.actualAmount || 0,
          }))
        );
      }
    }
  };

  useEffect(() => {
    loadTracker();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const approved = parseFloat(form.approved) || 0;
    if (approved <= 0) return;

    const res = await accountingFetch("/api/erp/accounting/budgets", {
      method: "POST",
      body: JSON.stringify({
        kind: "budget",
        name: form.project,
        department: form.department,
        category: form.project,
        proposedAmount: approved,
        status: "Approved",
      }),
    });
    if (res.ok) {
      await loadTracker();
    }
    setShowAdd(false);
    setForm({
      department: "Fleet Operations",
      project: "Lagos Corridor",
      approved: "",
      committed: "0",
      paid: "0",
      actual: "0",
    });
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            Budget Tracker & Variance
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Tracks Approved, Committed, Paid, and Actual spend distinctly without double-counting commitments when paid.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="px-4 py-2.5 bg-[#1A56DB] hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 border-none cursor-pointer self-start sm:self-center"
        >
          <IconPlus className="w-4 h-4" />
          Add Budget Line
        </button>
      </div>

      <div className="overflow-x-auto min-h-60 px-2">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <th className="pb-3 px-2 min-w-[170px]">Department / Project</th>
              <th className="pb-3 px-2 min-w-[115px]">Approved</th>
              <th className="pb-3 px-2 min-w-[115px]">Committed</th>
              <th className="pb-3 px-2 min-w-[115px]">Paid</th>
              <th className="pb-3 px-2 min-w-[115px]">Actual</th>
              <th className="pb-3 px-2 min-w-[115px]">Available</th>
              <th className="pb-3 px-2 min-w-[110px]">Alert</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
            {lines.length > 0 ? (
              lines.map((l) => {
                // Available = Approved - (Committed + Actual) without double-counting Paid inside Actual
                const utilized = l.committed + l.actual;
                const available = l.approved - utilized;
                const pct = l.approved > 0 ? (utilized / l.approved) * 100 : 0;
                return (
                  <tr key={l.id} className="hover:bg-slate-50/50">
                    <td className="py-4 px-2">
                      <div className="font-bold text-slate-800">{l.department}</div>
                      <div className="text-[11px] text-slate-400">{l.project}</div>
                    </td>
                    <td className="py-4 px-2 font-bold text-slate-800">{formatNaira(l.approved)}</td>
                    <td className="py-4 px-2 text-amber-700">{formatNaira(l.committed)}</td>
                    <td className="py-4 px-2 text-slate-600">{formatNaira(l.paid)}</td>
                    <td className="py-4 px-2 text-blue-700 font-bold">{formatNaira(l.actual)}</td>
                    <td className={`py-4 px-2 font-black ${available >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                      {formatNaira(available)}
                    </td>
                    <td className="py-4 px-2">
                      {available < 0 ? (
                        <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-extrabold inline-flex items-center gap-1">
                          <IconAlertTriangle className="w-3 h-3" />
                          Overspent
                        </span>
                      ) : pct >= 85 ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold">
                          Near Limit ({Math.round(pct)}%)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold">
                          On Track ({Math.round(pct)}%)
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                  No active budget baselines tracked yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-md w-full flex flex-col gap-4 text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-black text-slate-800 text-sm">Add Budget Tracking Line</h3>
              <button
                onClick={() => setShowAdd(false)}
                className="text-slate-400 hover:text-slate-700 font-bold border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleAdd} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Project</label>
                  <input
                    type="text"
                    required
                    value={form.project}
                    onChange={(e) => setForm({ ...form, project: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Approved (₦)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={form.approved}
                    onChange={(e) => setForm({ ...form, approved: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Committed (₦)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.committed}
                    onChange={(e) => setForm({ ...form, committed: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Paid (₦)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.paid}
                    onChange={(e) => setForm({ ...form, paid: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Actual (₦)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.actual}
                    onChange={(e) => setForm({ ...form, actual: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 border border-gray-200 text-slate-600 rounded-xl font-bold bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#1A56DB] text-white rounded-xl font-bold border-none cursor-pointer"
                >
                  Save Line
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
