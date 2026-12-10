"use client";

import React, { useState } from "react";
import { useFinance, ExpenseDocument, ExpenseDocumentType } from "../../FinanceContext";
import { IconPlus } from "@tabler/icons-react";

export default function DirectExpensesPage() {
  const { expenses, newExpense, setNewExpense, handleCreateExpense, uploadExpenseDocument, formatNaira } = useFinance();
  const [uploading, setUploading] = useState(false);

  return (
    <div className="flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-5">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            Direct Expense Capture
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Record incurred expenses that did not originate from an employee expense request.
          </p>
        </div>

        <form onSubmit={handleCreateExpense} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="md:col-span-2">
            <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">
              Expense Description
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Bank charges, direct utility settlement"
              value={newExpense.title}
              onChange={(e) => setNewExpense({ ...newExpense, title: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">
              Category
            </label>
            <select
              value={newExpense.category}
              onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
            >
              <option value="Fleet Operations">Fleet Operations</option>
              <option value="Office Administration">Office Administration</option>
              <option value="Petty Cash">Petty Cash</option>
              <option value="Bank & Finance Charges">Bank & Finance Charges</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">
              Amount (NGN)
            </label>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              placeholder="0.00"
              value={newExpense.amount}
              onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">
              Accounting Notes / Source Reference
            </label>
            <input
              type="text"
              placeholder="Reference number, vendor, or supporting note"
              value={newExpense.description}
              onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">
              Evidence Type & File
            </label>
            <div className="flex gap-1.5">
              <select
                value={newExpense.docType || "Supplier Invoice"}
                onChange={(e) => setNewExpense({ ...newExpense, docType: e.target.value as ExpenseDocumentType })}
                className="px-2.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
              >
                <option value="Supplier Invoice">Invoice</option>
                <option value="Receipt">Receipt</option>
                <option value="Proforma Invoice">Proforma</option>
                <option value="Quotation">Quotation</option>
                <option value="Other">Other</option>
              </select>
              <label className="px-3 py-2.5 bg-slate-50 hover:bg-slate-100 border border-dashed border-gray-300 rounded-xl text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap">
                {uploading ? "..." : "+ File"}
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  disabled={uploading}
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setUploading(true);
                    try {
                      const doc = await uploadExpenseDocument(file, newExpense.docType || "Supplier Invoice");
                      setNewExpense((prev: any) => ({
                        ...prev,
                        supportingDocs: [...(prev.supportingDocs || []), doc]
                      }));
                    } finally {
                      setUploading(false);
                      e.target.value = "";
                    }
                  }}
                />
              </label>
            </div>
          </div>
          <div>
            <button
              type="submit"
              className="w-full px-4 py-2.5 bg-[#1A56DB] hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer border-none shadow-sm"
            >
              <IconPlus className="w-4 h-4" />
              Capture Expense
            </button>
          </div>
          {newExpense.supportingDocs?.length > 0 && (
            <div className="md:col-span-4 flex flex-wrap gap-1.5">
              {newExpense.supportingDocs.map((doc: ExpenseDocument) => (
                <span
                  key={doc.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-100 text-[11px] font-bold text-blue-700"
                >
                  <span>{doc.docType}: {doc.fileName}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewExpense((prev: any) => ({
                        ...prev,
                        supportingDocs: prev.supportingDocs.filter((d: ExpenseDocument) => d.id !== doc.id)
                      }))
                    }
                    className="text-blue-500 hover:text-blue-800 bg-transparent border-none cursor-pointer font-black"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </form>
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40">
        <h3 className="text-sm font-black text-slate-800 mb-4">Recent Captured Expenses</h3>
        <div className="overflow-x-auto px-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                <th className="pb-3">Title</th>
                <th className="pb-3">Category</th>
                <th className="pb-3">Amount</th>
                <th className="pb-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {expenses.map((exp) => (
                <tr key={exp.id} className="text-xs font-semibold text-slate-700">
                  <td className="py-3 font-bold text-slate-800">{exp.title}</td>
                  <td className="py-3 text-slate-500">{exp.category}</td>
                  <td className="py-3 font-bold">{formatNaira(exp.amount)}</td>
                  <td className="py-3">{exp.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
