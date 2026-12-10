"use client";

import React, { useMemo, useState } from "react";
import { useFinance, BudgetTarget } from "../../FinanceContext";
import { IconPlus, IconCheck, IconSend, IconLock } from "@tabler/icons-react";

const FIXED_ASSET_CAPEX_ACCOUNTS = [
  { code: "1500", name: "Property, Plant & Equipment", category: "CapEx (Fixed Asset)" as const },
  { code: "1510", name: "Fleet & Motor Vehicles", category: "CapEx (Fixed Asset)" as const },
  { code: "1520", name: "IT & Computer Equipment", category: "CapEx (Fixed Asset)" as const },
  { code: "1530", name: "Furniture & Fittings", category: "CapEx (Fixed Asset)" as const },
];

export default function BudgetProposalsPage() {
  const { formatNaira, currentUser, chartOfAccounts, budgetTargets, setBudgetTargets } = useFinance();
  const [showModal, setShowModal] = useState(false);

  const coaBudgetOptions = useMemo(() => {
    const revAndExp = chartOfAccounts
      .filter((a) => {
        const t = (a.type || "").toLowerCase();
        return t.includes("revenue") || t.includes("income") || t.includes("expense");
      })
      .map((a) => ({
        label: `${a.code} - ${a.name}`,
        accountType: ((a.type || "").toLowerCase().includes("revenue") || (a.type || "").toLowerCase().includes("income")
          ? "Revenue"
          : "Expense") as BudgetTarget["accountType"],
      }));

    const capex = FIXED_ASSET_CAPEX_ACCOUNTS.map((f) => ({
      label: `${f.code} - ${f.name}`,
      accountType: f.category,
    }));

    return [...revAndExp, ...capex];
  }, [chartOfAccounts]);

  const [form, setForm] = useState({
    fiscalYear: "FY 2026",
    granularity: "Monthly" as BudgetTarget["granularity"],
    department: "Finance & Accounts",
    project: "General Operations",
    coaAccount: "",
    accountType: "Expense" as BudgetTarget["accountType"],
    priorYearActual: "0",
    plannedAmount: "",
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const planned = parseFloat(form.plannedAmount);
    const prior = parseFloat(form.priorYearActual) || 0;
    if (!form.coaAccount || isNaN(planned) || planned <= 0) return;

    const newTarget: BudgetTarget = {
      id: `bgt-${Date.now()}`,
      fiscalYear: form.fiscalYear,
      granularity: form.granularity,
      department: form.department,
      project: form.project,
      coaAccount: form.coaAccount,
      accountType: form.accountType,
      owner: currentUser?.name || "Department Owner",
      priorYearActual: prior,
      plannedAmount: planned,
      committedAmount: 0,
      version: "v1.0",
      status: "Submitted",
    };

    setBudgetTargets((prev) => [newTarget, ...prev]);
    setShowModal(false);
    setForm({
      fiscalYear: "FY 2026",
      granularity: "Monthly",
      department: "Finance & Accounts",
      project: "General Operations",
      coaAccount: "",
      accountType: "Expense",
      priorYearActual: "0",
      plannedAmount: "",
    });
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            Budget Planner (CoA-Anchored Targets)
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Allocate Revenue, Expense, and CapEx (Fixed Asset) targets directly to Chart of Accounts lines by period and department/project, then lock the Approved Baseline.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2.5 bg-[#1A56DB] hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 border-none cursor-pointer self-start sm:self-center"
        >
          <IconPlus className="w-4 h-4" />
          New CoA Budget Target
        </button>
      </div>

      <div className="overflow-x-auto min-h-60 px-2">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <th className="pb-3 px-2 min-w-[200px]">CoA Account & Class</th>
              <th className="pb-3 px-2 min-w-[150px]">Department / Project</th>
              <th className="pb-3 px-2 min-w-[110px]">Period</th>
              <th className="pb-3 px-2 min-w-[120px]">Prior-Year Actual</th>
              <th className="pb-3 px-2 min-w-[120px]">Planned Target</th>
              <th className="pb-3 px-2 min-w-[120px]">Status</th>
              <th className="pb-3 px-2 text-right min-w-[180px]">Workflow</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
            {budgetTargets.length > 0 ? (
              budgetTargets.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/50">
                  <td className="py-4 px-2">
                    <div className="font-bold text-slate-800">{b.coaAccount}</div>
                    <span
                      className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-extrabold ${
                        b.accountType === "Revenue"
                          ? "bg-emerald-50 text-emerald-700"
                          : b.accountType === "CapEx (Fixed Asset)"
                          ? "bg-purple-50 text-purple-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {b.accountType}
                    </span>
                  </td>
                  <td className="py-4 px-2">
                    <div className="font-bold text-slate-700">{b.department}</div>
                    <div className="text-[11px] text-slate-400">{b.project}</div>
                  </td>
                  <td className="py-4 px-2 font-mono text-slate-500">
                    {b.fiscalYear} · {b.granularity}
                  </td>
                  <td className="py-4 px-2 text-slate-500">{formatNaira(b.priorYearActual)}</td>
                  <td className="py-4 px-2 font-black text-slate-900">{formatNaira(b.plannedAmount)}</td>
                  <td className="py-4 px-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border inline-flex items-center gap-1 ${
                        b.status === "Approved Baseline"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                          : b.status === "Consolidated"
                          ? "bg-blue-50 text-blue-700 border-blue-100"
                          : "bg-amber-50 text-amber-700 border-amber-100"
                      }`}
                    >
                      {b.status === "Approved Baseline" && <IconLock className="w-3 h-3" />}
                      {b.status}
                    </span>
                  </td>
                  <td className="py-4 px-2 text-right">
                    {b.status === "Submitted" && (
                      <button
                        onClick={() =>
                          setBudgetTargets((prev) =>
                            prev.map((x) => (x.id === b.id ? { ...x, status: "Consolidated" } : x))
                          )
                        }
                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border-none cursor-pointer"
                      >
                        <IconSend className="w-3 h-3" />
                        Consolidate
                      </button>
                    )}
                    {b.status === "Consolidated" && (
                      <button
                        onClick={() =>
                          setBudgetTargets((prev) =>
                            prev.map((x) => (x.id === b.id ? { ...x, status: "Approved Baseline" } : x))
                          )
                        }
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border-none cursor-pointer"
                      >
                        <IconCheck className="w-3 h-3" />
                        Approve & Lock
                      </button>
                    )}
                    {b.status === "Approved Baseline" && (
                      <span className="text-[10px] text-emerald-700 font-bold">Locked ({b.version})</span>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                  No CoA budget targets planned yet. Click &ldquo;New CoA Budget Target&rdquo; to set targets.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-lg w-full flex flex-col gap-4 text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-black text-slate-800 text-sm">Set CoA Budget Target</h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 font-bold border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreate} className="flex flex-col gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Chart of Accounts Line (Revenue, Expense, or CapEx)
                </label>
                <select
                  required
                  value={form.coaAccount}
                  onChange={(e) => {
                    const selected = coaBudgetOptions.find((o) => o.label === e.target.value);
                    setForm({
                      ...form,
                      coaAccount: e.target.value,
                      accountType: selected?.accountType || "Expense",
                    });
                  }}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                >
                  <option value="">Select CoA Account...</option>
                  {coaBudgetOptions.map((opt) => (
                    <option key={opt.label} value={opt.label}>
                      {opt.label} [{opt.accountType}]
                    </option>
                  ))}
                </select>
              </div>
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
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Granularity</label>
                  <select
                    value={form.granularity}
                    onChange={(e) =>
                      setForm({ ...form, granularity: e.target.value as BudgetTarget["granularity"] })
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  >
                    <option value="Monthly">Monthly</option>
                    <option value="Quarterly">Quarterly</option>
                    <option value="Annual">Annual</option>
                  </select>
                </div>
              </div>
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
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Project / Cost Centre</label>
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
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Planned Target (₦)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={form.plannedAmount}
                    onChange={(e) => setForm({ ...form, plannedAmount: e.target.value })}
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
                  Save Target
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
