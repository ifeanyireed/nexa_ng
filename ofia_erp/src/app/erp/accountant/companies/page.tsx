"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useFinance, AccountingCompany } from "../FinanceContext";
import { accountingFetch } from "@/lib/accounting-client";
import {
  IconBuilding,
  IconPlus,
  IconEdit,
  IconCopy,
  IconArchive,
  IconRefresh,
  IconCheck,
  IconLayersSubtract,
} from "@tabler/icons-react";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

interface CompanyFormState {
  id?: string;
  code: string;
  name: string;
  legalName: string;
  rcNumber: string;
  tin: string;
  baseCurrency: string;
  fiscalYearStartMonth: number;
  coaMode: "shared" | "independent";
  cloneParentCoa: boolean;
  isParent: boolean;
  description: string;
}

const EMPTY_FORM: CompanyFormState = {
  code: "",
  name: "",
  legalName: "",
  rcNumber: "",
  tin: "",
  baseCurrency: "NGN",
  fiscalYearStartMonth: 1,
  coaMode: "shared",
  cloneParentCoa: true,
  isParent: false,
  description: "",
};

export default function CompaniesManagementPage() {
  const router = useRouter();
  const {
    currentUser,
    activeCompanyId,
    setActiveCompanyId,
    refreshCompanies,
  } = useFinance();

  const [companies, setCompanies] = useState<AccountingCompany[]>([]);
  const [primaryCompanyId, setPrimaryCompanyId] = useState<string>("");
  const [defaultCoaMode, setDefaultCoaMode] = useState<"shared" | "independent">("shared");
  const [legacyDefaultCount, setLegacyDefaultCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string>("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [showModal, setShowModal] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [form, setForm] = useState<CompanyFormState>(EMPTY_FORM);

  const loadCompanies = async () => {
    setLoading(true);
    try {
      const res = await accountingFetch("/api/erp/accounting/companies");
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setCompanies(Array.isArray(data.companies) ? data.companies : []);
        setPrimaryCompanyId(String(data.primaryCompanyId || ""));
        setDefaultCoaMode(data.defaultCoaMode === "independent" ? "independent" : "shared");
        setLegacyDefaultCount(Number(data.legacyDefaultCount || 0));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCompanies();
  }, []);

  const actorName = currentUser?.name || "Chief Accountant";

  const openCreateModal = () => {
    setIsEditing(false);
    setForm({
      ...EMPTY_FORM,
      coaMode: defaultCoaMode,
    });
    setShowModal(true);
  };

  const openEditModal = (c: AccountingCompany) => {
    setIsEditing(true);
    setForm({
      id: c.id,
      code: c.code,
      name: c.name,
      legalName: c.legalName || "",
      rcNumber: c.rcNumber || "",
      tin: c.tin || "",
      baseCurrency: c.baseCurrency || "NGN",
      fiscalYearStartMonth: Number(c.fiscalYearStartMonth || 1),
      coaMode: c.coaMode === "independent" ? "independent" : "shared",
      cloneParentCoa: true,
      isParent: Boolean(c.isParent),
      description: c.description || "",
    });
    setShowModal(true);
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction("save");
    setFeedback(null);
    try {
      const res = await accountingFetch("/api/erp/accounting/companies", {
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify({
          ...form,
          actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "Failed to save company" });
        return;
      }
      setShowModal(false);
      setFeedback({
        type: "success",
        text: isEditing
          ? `Updated ${form.code} - ${form.name}.`
          : `Created subsidiary ${form.code} - ${form.name}${
              data.clonedCoaCount ? ` (cloned ${data.clonedCoaCount} COA accounts)` : ""
            }.`,
      });
      await Promise.all([loadCompanies(), refreshCompanies()]);
    } finally {
      setBusyAction("");
    }
  };

  const handleSetGlobalCoaMode = async (mode: "shared" | "independent") => {
    setBusyAction(`policy-${mode}`);
    setFeedback(null);
    try {
      const res = await accountingFetch("/api/erp/accounting/companies", {
        method: "PUT",
        body: JSON.stringify({
          action: "set-global-coa-mode",
          coaMode: mode,
          cloneParentCoa: mode === "independent",
          actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "Failed to update COA policy" });
        return;
      }
      setFeedback({
        type: "success",
        text:
          mode === "shared"
            ? "All subsidiaries now share the Parent Chart of Accounts while keeping isolated ledgers."
            : `All subsidiaries now use Independent Charts of Accounts${
                data.totalCloned ? ` (${data.totalCloned} accounts cloned from Parent)` : ""
              }.`,
      });
      await Promise.all([loadCompanies(), refreshCompanies()]);
    } finally {
      setBusyAction("");
    }
  };

  const handleCloneCoa = async (targetCompany: AccountingCompany) => {
    setBusyAction(`clone-${targetCompany.id}`);
    setFeedback(null);
    try {
      const res = await accountingFetch("/api/erp/accounting/companies", {
        method: "POST",
        body: JSON.stringify({
          action: "clone-coa",
          sourceCompanyId: primaryCompanyId,
          targetCompanyId: targetCompany.id,
          actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "Failed to clone COA" });
        return;
      }
      setFeedback({
        type: "success",
        text: `Cloned ${data.clonedCount} accounts from Parent into ${targetCompany.name}.`,
      });
      await loadCompanies();
    } finally {
      setBusyAction("");
    }
  };

  const handleArchiveOrDelete = async (c: AccountingCompany) => {
    if (!confirm(`Archive or remove "${c.name}"? Entities with posted transactions are archived safely.`)) {
      return;
    }
    setBusyAction(`del-${c.id}`);
    setFeedback(null);
    try {
      const res = await accountingFetch(
        `/api/erp/accounting/companies?id=${encodeURIComponent(c.id)}&actorName=${encodeURIComponent(actorName)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "Failed to remove company" });
        return;
      }
      setFeedback({
        type: "success",
        text: data.archived
          ? `${c.name} was archived because it has financial history.`
          : `${c.name} was deleted.`,
      });
      if (activeCompanyId === c.id && primaryCompanyId) {
        setActiveCompanyId(primaryCompanyId);
      }
      await Promise.all([loadCompanies(), refreshCompanies()]);
    } finally {
      setBusyAction("");
    }
  };

  const handleMigrateDefaults = async () => {
    setBusyAction("migrate");
    setFeedback(null);
    try {
      const res = await accountingFetch("/api/erp/accounting/companies", {
        method: "POST",
        body: JSON.stringify({
          action: "migrate-defaults",
          targetCompanyId: primaryCompanyId,
          actorName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "Migration failed" });
        return;
      }
      const total = Number(data.migrated?.totalMigrated || 0);
      setFeedback({
        type: "success",
        text:
          total > 0
            ? `Migrated ${total} legacy 'default' records into the primary/parent company.`
            : "All records are already assigned to a company. Zero legacy 'default' records remain.",
      });
      await Promise.all([loadCompanies(), refreshCompanies()]);
    } finally {
      setBusyAction("");
    }
  };

  const activeCompanies = companies.filter((c) => c.status !== "Archived");
  const primaryCompany = companies.find((c) => c.isParent) || companies[0];
  const sharedCount = activeCompanies.filter((c) => !c.isParent && c.coaMode === "shared").length;
  const independentCount = activeCompanies.filter((c) => !c.isParent && c.coaMode === "independent").length;

  return (
    <div className="flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      {/* Header */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/60 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            Companies & Subsidiaries
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Manage legal entities, subsidiary books, configurable Chart of Accounts governance, and Consolidated Group reporting inside your isolated tenant database.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveCompanyId("consolidated");
              router.push("/erp/accountant/reporting/trial-balance");
            }}
            className="px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 border border-gray-200 text-slate-700 font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <IconLayersSubtract className="w-4 h-4" />
            Consolidated Reporting
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 bg-[#1A56DB] hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer border-none shadow-sm"
          >
            <IconPlus className="w-4 h-4" />
            Add Subsidiary
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-bold ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {legacyDefaultCount > 0 && (
        <div className="px-5 py-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-900 font-semibold">
            <span className="font-black">Legacy Records Detected:</span> {legacyDefaultCount} accounting records are still tagged <code className="px-1.5 py-0.5 bg-amber-100 rounded">default</code>. Move them into your primary/parent company ({primaryCompany?.name || "HQ"}).
          </div>
          <button
            type="button"
            disabled={busyAction === "migrate"}
            onClick={handleMigrateDefaults}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-extrabold cursor-pointer border-none shrink-0"
          >
            {busyAction === "migrate" ? "Migrating..." : "Migrate Legacy Records to Parent"}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Active Entities
          </div>
          <div className="text-2xl font-black text-slate-800 mt-1.5">
            {activeCompanies.length}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-1">
            {Math.max(0, activeCompanies.length - 1)} subsidiaries + 1 parent
          </div>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Primary / Parent Company
          </div>
          <div className="text-sm font-black text-slate-800 mt-2 truncate">
            {primaryCompany ? `[${primaryCompany.code}] ${primaryCompany.name}` : "—"}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-1">
            Base Currency: {primaryCompany?.baseCurrency || "NGN"}
          </div>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            COA Governance
          </div>
          <div className="text-sm font-black text-slate-800 mt-2">
            {sharedCount} Shared · {independentCount} Independent
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-1">
            Configurable per subsidiary or globally
          </div>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm flex flex-col justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Data Hygiene
            </div>
            <div className="text-sm font-black text-slate-800 mt-2">
              {legacyDefaultCount === 0 ? "All Records Mapped" : `${legacyDefaultCount} Unmapped`}
            </div>
          </div>
          <button
            type="button"
            disabled={busyAction === "migrate"}
            onClick={handleMigrateDefaults}
            className="mt-2 text-left text-[11px] font-extrabold text-blue-600 hover:text-blue-700 bg-transparent border-none p-0 cursor-pointer inline-flex items-center gap-1"
          >
            <IconRefresh className="w-3.5 h-3.5" />
            {busyAction === "migrate" ? "Syncing..." : "Re-verify 'default' migration"}
          </button>
        </div>
      </div>

      {/* Configurable COA Policy Panel */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/60 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="max-w-2xl">
          <h3 className="text-sm font-black text-slate-800">
            Chart of Accounts (COA) Architecture Policy
          </h3>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Choose whether subsidiaries share the Parent&apos;s Chart of Accounts or maintain independent Charts of Accounts. You can also override this per subsidiary. In both modes, journals, ledgers, bank accounts, budgets, invoices, and financial reports remain strictly isolated per subsidiary.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => handleSetGlobalCoaMode("shared")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
              defaultCoaMode === "shared"
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white text-slate-700 border-gray-200 hover:bg-slate-50"
            }`}
          >
            {busyAction === "policy-shared" ? "Applying..." : "Use Shared Group COA"}
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => handleSetGlobalCoaMode("independent")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
              defaultCoaMode === "independent"
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white text-slate-700 border-gray-200 hover:bg-slate-50"
            }`}
          >
            {busyAction === "policy-independent"
              ? "Applying..."
              : "Use Independent Subsidiary COAs"}
          </button>
        </div>
      </div>

      {/* Companies Table */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/60 overflow-x-auto">
        {loading ? (
          <div className="py-12 text-center text-xs font-bold text-slate-400">
            Loading companies & subsidiaries...
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                <th className="pb-3 min-w-[220px]">Entity</th>
                <th className="pb-3 min-w-[130px]">RC / TIN</th>
                <th className="pb-3 min-w-[110px]">Currency & FY</th>
                <th className="pb-3 min-w-[140px]">COA Mode</th>
                <th className="pb-3 min-w-[170px]">Records</th>
                <th className="pb-3 min-w-[90px]">Status</th>
                <th className="pb-3 text-right min-w-[220px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-semibold text-slate-700">
              {companies.map((c) => {
                const isSelected = activeCompanyId === c.id;
                return (
                  <tr key={c.id} className={isSelected ? "bg-blue-50/40" : "hover:bg-slate-50/50"}>
                    <td className="py-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
                          <IconBuilding className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-black text-slate-800 flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono">
                              {c.code}
                            </span>
                            <span>{c.name}</span>
                            {c.isParent && (
                              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[9px] font-black uppercase">
                                Parent
                              </span>
                            )}
                          </div>
                          {c.legalName && (
                            <div className="text-[11px] text-slate-400 mt-0.5">{c.legalName}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-4 text-[11px] text-slate-500">
                      <div>RC: {c.rcNumber || "—"}</div>
                      <div>TIN: {c.tin || "—"}</div>
                    </td>
                    <td className="py-4 text-[11px]">
                      <div className="font-black text-slate-800">{c.baseCurrency}</div>
                      <div className="text-slate-400">
                        FY starts {MONTHS[(c.fiscalYearStartMonth || 1) - 1] || "January"}
                      </div>
                    </td>
                    <td className="py-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border ${
                          c.isParent || c.coaMode === "independent"
                            ? "bg-indigo-50 text-indigo-700 border-indigo-100"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {c.isParent
                          ? "Parent Group COA"
                          : c.coaMode === "independent"
                          ? "Independent COA"
                          : "Shared Group COA"}
                      </span>
                    </td>
                    <td className="py-4 text-[11px] text-slate-500">
                      <div>
                        {c.counts?.journals || 0} journals · {c.counts?.coa || 0} COA
                      </div>
                      <div>
                        {c.counts?.invoices || 0} inv · {c.counts?.expenses || 0} exp ·{" "}
                        {c.counts?.banks || 0} banks
                      </div>
                    </td>
                    <td className="py-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          c.status === "Archived"
                            ? "bg-slate-100 text-slate-500"
                            : "bg-emerald-50 text-emerald-700 border border-emerald-100"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {c.status !== "Archived" && (
                          <button
                            type="button"
                            onClick={() => setActiveCompanyId(c.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border cursor-pointer inline-flex items-center gap-1 ${
                              isSelected
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-white text-slate-700 border-gray-200 hover:bg-slate-50"
                            }`}
                          >
                            {isSelected && <IconCheck className="w-3 h-3" />}
                            {isSelected ? "Active" : "Open Books"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          title="Edit entity"
                          className="p-1.5 rounded-lg bg-white hover:bg-slate-50 border border-gray-200 text-slate-600 cursor-pointer"
                        >
                          <IconEdit className="w-3.5 h-3.5" />
                        </button>
                        {!c.isParent && c.coaMode === "independent" && (
                          <button
                            type="button"
                            disabled={busyAction === `clone-${c.id}`}
                            onClick={() => handleCloneCoa(c)}
                            title="Clone missing accounts from Parent COA"
                            className="p-1.5 rounded-lg bg-white hover:bg-slate-50 border border-gray-200 text-blue-600 cursor-pointer"
                          >
                            <IconCopy className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!c.isParent && (
                          <button
                            type="button"
                            disabled={busyAction === `del-${c.id}`}
                            onClick={() => handleArchiveOrDelete(c)}
                            title="Archive or remove subsidiary"
                            className="p-1.5 rounded-lg bg-white hover:bg-red-50 border border-gray-200 text-red-600 cursor-pointer"
                          >
                            <IconArchive className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Create / Edit Subsidiary Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-gray-100 flex flex-col overflow-hidden">
            <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-slate-50/50">
              <div>
                <h3 className="font-black text-slate-800 text-sm">
                  {isEditing ? "Edit Company / Subsidiary" : "Add New Subsidiary"}
                </h3>
                <p className="text-[11px] text-slate-500 font-semibold mt-0.5">
                  Configure legal profile, reporting currency, and Chart of Accounts mode.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 font-extrabold text-sm border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCompany} className="p-6 flex flex-col gap-3.5 text-left">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">
                    Entity Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. LOG"
                    value={form.code}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))
                    }
                    className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl font-bold outline-none focus:border-blue-500"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">
                    Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. New Era Logistics Ltd"
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                    className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl font-bold outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase">
                  Registered Legal Name
                </label>
                <input
                  type="text"
                  placeholder="Full CAC registered name"
                  value={form.legalName}
                  onChange={(e) => setForm((prev) => ({ ...prev, legalName: e.target.value }))}
                  className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl font-semibold outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">
                    RC / Registration No.
                  </label>
                  <input
                    type="text"
                    placeholder="RC-123456"
                    value={form.rcNumber}
                    onChange={(e) => setForm((prev) => ({ ...prev, rcNumber: e.target.value }))}
                    className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl font-semibold outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">
                    Tax ID (TIN)
                  </label>
                  <input
                    type="text"
                    placeholder="FIRS TIN"
                    value={form.tin}
                    onChange={(e) => setForm((prev) => ({ ...prev, tin: e.target.value }))}
                    className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl font-semibold outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">
                    Base Currency
                  </label>
                  <select
                    value={form.baseCurrency}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, baseCurrency: e.target.value }))
                    }
                    className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl font-bold outline-none focus:border-blue-500"
                  >
                    <option value="NGN">NGN (Nigerian Naira)</option>
                    <option value="USD">USD (US Dollar)</option>
                    <option value="GBP">GBP (British Pound)</option>
                    <option value="EUR">EUR (Euro)</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">
                    Fiscal Year Starts
                  </label>
                  <select
                    value={form.fiscalYearStartMonth}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        fiscalYearStartMonth: Number(e.target.value),
                      }))
                    }
                    className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl font-bold outline-none focus:border-blue-500"
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!form.isParent && (
                <div className="flex flex-col gap-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
                  <label className="text-[10px] font-bold text-slate-500 uppercase">
                    Chart of Accounts Mode
                  </label>
                  <select
                    value={form.coaMode}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        coaMode: e.target.value as "shared" | "independent",
                      }))
                    }
                    className="px-3 py-2 bg-white border border-gray-200 text-xs rounded-xl font-bold outline-none focus:border-blue-500"
                  >
                    <option value="shared">
                      Shared Group COA (Inherit Parent COA, Isolated Books)
                    </option>
                    <option value="independent">
                      Independent Subsidiary COA (Own Account Codes)
                    </option>
                  </select>
                  {form.coaMode === "independent" && (
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer mt-1">
                      <input
                        type="checkbox"
                        checked={form.cloneParentCoa}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, cloneParentCoa: e.target.checked }))
                        }
                      />
                      Clone Parent Chart of Accounts as starting template (if empty)
                    </label>
                  )}
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isParent}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, isParent: e.target.checked }))
                  }
                />
                Set as Primary / Parent Company
              </label>

              <div className="flex justify-end gap-2 mt-2 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-200 text-slate-600 rounded-xl text-xs font-bold bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === "save"}
                  className="px-4 py-2 bg-[#1A56DB] hover:bg-blue-700 text-white rounded-xl text-xs font-extrabold border-none cursor-pointer"
                >
                  {busyAction === "save"
                    ? "Saving..."
                    : isEditing
                    ? "Save Changes"
                    : "Create Subsidiary"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
