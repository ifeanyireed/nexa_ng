"use client";

import React, { useEffect, useState } from "react";
import { useFinance } from "../FinanceContext";
import { accountingFetch } from "@/lib/accounting-client";
import { IconShieldCheck, IconPlus, IconBan } from "@tabler/icons-react";

interface AuditorGrant {
  id: string;
  auditorName: string;
  firmName: string;
  email: string;
  companyScope: string;
  periodWindow: string;
  expiresAt: string;
  status: "Active" | "Revoked" | "Expired";
}

export default function ExternalAuditPage() {
  const { currentUser, companies, activeCompany } = useFinance();
  const [grants, setGrants] = useState<AuditorGrant[]>([]);
  const [showGrantModal, setShowGrantModal] = useState(false);
  const [newGrant, setNewGrant] = useState({
    auditorName: "",
    firmName: "",
    email: "",
    companyScope: activeCompany ? `${activeCompany.code} - ${activeCompany.name}` : "Selected Company Only",
    periodWindow: "FY 2026",
    expiresAt: "",
  });

  const loadGrants = async () => {
    const res = await accountingFetch("/api/erp/accounting/external-audit").catch(() => null);
    if (res && res.ok) {
      const data = await res.json();
      if (Array.isArray(data.grants)) setGrants(data.grants);
    }
  };

  useEffect(() => {
    loadGrants();
  }, []);

  const handleCreateGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await accountingFetch("/api/erp/accounting/external-audit", {
      method: "POST",
      body: JSON.stringify({
        ...newGrant,
        actorName: currentUser?.name || "Chief Accountant",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      alert(data.error || "Failed to grant auditor access");
      return;
    }
    await loadGrants();
    setShowGrantModal(false);
    setNewGrant({
      auditorName: "",
      firmName: "",
      email: "",
      companyScope: activeCompany ? `${activeCompany.code} - ${activeCompany.name}` : "Selected Company Only",
      periodWindow: "FY 2026",
      expiresAt: "",
    });
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            External Audit Access (Read-Only)
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Grant time-limited, company-scoped, read-only access to reports, ledgers, journals, and source evidence.
          </p>
        </div>
        <button
          onClick={() => setShowGrantModal(true)}
          className="px-4 py-2.5 bg-[#1A56DB] hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer border-none shadow-sm self-start sm:self-center"
        >
          <IconPlus className="w-4 h-4" />
          Grant Auditor Access
        </button>
      </div>

      <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100 text-xs text-blue-900 font-semibold flex items-start gap-2.5">
        <IconShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <span>
          External auditors cannot create, edit, approve, post, pay, delete, or reopen accounting periods. All auditor views and exports are logged in the audit trail.
        </span>
      </div>

      <div className="overflow-x-auto min-h-60 px-2">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <th className="pb-3 min-w-[180px]">Auditor / Firm</th>
              <th className="pb-3 min-w-[160px]">Company Scope</th>
              <th className="pb-3 min-w-[130px]">Period Window</th>
              <th className="pb-3 min-w-[110px]">Expires</th>
              <th className="pb-3 min-w-[100px]">Status</th>
              <th className="pb-3 text-right min-w-[120px]">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
            {grants.length > 0 ? (
              grants.map((g) => (
                <tr key={g.id} className="hover:bg-slate-50/50">
                  <td className="py-4">
                    <div className="font-bold text-slate-800">{g.auditorName}</div>
                    <div className="text-[11px] text-slate-400">
                      {g.firmName} · {g.email}
                    </div>
                  </td>
                  <td className="py-4 text-slate-600">{g.companyScope}</td>
                  <td className="py-4 text-slate-600">{g.periodWindow}</td>
                  <td className="py-4 text-slate-600">{g.expiresAt}</td>
                  <td className="py-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                        g.status === "Active"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                          : "bg-red-50 text-red-700 border-red-100"
                      }`}
                    >
                      {g.status}
                    </span>
                  </td>
                  <td className="py-4 text-right">
                    {g.status === "Active" && (
                      <button
                        onClick={async () => {
                          await accountingFetch("/api/erp/accounting/external-audit", {
                            method: "PATCH",
                            body: JSON.stringify({
                              id: g.id,
                              actorName: currentUser?.name || "Chief Accountant",
                            }),
                          });
                          await loadGrants();
                        }}
                        className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <IconBan className="w-3.5 h-3.5" />
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                  No external auditor grants active
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showGrantModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-md w-full flex flex-col gap-4">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-black text-slate-800 text-md">Grant Read-Only Auditor Access</h3>
              <button
                onClick={() => setShowGrantModal(false)}
                className="text-slate-400 hover:text-slate-700 font-extrabold text-sm border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateGrant} className="flex flex-col gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Auditor Name</label>
                <input
                  type="text"
                  required
                  value={newGrant.auditorName}
                  onChange={(e) => setNewGrant({ ...newGrant, auditorName: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Audit Firm</label>
                  <input
                    type="text"
                    required
                    value={newGrant.firmName}
                    onChange={(e) => setNewGrant({ ...newGrant, firmName: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Auditor Email</label>
                  <input
                    type="email"
                    required
                    value={newGrant.email}
                    onChange={(e) => setNewGrant({ ...newGrant, email: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Company Scope</label>
                  <select
                    value={newGrant.companyScope}
                    onChange={(e) => setNewGrant({ ...newGrant, companyScope: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none"
                  >
                    {companies
                      .filter((c) => c.status !== "Archived")
                      .map((c) => {
                        const label = `${c.code} - ${c.name}`;
                        return (
                          <option key={c.id} value={label}>
                            {label}
                          </option>
                        );
                      })}
                    <option value="Consolidated Group (All Subsidiaries)">
                      Consolidated Group (All Subsidiaries)
                    </option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Period Window</label>
                  <input
                    type="text"
                    required
                    value={newGrant.periodWindow}
                    onChange={(e) => setNewGrant({ ...newGrant, periodWindow: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Expiry Date</label>
                <input
                  type="date"
                  required
                  value={newGrant.expiresAt}
                  onChange={(e) => setNewGrant({ ...newGrant, expiresAt: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowGrantModal(false)}
                  className="px-4 py-2 border border-gray-200 text-slate-600 rounded-xl text-xs font-bold bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#1A56DB] text-white rounded-xl text-xs font-bold border-none cursor-pointer"
                >
                  Create Grant
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
