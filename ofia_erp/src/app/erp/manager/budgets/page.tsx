"use client";

import React, { useState } from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { IconPlus } from "@tabler/icons-react";

interface DeptBudgetRow {
  id: string;
  fiscalYear: string;
  project: string;
  proposed: number;
  approved: number;
  actual: number;
  status: "Submitted" | "Approved Baseline";
}

export default function ManagerBudgetsPage() {
  const [rows, setRows] = useState<DeptBudgetRow[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ fiscalYear: "FY 2026", project: "", proposed: "" });

  const formatNaira = (amt: number) =>
    new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(amt);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(form.proposed);
    if (isNaN(amt) || amt <= 0) return;
    setRows((p) => [
      {
        id: `mgr-bgt-${Date.now()}`,
        fiscalYear: form.fiscalYear,
        project: form.project,
        proposed: amt,
        approved: 0,
        actual: 0,
        status: "Submitted",
      },
      ...p,
    ]);
    setShowModal(false);
    setForm({ fiscalYear: "FY 2026", project: "", proposed: "" });
  };

  return (
    <BusinessShell
      title="Department & Project Budgets"
      subtitle="Submit annual department/project budget proposals and monitor scoped budget performance."
    >
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col gap-5 text-[#1e293b]">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-black text-slate-800">Scoped Budget Proposals</h2>
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2 bg-[#1A56DB] text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 border-none cursor-pointer"
          >
            <IconPlus className="w-4 h-4" />
            Submit Proposal
          </button>
        </div>

        <div className="overflow-x-auto min-h-60 px-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                <th className="pb-3 px-2">Fiscal Year</th>
                <th className="pb-3 px-2">Project / Cost Centre</th>
                <th className="pb-3 px-2">Proposed</th>
                <th className="pb-3 px-2">Approved</th>
                <th className="pb-3 px-2">Actual Spend</th>
                <th className="pb-3 px-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
              {rows.length > 0 ? (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-4 px-2 font-mono">{r.fiscalYear}</td>
                    <td className="py-4 px-2 font-bold text-slate-800">{r.project}</td>
                    <td className="py-4 px-2">{formatNaira(r.proposed)}</td>
                    <td className="py-4 px-2 text-emerald-700">{r.approved > 0 ? formatNaira(r.approved) : "--"}</td>
                    <td className="py-4 px-2">{formatNaira(r.actual)}</td>
                    <td className="py-4 px-2">{r.status}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                    No department budget proposals submitted yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-md w-full flex flex-col gap-4 text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-black text-slate-800 text-sm">Submit Department Budget</h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 font-bold border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Fiscal Year</label>
                <input
                  type="text"
                  required
                  value={form.fiscalYear}
                  onChange={(e) => setForm({ ...form, fiscalYear: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Project / Cost Centre</label>
                <input
                  type="text"
                  required
                  value={form.project}
                  onChange={(e) => setForm({ ...form, project: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Proposed Amount (NGN)</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={form.proposed}
                  onChange={(e) => setForm({ ...form, proposed: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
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
                  Submit to Accounting
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </BusinessShell>
  );
}
