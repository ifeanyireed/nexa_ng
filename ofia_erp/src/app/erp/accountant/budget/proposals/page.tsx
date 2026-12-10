"use client";

import React, { useEffect, useState } from "react";
import { useFinance } from "../../FinanceContext";
import { accountingFetch } from "@/lib/accounting-client";
import { IconPlus, IconCheck, IconSend } from "@tabler/icons-react";

interface BudgetProposal {
  id: string;
  fiscalYear: string;
  department: string;
  project: string;
  owner: string;
  priorYearActual: number;
  proposedAmount: number;
  approvedAmount: number;
  version: string;
  status: "Draft" | "Submitted" | "Consolidated" | "Approved Baseline";
}

export default function BudgetProposalsPage() {
  const { formatNaira, currentUser } = useFinance();
  const [proposals, setProposals] = useState<BudgetProposal[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    fiscalYear: "FY 2026",
    department: "Finance & Accounts",
    project: "General Operations",
    priorYearActual: "0",
    proposedAmount: "",
  });

  const loadProposals = async () => {
    const res = await accountingFetch("/api/erp/accounting/budgets").catch(() => null);
    if (res && res.ok) {
      const data = await res.json();
      if (Array.isArray(data.budgets)) {
        setProposals(
          data.budgets.map((b: any) => ({
            id: b.id,
            fiscalYear: b.fiscalYear,
            department: b.department,
            project: b.name || b.category,
            owner: b.preparedBy || "Department Owner",
            priorYearActual: 0,
            proposedAmount: b.proposedAmount,
            approvedAmount: b.approvedAmount,
            version: "v1.0",
            status:
              b.status === "Approved"
                ? "Approved Baseline"
                : b.status === "Consolidated"
                ? "Consolidated"
                : "Submitted",
          }))
        );
      }
    }
  };

  useEffect(() => {
    loadProposals();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const proposed = parseFloat(form.proposedAmount);
    if (isNaN(proposed) || proposed <= 0) return;

    const res = await accountingFetch("/api/erp/accounting/budgets", {
      method: "POST",
      body: JSON.stringify({
        kind: "budget",
        name: form.project,
        department: form.department,
        fiscalYear: form.fiscalYear,
        category: form.project,
        proposedAmount: proposed,
        status: "Submitted",
        preparedBy: currentUser?.name || "Department Owner",
      }),
    });
    if (res.ok) {
      await loadProposals();
    }
    setShowModal(false);
    setForm({
      fiscalYear: "FY 2026",
      department: "Finance & Accounts",
      project: "General Operations",
      priorYearActual: "0",
      proposedAmount: "",
    });
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            Budget Proposals & Consolidation
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Prepare department/project annual proposals against prior-year actuals, consolidate in Accounting, and publish approved baselines.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2.5 bg-[#1A56DB] hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 border-none cursor-pointer self-start sm:self-center"
        >
          <IconPlus className="w-4 h-4" />
          New Budget Proposal
        </button>
      </div>

      <div className="overflow-x-auto min-h-60 px-2">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <th className="pb-3 px-2 min-w-[160px]">Department / Project</th>
              <th className="pb-3 px-2 min-w-[90px]">Year / Ver</th>
              <th className="pb-3 px-2 min-w-[130px]">Prior-Year Actual</th>
              <th className="pb-3 px-2 min-w-[130px]">Proposed</th>
              <th className="pb-3 px-2 min-w-[130px]">Approved Baseline</th>
              <th className="pb-3 px-2 min-w-[120px]">Status</th>
              <th className="pb-3 px-2 text-right min-w-[190px]">Workflow Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
            {proposals.length > 0 ? (
              proposals.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/50">
                  <td className="py-4 px-2">
                    <div className="font-bold text-slate-800">{p.department}</div>
                    <div className="text-[11px] text-slate-400">
                      {p.project} · {p.owner}
                    </div>
                  </td>
                  <td className="py-4 px-2 font-mono text-slate-500">
                    {p.fiscalYear} ({p.version})
                  </td>
                  <td className="py-4 px-2 text-slate-500">{formatNaira(p.priorYearActual)}</td>
                  <td className="py-4 px-2 font-bold text-slate-800">{formatNaira(p.proposedAmount)}</td>
                  <td className="py-4 px-2 font-bold text-emerald-700">
                    {p.approvedAmount > 0 ? formatNaira(p.approvedAmount) : "--"}
                  </td>
                  <td className="py-4 px-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                        p.status === "Approved Baseline"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                          : p.status === "Consolidated"
                          ? "bg-blue-50 text-blue-700 border-blue-100"
                          : "bg-amber-50 text-amber-700 border-amber-100"
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="py-4 px-2 text-right">
                    {p.status === "Submitted" && (
                      <button
                        onClick={() =>
                          setProposals((prev) =>
                            prev.map((x) => (x.id === p.id ? { ...x, status: "Consolidated" } : x))
                          )
                        }
                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border-none cursor-pointer"
                      >
                        <IconSend className="w-3 h-3" />
                        Consolidate
                      </button>
                    )}
                    {p.status === "Consolidated" && (
                      <button
                        onClick={() =>
                          setProposals((prev) =>
                            prev.map((x) =>
                              x.id === p.id
                                ? { ...x, status: "Approved Baseline", approvedAmount: x.proposedAmount }
                                : x
                            )
                          )
                        }
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border-none cursor-pointer"
                      >
                        <IconCheck className="w-3 h-3" />
                        Approve Baseline
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                  No annual budget proposals submitted yet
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
              <h3 className="font-black text-slate-800 text-sm">Submit Annual Budget Proposal</h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 font-bold border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreate} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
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
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Prior-Year Actual (₦)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.priorYearActual}
                    onChange={(e) => setForm({ ...form, priorYearActual: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Proposed Budget (₦)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={form.proposedAmount}
                    onChange={(e) => setForm({ ...form, proposedAmount: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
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
                  Submit Proposal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
