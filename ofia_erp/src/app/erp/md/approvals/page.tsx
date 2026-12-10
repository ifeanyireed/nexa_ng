"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BusinessShell } from "@/components/business/BusinessShell";
import { IconCheck, IconX, IconArrowRight } from "@tabler/icons-react";

interface ExecutiveApprovalItem {
  id: string;
  kind: "Expense Exception" | "High-Value Expense" | "Budget Baseline" | "Budget Revision";
  title: string;
  department: string;
  amount: number;
  status: "Pending MD" | "Approved" | "Rejected";
}

export default function MdFinanceApprovalsPage() {
  const [items, setItems] = useState<ExecutiveApprovalItem[]>([]);

  const formatNaira = (amt: number) =>
    new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(amt);

  return (
    <BusinessShell
      title="Finance & Budget Approvals"
      subtitle="Executive approval queue for threshold-based expenses, unbudgeted exceptions, and consolidated budgets."
    >
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col gap-6 text-[#1e293b]">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <div>
            <h2 className="text-lg font-black text-slate-800">Executive Approval Queue</h2>
            <p className="text-xs text-slate-500 font-semibold">
              Review high-value requests, exceptional unbudgeted spend, and consolidated annual budgets.
            </p>
          </div>
          <Link
            href="/erp/accountant/reporting/profit-and-loss"
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 no-underline self-start sm:self-center"
          >
            View Financial Statements
            <IconArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto min-h-60 px-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                <th className="pb-3 px-2 min-w-[140px]">Type</th>
                <th className="pb-3 px-2 min-w-[200px]">Description</th>
                <th className="pb-3 px-2 min-w-[140px]">Department</th>
                <th className="pb-3 px-2 min-w-[120px]">Amount</th>
                <th className="pb-3 px-2 min-w-[110px]">Status</th>
                <th className="pb-3 px-2 text-right min-w-[170px]">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
              {items.length > 0 ? (
                items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-4 px-2">
                      <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-extrabold uppercase">
                        {item.kind}
                      </span>
                    </td>
                    <td className="py-4 px-2 font-bold text-slate-800">{item.title}</td>
                    <td className="py-4 px-2 text-slate-600">{item.department}</td>
                    <td className="py-4 px-2 font-bold">{formatNaira(item.amount)}</td>
                    <td className="py-4 px-2">{item.status}</td>
                    <td className="py-4 px-2 text-right">
                      {item.status === "Pending MD" && (
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() =>
                              setItems((p) => p.map((x) => (x.id === item.id ? { ...x, status: "Approved" } : x)))
                            }
                            className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border-none cursor-pointer"
                          >
                            <IconCheck className="w-3 h-3" />
                            Approve
                          </button>
                          <button
                            onClick={() =>
                              setItems((p) => p.map((x) => (x.id === item.id ? { ...x, status: "Rejected" } : x)))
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
                  <td colSpan={6} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                    No executive finance or budget approvals pending
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </BusinessShell>
  );
}
