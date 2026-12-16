"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useFinance } from "../../FinanceContext";
import {
  IconCheck,
  IconX,
  IconFileText,
  IconFileSpreadsheet,
  IconCurrencyDollar,
  IconTarget,
  IconShieldCheck,
} from "@tabler/icons-react";
import { ArrowUpRight } from "lucide-react";

type ApprovalCategory = "All" | "Invoices" | "Journals" | "Expenses" | "Budgets";

export default function ChiefAccountantApprovalsPage() {
  const {
    expenses,
    invoices,
    journalEntries,
    formatNaira,
    handleUpdateExpenseStatus,
    handleUpdateInvoiceStatus,
    approveJournalEntry,
    rejectJournalEntry,
  } = useFinance();
  const [activeCategory, setActiveCategory] = useState<ApprovalCategory>("All");

  const pendingExpenses = expenses.filter((e) => e.status === "Pending");
  const pendingInvoices = invoices.filter(
    (i) => i.status === "Pending Approval" || i.status === "Unpaid" || i.status === "Draft"
  );

  // Group pending maker-checker journal lines by Journal ID
  const pendingJournals = React.useMemo(() => {
    const map = new Map<string, { id: string; date: string; reference: string; preparedBy: string; totalDebit: number }>();
    journalEntries
      .filter((j) => j.status === "Pending Approval")
      .forEach((j) => {
        const existing = map.get(j.id) || {
          id: j.id,
          date: j.date,
          reference: j.reference,
          preparedBy: j.preparedBy || "Finance Preparer",
          totalDebit: 0,
        };
        existing.totalDebit += j.debit || 0;
        map.set(j.id, existing);
      });
    return Array.from(map.values());
  }, [journalEntries]);

  const totalPending = pendingExpenses.length + pendingInvoices.length + pendingJournals.length;

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <IconShieldCheck className="w-5 h-5 text-[#1A56DB]" />
            <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
              Chief Accountant Approval Center
            </h2>
          </div>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Unified queue for invoices awaiting confirmation, maker-checker journal entries, expense approvals, and budget consolidations.
          </p>
        </div>
        <span className="px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-extrabold self-start sm:self-center">
          {totalPending} Items Requiring Action
        </span>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          onClick={() => setActiveCategory("Invoices")}
          className="p-4 rounded-2xl bg-slate-50 hover:bg-blue-50/50 border border-gray-100 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase">Invoices</span>
            <IconFileText className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-xl font-black text-slate-800 mt-1">{pendingInvoices.length}</p>
          <p className="text-[11px] text-slate-500 font-semibold mt-0.5">Awaiting confirmation</p>
        </button>

        <button
          onClick={() => setActiveCategory("Expenses")}
          className="p-4 rounded-2xl bg-slate-50 hover:bg-blue-50/50 border border-gray-100 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase">Expenses</span>
            <IconCurrencyDollar className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-black text-slate-800 mt-1">{pendingExpenses.length}</p>
          <p className="text-[11px] text-slate-500 font-semibold mt-0.5">Requests & exceptions</p>
        </button>

        <Link
          href="/erp/accountant/accounting/journal-entries"
          className="p-4 rounded-2xl bg-slate-50 hover:bg-blue-50/50 border border-gray-100 text-left transition-colors no-underline"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase">Journal Entries</span>
            <IconFileSpreadsheet className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-sm font-black text-blue-600 mt-2 inline-flex items-center gap-1">
            Maker-Checker Queue <ArrowUpRight className="w-3.5 h-3.5" />
          </p>
          <p className="text-[11px] text-slate-500 font-semibold mt-0.5">Approve & post to ledger</p>
        </Link>

        <Link
          href="/erp/accountant/budget-planner"
          className="p-4 rounded-2xl bg-slate-50 hover:bg-blue-50/50 border border-gray-100 text-left transition-colors no-underline"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase">Budgets</span>
            <IconTarget className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-sm font-black text-blue-600 mt-2 inline-flex items-center gap-1">
            Budget Consolidation <ArrowUpRight className="w-3.5 h-3.5" />
          </p>
          <p className="text-[11px] text-slate-500 font-semibold mt-0.5">Proposals & revisions</p>
        </Link>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2 flex-wrap border-b border-gray-100 pb-3">
        {(["All", "Invoices", "Expenses", "Journals", "Budgets"] as ApprovalCategory[]).map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
              activeCategory === cat
                ? "bg-[#1A56DB] text-white border-[#1A56DB]"
                : "bg-white text-slate-600 border-gray-200 hover:bg-slate-50"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Unified Queue Table */}
      <div className="overflow-x-auto min-h-60 px-2">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <th className="pb-3 px-3 min-w-[110px]">Type</th>
              <th className="pb-3 px-3 min-w-[220px]">Item / Counterparty</th>
              <th className="pb-3 px-3 min-w-[140px]">Preparer / Requester</th>
              <th className="pb-3 px-3 min-w-[120px]">Amount</th>
              <th className="pb-3 px-3 min-w-[120px]">Status</th>
              <th className="pb-3 px-3 text-right min-w-[190px]">Chief Accountant Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
            {(activeCategory === "All" || activeCategory === "Invoices") &&
              pendingInvoices.map((inv) => (
                <tr key={`inv-${inv.id}`} className="hover:bg-slate-50/50">
                  <td className="py-4 px-3">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-extrabold uppercase">
                      Invoice
                    </span>
                  </td>
                  <td className="py-4 px-3">
                    <div className="font-bold text-slate-800">{inv.invoiceNumber}</div>
                    <div className="text-[11px] text-slate-500">{inv.customerName}</div>
                  </td>
                  <td className="py-4 px-3 text-slate-500">Billing Desk</td>
                  <td className="py-4 px-3 font-bold text-slate-800">{formatNaira(inv.amount)}</td>
                  <td className="py-4 px-3">
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-extrabold uppercase">
                      {inv.status}
                    </span>
                  </td>
                  <td className="py-4 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => handleUpdateInvoiceStatus(inv.id, "Paid")}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border-none cursor-pointer"
                      >
                        <IconCheck className="w-3.5 h-3.5" />
                        Confirm
                      </button>
                      <Link
                        href="/erp/accountant/billing/invoices"
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold no-underline"
                      >
                        Inspect
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}

            {(activeCategory === "All" || activeCategory === "Expenses") &&
              pendingExpenses.map((exp) => (
                <tr key={`exp-${exp.id}`} className="hover:bg-slate-50/50">
                  <td className="py-4 px-3">
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-extrabold uppercase">
                      Expense
                    </span>
                  </td>
                  <td className="py-4 px-3">
                    <div className="font-bold text-slate-800">{exp.title}</div>
                    <div className="text-[11px] text-slate-500">{exp.category}</div>
                  </td>
                  <td className="py-4 px-3 text-slate-600">{exp.requestedBy}</td>
                  <td className="py-4 px-3 font-bold text-slate-800">{formatNaira(exp.amount)}</td>
                  <td className="py-4 px-3">
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-extrabold uppercase">
                      {exp.status}
                    </span>
                  </td>
                  <td className="py-4 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => handleUpdateExpenseStatus(exp.id, "Approved")}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border-none cursor-pointer"
                      >
                        <IconCheck className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        onClick={() => handleUpdateExpenseStatus(exp.id, "Rejected")}
                        className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <IconX className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

            {(activeCategory === "All" || activeCategory === "Journals") &&
              pendingJournals.map((jrn) => (
                <tr key={`jrn-${jrn.id}`} className="hover:bg-slate-50/50">
                  <td className="py-4 px-3">
                    <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-extrabold uppercase">
                      Journal
                    </span>
                  </td>
                  <td className="py-4 px-3">
                    <div className="font-bold text-slate-800 font-mono">{jrn.id}</div>
                    <div className="text-[11px] text-slate-500">{jrn.reference || jrn.date}</div>
                  </td>
                  <td className="py-4 px-3 text-slate-600">{jrn.preparedBy}</td>
                  <td className="py-4 px-3 font-bold text-slate-800">{formatNaira(jrn.totalDebit)}</td>
                  <td className="py-4 px-3">
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-extrabold uppercase">
                      Pending Approval
                    </span>
                  </td>
                  <td className="py-4 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={async () => {
                          const res = await approveJournalEntry(jrn.id);
                          if (!res.ok) alert(res.error || "Approval failed");
                        }}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border-none cursor-pointer"
                      >
                        <IconCheck className="w-3.5 h-3.5" />
                        Approve & Post
                      </button>
                      <button
                        onClick={async () => {
                          const reason = prompt("Reason for rejection (optional):") || "Rejected";
                          const res = await rejectJournalEntry(jrn.id, reason);
                          if (!res.ok) alert(res.error || "Rejection failed");
                        }}
                        className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <IconX className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

            {activeCategory === "Budgets" && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-xs text-slate-500 font-semibold">
                  <Link
                    href="/erp/accountant/budget-planner"
                    className="text-blue-600 font-extrabold hover:underline"
                  >
                    Go to Budget Planner & Consolidation →
                  </Link>
                </td>
              </tr>
            )}

            {activeCategory === "All" && totalPending === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                  All pending invoices and expenses have been reviewed.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
