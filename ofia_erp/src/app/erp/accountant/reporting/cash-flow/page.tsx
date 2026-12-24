"use client";

import React, { useMemo } from "react";
import { useFinance } from "../../FinanceContext";
import { IconPrinter } from "@tabler/icons-react";

export default function CashFlowStatementPage() {
  const {
    journalEntries,
    transactions,
    formatNaira,
    companies,
    activeCompanyId,
    activeCompany,
    isConsolidatedView,
    setActiveCompanyId,
  } = useFinance();
  const scopeLabel = isConsolidatedView
    ? "Consolidated Group"
    : activeCompany
    ? `${activeCompany.code} — ${activeCompany.name}`
    : "Company Books";

  const posted = useMemo(
    () => journalEntries.filter((j) => (j.status || "Posted") === "Posted"),
    [journalEntries]
  );

  // Derive Operating, Investing (Fixed Assets), and Financing cash movements
  const cashFlow = useMemo(() => {
    const revInflow = transactions
      .filter((t) => t.type === "Credit")
      .reduce((s, t) => s + t.amount, 0);
    const opOutflow = transactions
      .filter((t) => t.type === "Debit")
      .reduce((s, t) => s + t.amount, 0);

    const investingOutflow = posted
      .filter((j) => j.accountName.startsWith("15") && j.debit > 0)
      .reduce((s, j) => s + j.debit, 0);
    const investingInflow = posted
      .filter((j) => j.accountName.startsWith("15") && j.credit > 0)
      .reduce((s, j) => s + j.credit, 0);

    const financingNet = posted
      .filter((j) => j.accountName.startsWith("2") || j.accountName.startsWith("3"))
      .reduce((s, j) => s + j.credit - j.debit, 0);

    const netOperating = revInflow - opOutflow;
    const netInvesting = investingInflow - investingOutflow;
    const netCashChange = netOperating + netInvesting + financingNet;

    return {
      revInflow,
      opOutflow,
      netOperating,
      investingInflow,
      investingOutflow,
      netInvesting,
      financingNet,
      netCashChange,
    };
  }, [transactions, posted]);

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            Cash Flow Statement
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Operating, Investing (Fixed Assets), and Financing cash flows derived from posted ledger and cashbook entries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={activeCompanyId}
            onChange={(e) => setActiveCompanyId(e.target.value)}
            className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none"
          >
            {companies
              .filter((c) => c.status !== "Archived")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  [{c.code}] {c.name}
                </option>
              ))}
            <option value="consolidated">Consolidated Group</option>
          </select>
          <button
            onClick={() => window.print()}
            className="px-4 py-2 bg-white hover:bg-slate-50 border border-gray-200 text-slate-700 font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <IconPrinter className="w-4 h-4" />
            Print
          </button>
        </div>
      </div>

      <div className="border border-gray-200 rounded-2xl overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-black uppercase text-slate-500">
              <th className="py-3 px-4">Cash Flow Section ({scopeLabel})</th>
              <th className="py-3 px-4 text-right">Amount (NGN)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 font-semibold text-slate-700">
            <tr className="bg-slate-50/40 font-black text-slate-800">
              <td className="py-3 px-4">Cash Flows from Operating Activities</td>
              <td className="py-3 px-4 text-right"></td>
            </tr>
            <tr>
              <td className="py-2.5 px-6 text-slate-600">Cash Receipts from Customers & Operations</td>
              <td className="py-2.5 px-4 text-right font-mono text-emerald-700">{formatNaira(cashFlow.revInflow)}</td>
            </tr>
            <tr>
              <td className="py-2.5 px-6 text-slate-600">Cash Paid to Suppliers, Employees & Expenses</td>
              <td className="py-2.5 px-4 text-right font-mono text-red-600">({formatNaira(cashFlow.opOutflow)})</td>
            </tr>
            <tr className="bg-slate-50/70 font-extrabold">
              <td className="py-3 px-4">Net Cash from Operating Activities</td>
              <td className="py-3 px-4 text-right font-mono">{formatNaira(cashFlow.netOperating)}</td>
            </tr>

            <tr className="bg-slate-50/40 font-black text-slate-800">
              <td className="py-3 px-4">Cash Flows from Investing Activities</td>
              <td className="py-3 px-4 text-right"></td>
            </tr>
            <tr>
              <td className="py-2.5 px-6 text-slate-600">Purchase of Fixed Assets (Property, Fleet, IT)</td>
              <td className="py-2.5 px-4 text-right font-mono text-red-600">({formatNaira(cashFlow.investingOutflow)})</td>
            </tr>
            <tr>
              <td className="py-2.5 px-6 text-slate-600">Proceeds from Disposal of Fixed Assets</td>
              <td className="py-2.5 px-4 text-right font-mono text-emerald-700">{formatNaira(cashFlow.investingInflow)}</td>
            </tr>
            <tr className="bg-slate-50/70 font-extrabold">
              <td className="py-3 px-4">Net Cash used in Investing Activities</td>
              <td className="py-3 px-4 text-right font-mono">{formatNaira(cashFlow.netInvesting)}</td>
            </tr>

            <tr className="bg-slate-50/40 font-black text-slate-800">
              <td className="py-3 px-4">Cash Flows from Financing Activities</td>
              <td className="py-3 px-4 text-right font-mono">{formatNaira(cashFlow.financingNet)}</td>
            </tr>

            <tr className="bg-slate-900 text-white font-black text-sm">
              <td className="py-3.5 px-4">Net Increase / (Decrease) in Cash & Cash Equivalents</td>
              <td className="py-3.5 px-4 text-right font-mono text-emerald-400">
                {formatNaira(cashFlow.netCashChange)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
