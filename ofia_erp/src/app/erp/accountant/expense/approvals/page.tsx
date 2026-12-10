"use client";

import React, { useState } from "react";
import { useFinance } from "../../FinanceContext";
import { IconCheck, IconX, IconAlertTriangle, IconSearch } from "@tabler/icons-react";

type FilterTab = "All" | "Pending" | "Approved" | "Rejected";

export default function ExpenseApprovalsPage() {
  const { expenses, formatNaira, handleUpdateExpenseStatus } = useFinance();
  const [activeFilter, setActiveFilter] = useState<FilterTab>("Pending");
  const [searchQuery, setSearchQuery] = useState("");

  const filtered = expenses.filter((exp) => {
    const matchesStatus = activeFilter === "All" || exp.status === activeFilter;
    const matchesSearch =
      exp.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      exp.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      exp.requestedBy.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const pendingCount = expenses.filter((e) => e.status === "Pending").length;

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            Approvals & Exceptions
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Review manager/management expense approvals, clarifications, and unbudgeted exceptions ({pendingCount} pending).
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <input
            type="text"
            placeholder="Search approvals..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-semibold outline-none"
          />
          <IconSearch className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {(["Pending", "Approved", "Rejected", "All"] as FilterTab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveFilter(tab)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
              activeFilter === tab
                ? "bg-[#1A56DB] text-white border-[#1A56DB] shadow-xs"
                : "bg-white text-slate-600 border-gray-200 hover:bg-slate-50"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto min-h-60 px-2">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <th className="pb-3 min-w-[200px]">Request</th>
              <th className="pb-3 min-w-[130px]">Category</th>
              <th className="pb-3 min-w-[140px]">Requested By</th>
              <th className="pb-3 min-w-[120px]">Amount</th>
              <th className="pb-3 min-w-[110px]">Status</th>
              <th className="pb-3 text-right min-w-[180px]">Decision</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length > 0 ? (
              filtered.map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50/50 transition-colors text-xs font-semibold text-slate-700">
                  <td className="py-4 font-bold text-slate-800">
                    <div>{exp.title}</div>
                    {exp.supportingDocs && exp.supportingDocs.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {exp.supportingDocs.map((doc) => (
                          <a
                            key={doc.id}
                            href={doc.url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-semibold no-underline"
                          >
                            {doc.docType}
                          </a>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-4 text-slate-500">{exp.category}</td>
                  <td className="py-4 text-slate-600">{exp.requestedBy}</td>
                  <td className="py-4 font-bold text-slate-800">{formatNaira(exp.amount)}</td>
                  <td className="py-4">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase border ${
                        exp.status === "Approved"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                          : exp.status === "Rejected"
                          ? "bg-red-50 text-red-700 border-red-100"
                          : "bg-amber-50 text-amber-700 border-amber-100"
                      }`}
                    >
                      {exp.status === "Pending" && <IconAlertTriangle className="w-3 h-3" />}
                      {exp.status}
                    </span>
                  </td>
                  <td className="py-4 text-right">
                    {exp.status === "Pending" ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleUpdateExpenseStatus(exp.id, "Approved")}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer border-none"
                        >
                          <IconCheck className="w-3.5 h-3.5" />
                          Approve
                        </button>
                        <button
                          onClick={() => handleUpdateExpenseStatus(exp.id, "Rejected")}
                          className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer border border-red-200"
                        >
                          <IconX className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">Reviewed</span>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                  No expense items in this queue
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
