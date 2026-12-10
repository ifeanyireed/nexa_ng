"use client";

import React, { useEffect, useState } from "react";
import { useFinance } from "../../FinanceContext";
import { accountingFetch } from "@/lib/accounting-client";
import { IconCheck, IconX, IconAlertTriangle } from "@tabler/icons-react";

interface UnbudgetedException {
  id: string;
  title: string;
  department: string;
  requestedBy: string;
  amount: number;
  rationale: string;
  status: "Awaiting Special Approval" | "Approved Exception" | "Rejected Exception";
}

export default function BudgetExceptionsPage() {
  const { formatNaira, currentUser } = useFinance();
  const [exceptions, setExceptions] = useState<UnbudgetedException[]>([]);

  const loadExceptions = async () => {
    const res = await accountingFetch("/api/erp/accounting/budgets").catch(() => null);
    if (res && res.ok) {
      const data = await res.json();
      if (Array.isArray(data.exceptions)) {
        setExceptions(
          data.exceptions.map((e: any) => ({
            id: e.id,
            title: e.title,
            department: e.department,
            requestedBy: e.requestedBy || "Requester",
            amount: e.amount,
            rationale: e.reason || "",
            status:
              e.status === "Approved"
                ? "Approved Exception"
                : e.status === "Rejected"
                ? "Rejected Exception"
                : "Awaiting Special Approval",
          }))
        );
      }
    }
  };

  useEffect(() => {
    loadExceptions();
  }, []);

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      <div>
        <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
          Unbudgeted Expense Exceptions
        </h2>
        <p className="text-xs text-slate-500 font-semibold mt-1">
          Documented special approval path for exceptional unbudgeted spend. Recurring overspend should trigger a formal budget revision.
        </p>
      </div>

      <div className="overflow-x-auto min-h-60 px-2">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <th className="pb-3 px-2 min-w-[200px]">Request & Rationale</th>
              <th className="pb-3 px-2 min-w-[140px]">Department</th>
              <th className="pb-3 px-2 min-w-[120px]">Amount</th>
              <th className="pb-3 px-2 min-w-[140px]">Status</th>
              <th className="pb-3 px-2 text-right min-w-[170px]">Special Approval</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
            {exceptions.length > 0 ? (
              exceptions.map((ex) => (
                <tr key={ex.id}>
                  <td className="py-4 px-2">
                    <div className="font-bold text-slate-800">{ex.title}</div>
                    <div className="text-[11px] text-slate-500">{ex.rationale}</div>
                  </td>
                  <td className="py-4 px-2 text-slate-600">{ex.department}</td>
                  <td className="py-4 px-2 font-bold text-slate-800">{formatNaira(ex.amount)}</td>
                  <td className="py-4 px-2">
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold inline-flex items-center gap-1">
                      <IconAlertTriangle className="w-3 h-3" />
                      {ex.status}
                    </span>
                  </td>
                  <td className="py-4 px-2 text-right">
                    {ex.status === "Awaiting Special Approval" && (
                      <div className="inline-flex gap-1.5">
                        <button
                          onClick={async () => {
                            await accountingFetch("/api/erp/accounting/budgets", {
                              method: "PATCH",
                              body: JSON.stringify({
                                kind: "exception",
                                id: ex.id,
                                status: "Approved",
                                actorName: currentUser?.name || "MD / Chief Accountant",
                              }),
                            });
                            await loadExceptions();
                          }}
                          className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border-none cursor-pointer"
                        >
                          <IconCheck className="w-3 h-3" />
                          Approve
                        </button>
                        <button
                          onClick={async () => {
                            await accountingFetch("/api/erp/accounting/budgets", {
                              method: "PATCH",
                              body: JSON.stringify({
                                kind: "exception",
                                id: ex.id,
                                status: "Rejected",
                                actorName: currentUser?.name || "MD / Chief Accountant",
                              }),
                            });
                            await loadExceptions();
                          }}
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
                  No unbudgeted exceptions awaiting special approval
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
