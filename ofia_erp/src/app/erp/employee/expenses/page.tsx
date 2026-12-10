"use client";

import React, { useState } from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { useAuth } from "@/components/nexa/AuthContext";
import { useActiveTenant } from "@/lib/tenant-context";
import { IconPlus, IconUpload, IconDownload } from "@tabler/icons-react";

interface EmployeeExpense {
  id: string;
  title: string;
  category: string;
  amount: number;
  status: "Pending Manager" | "Clarification Requested" | "Approved" | "Disbursed" | "Rejected";
  docType?: string;
  docName?: string;
  docUrl?: string;
  paymentProofUrl?: string;
  createdAt: string;
}

export default function EmployeeExpensesPage() {
  const { user } = useAuth();
  const { activeTenant } = useActiveTenant(user?.email);

  const [expenses, setExpenses] = useState<EmployeeExpense[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    title: "",
    category: "Travel & Logistics",
    amount: "",
    docType: "Quotation",
    docName: "",
    docUrl: "",
  });

  const formatNaira = (amt: number) =>
    new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(amt);

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "accounting/expenses");
      if (activeTenant?.slug) fd.append("tenantSlug", activeTenant.slug);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      if (res.ok) {
        const data = await res.json();
        const url = data.url || data.secure_url || data.data?.url || URL.createObjectURL(file);
        setForm((p) => ({ ...p, docName: file.name, docUrl: url }));
        return;
      }
    } catch {
      // Fallback to local object URL in offline dev
    } finally {
      setUploading(false);
    }
    setForm((p) => ({ ...p, docName: file.name, docUrl: URL.createObjectURL(file) }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(form.amount);
    if (isNaN(amt) || amt <= 0) return;

    setExpenses((prev) => [
      {
        id: `emp-exp-${Date.now()}`,
        title: form.title,
        category: form.category,
        amount: amt,
        status: "Pending Manager",
        docType: form.docName ? form.docType : undefined,
        docName: form.docName || undefined,
        docUrl: form.docUrl || undefined,
        createdAt: new Date().toISOString().slice(0, 10),
      },
      ...prev,
    ]);
    setShowModal(false);
    setForm({
      title: "",
      category: "Travel & Logistics",
      amount: "",
      docType: "Quotation",
      docName: "",
      docUrl: "",
    });
  };

  return (
    <BusinessShell
      title="My Expense Requests"
      subtitle="Submit expense requests with supporting documents, track approval status, and download payment proof."
    >
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col gap-6 text-[#1e293b]">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <div>
            <h2 className="text-lg font-black text-slate-800">My Requests ({expenses.length})</h2>
            <p className="text-xs text-slate-500 font-semibold">
              Attach a Quotation, Proforma Invoice, Supplier Invoice, or Receipt when submitting.
            </p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2.5 bg-[#1A56DB] hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 border-none cursor-pointer self-start sm:self-center"
          >
            <IconPlus className="w-4 h-4" />
            New Expense Request
          </button>
        </div>

        <div className="overflow-x-auto min-h-60 px-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                <th className="pb-3 px-2 min-w-[200px]">Request</th>
                <th className="pb-3 px-2 min-w-[130px]">Category</th>
                <th className="pb-3 px-2 min-w-[120px]">Amount</th>
                <th className="pb-3 px-2 min-w-[130px]">Evidence</th>
                <th className="pb-3 px-2 min-w-[130px]">Status</th>
                <th className="pb-3 px-2 text-right min-w-[140px]">Payment Proof</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
              {expenses.length > 0 ? (
                expenses.map((exp) => (
                  <tr key={exp.id}>
                    <td className="py-4 px-2">
                      <div className="font-bold text-slate-800">{exp.title}</div>
                      <div className="text-[10px] text-slate-400">{exp.createdAt}</div>
                    </td>
                    <td className="py-4 px-2 text-slate-600">{exp.category}</td>
                    <td className="py-4 px-2 font-bold">{formatNaira(exp.amount)}</td>
                    <td className="py-4 px-2">
                      {exp.docUrl ? (
                        <a
                          href={exp.docUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold no-underline"
                        >
                          {exp.docType}
                        </a>
                      ) : (
                        <span className="text-slate-400 text-[10px] italic">None</span>
                      )}
                    </td>
                    <td className="py-4 px-2">
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-extrabold uppercase">
                        {exp.status}
                      </span>
                    </td>
                    <td className="py-4 px-2 text-right">
                      {exp.paymentProofUrl ? (
                        <a
                          href={exp.paymentProofUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-700 font-bold no-underline"
                        >
                          <IconDownload className="w-3.5 h-3.5" />
                          Download
                        </a>
                      ) : (
                        <span className="text-[10px] text-slate-400">Pending AP</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                    You have not submitted any expense requests yet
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
              <h3 className="font-black text-slate-800 text-sm">Submit Expense Request</h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 font-bold border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Client Site Visit Fuel"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  >
                    <option value="Travel & Logistics">Travel & Logistics</option>
                    <option value="Fleet Operations">Fleet Operations</option>
                    <option value="Office Administration">Office Administration</option>
                    <option value="Petty Cash">Petty Cash</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Amount (NGN)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Evidence Type</label>
                  <select
                    value={form.docType}
                    onChange={(e) => setForm({ ...form, docType: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  >
                    <option value="Quotation">Quotation</option>
                    <option value="Proforma Invoice">Proforma Invoice</option>
                    <option value="Supplier Invoice">Supplier Invoice</option>
                    <option value="Receipt">Receipt</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Attachment</label>
                  <label className="w-full px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-dashed border-gray-300 rounded-xl font-bold text-slate-700 cursor-pointer flex items-center justify-center gap-1">
                    <IconUpload className="w-3.5 h-3.5" />
                    {uploading ? "Uploading..." : form.docName || "Upload"}
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileUpload(f);
                      }}
                    />
                  </label>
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
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </BusinessShell>
  );
}
