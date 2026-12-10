"use client";

import React, { useEffect, useState } from "react";
import { useFinance } from "../../FinanceContext";
import { accountingFetch } from "@/lib/accounting-client";
import { IconPlus, IconCheck, IconX } from "@tabler/icons-react";

interface BudgetRevision {
  id: string;
  department: string;
  version: string;
  currentBaseline: number;
  adjustment: number;
  reason: string;
  status: "Pending Revision" | "Approved" | "Rejected";
}

export default function BudgetRevisionsPage() {
  const { formatNaira } = useFinance();
  const [revisions, setRevisions] = useState<BudgetRevision[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    department: "Fleet Operations",
    currentBaseline: "",
    adjustment: "",
    reason: "",
  });

  const loadRevisions = async () => {
    const res = await accountingFetch("/api/erp/accounting/budgets").catch(() => null);
    if (res && res.ok) {
      const data = await res.json();
      if (Array.isArray(data.revisions)) {
        setRevisions(
          data.revisions.map((r: any, idx: number) => ({
            id: r.id,
            department: r.budgetName || "Department",
            version: `v${data.revisions.length - idx + 1}.0`,
            currentBaseline: r.previousAmount,
            adjustment: r.newAmount - r.previousAmount,
            reason: r.reason || "",
            status:
              r.status === "Approved"
                ? "Approved"
                : r.status === "Rejected"
                ? "Rejected"
                : "Pending Revision",
          }))
        );
      }
    }
  };

  useEffect(() => {
    loadRevisions();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cur = parseFloat(form.currentBaseline) || 0;
    const adj = parseFloat(form.adjustment) || 0;
    if (adj === 0) return;

    await accountingFetch("/api/erp/accounting/budgets", {
      method: "POST",
      body: JSON.stringify({
        kind: "revision",
        budgetId: "",
        budgetName: form.department,
        previousAmount: cur,
        newAmount: cur + adj,
        reason: form.reason,
      }),
    });
    await loadRevisions();
    setShowModal(false);
    setForm({ department: "Fleet Operations", currentBaseline: "", adjustment: "", reason: "" });
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            Formal Budget Revisions
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Versioned revision workflow for recurring or structural budget changes, preserving prior approved baselines.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2.5 bg-[#1A56DB] hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 border-none cursor-pointer self-start sm:self-center"
        >
          <IconPlus className="w-4 h-4" />
          Request Revision
        </button>
      </div>

      <div className="overflow-x-auto min-h-60 px-2">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <th className="pb-3 px-2 min-w-[160px]">Department / Version</th>
              <th className="pb-3 px-2 min-w-[130px]">Current Baseline</th>
              <th className="pb-3 px-2 min-w-[130px]">Adjustment</th>
              <th className="pb-3 px-2 min-w-[130px]">Revised Baseline</th>
              <th className="pb-3 px-2 min-w-[180px]">Rationale</th>
              <th className="pb-3 px-2 min-w-[110px]">Status</th>
              <th className="pb-3 px-2 text-right min-w-[160px]">Approval</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
            {revisions.length > 0 ? (
              revisions.map((r) => (
                <tr key={r.id}>
                  <td className="py-4 px-2 font-bold text-slate-800">
                    {r.department} ({r.version})
                  </td>
                  <td className="py-4 px-2 text-slate-500">{formatNaira(r.currentBaseline)}</td>
                  <td className="py-4 px-2 font-bold text-blue-700">{formatNaira(r.adjustment)}</td>
                  <td className="py-4 px-2 font-black text-slate-900">
                    {formatNaira(r.currentBaseline + r.adjustment)}
                  </td>
                  <td className="py-4 px-2 text-slate-600">{r.reason}</td>
                  <td className="py-4 px-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                        r.status === "Approved"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                          : r.status === "Rejected"
                          ? "bg-red-50 text-red-700 border-red-100"
                          : "bg-amber-50 text-amber-700 border-amber-100"
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="py-4 px-2 text-right">
                    {r.status === "Pending Revision" && (
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={() =>
                            setRevisions((prev) =>
                              prev.map((x) => (x.id === r.id ? { ...x, status: "Approved" } : x))
                            )
                          }
                          className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border-none cursor-pointer"
                        >
                          <IconCheck className="w-3 h-3" />
                          Approve
                        </button>
                        <button
                          onClick={() =>
                            setRevisions((prev) =>
                              prev.map((x) => (x.id === r.id ? { ...x, status: "Rejected" } : x))
                            )
                          }
                          className="px-2.5 py-1 bg-red-50 text-red-600 border border-red-200 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <IconX className="w-3 h-3" />
                          Reject
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                  No budget revision requests submitted yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-md w-full flex flex-col gap-4 text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-black text-slate-800 text-sm">Request Budget Revision</h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 font-bold border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreate} className="flex flex-col gap-3">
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Current Baseline (₦)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={form.currentBaseline}
                    onChange={(e) => setForm({ ...form, currentBaseline: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Adjustment (+/- ₦)</label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    value={form.adjustment}
                    onChange={(e) => setForm({ ...form, adjustment: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Structural Rationale</label>
                <textarea
                  rows={3}
                  required
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-200 text-slate-600 rounded-xl font-bold bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#1A56DB] text-white rounded-xl font-bold border-none cursor-pointer"
                >
                  Submit Revision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
