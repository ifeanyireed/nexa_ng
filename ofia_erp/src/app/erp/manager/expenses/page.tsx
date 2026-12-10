"use client";

import React, { useState } from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { IconCheck, IconX, IconMessageForward } from "@tabler/icons-react";

interface TeamExpenseItem {
  id: string;
  employee: string;
  department: string;
  title: string;
  amount: number;
  status: "Pending Manager" | "Clarification Requested" | "Approved" | "Rejected";
}

export default function ManagerExpensesPage() {
  const [items, setItems] = useState<TeamExpenseItem[]>([]);

  const formatNaira = (amt: number) =>
    new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(amt);

  return (
    <BusinessShell
      title="Team Expense Approvals"
      subtitle="Review, approve, return for clarification, or reject expense requests within your department scope."
    >
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col gap-5 text-[#1e293b]">
        <div className="overflow-x-auto min-h-60 px-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                <th className="pb-3 px-2 min-w-[180px]">Request</th>
                <th className="pb-3 px-2 min-w-[140px]">Employee</th>
                <th className="pb-3 px-2 min-w-[120px]">Amount</th>
                <th className="pb-3 px-2 min-w-[120px]">Status</th>
                <th className="pb-3 px-2 text-right min-w-[220px]">Manager Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
              {items.length > 0 ? (
                items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-4 px-2 font-bold text-slate-800">{item.title}</td>
                    <td className="py-4 px-2 text-slate-600">{item.employee}</td>
                    <td className="py-4 px-2 font-bold">{formatNaira(item.amount)}</td>
                    <td className="py-4 px-2">
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold uppercase">
                        {item.status}
                      </span>
                    </td>
                    <td className="py-4 px-2 text-right">
                      {item.status === "Pending Manager" && (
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
                              setItems((p) =>
                                p.map((x) => (x.id === item.id ? { ...x, status: "Clarification Requested" } : x))
                              )
                            }
                            className="px-2.5 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <IconMessageForward className="w-3 h-3" />
                            Clarify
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
                  <td colSpan={5} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                    No team expense requests pending your approval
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
