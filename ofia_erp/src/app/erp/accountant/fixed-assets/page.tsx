"use client";

import React, { useEffect, useState } from "react";
import { useFinance } from "../FinanceContext";
import { accountingFetch } from "@/lib/accounting-client";
import {
  IconPlus,
  IconSearch,
  IconBuildingBank,
  IconCalculator,
  IconSettings,
  IconAlertTriangle,
  IconTrash,
} from "@tabler/icons-react";

type DepreciationMethod = "Straight-Line" | "Reducing Balance";

interface AssetCategoryProfile {
  id: string;
  name: string;
  defaultUsefulLifeYears: number;
  defaultMethod: DepreciationMethod;
  capitalizationThreshold: number;
  assetCostAccount: string;
  accumDepreciationAccount: string;
  depreciationExpenseAccount: string;
  disposalGainLossAccount: string;
  clearingAccount: string;
}

interface FixedAsset {
  id: string;
  assetCode: string;
  name: string;
  categoryId: string;
  categoryName: string;
  inServiceDate: string;
  cost: number;
  salvageValue: number;
  usefulLifeYears: number;
  method: DepreciationMethod;
  accumulatedDepreciation: number;
  status: "Active" | "Disposed" | "Fully Depreciated";
}

const DEFAULT_PROFILES: AssetCategoryProfile[] = [
  {
    id: "cat-vehicles",
    name: "Motor Vehicles & Fleet",
    defaultUsefulLifeYears: 5,
    defaultMethod: "Straight-Line",
    capitalizationThreshold: 100000,
    assetCostAccount: "1510 - Fleet & Motor Vehicles",
    accumDepreciationAccount: "1515 - Accum. Depr. - Motor Vehicles",
    depreciationExpenseAccount: "6210 - Depreciation Expense",
    disposalGainLossAccount: "7100 - Gain/Loss on Asset Disposal",
    clearingAccount: "1505 - Fixed Asset Clearing / WIP",
  },
  {
    id: "cat-it",
    name: "IT & Computer Equipment",
    defaultUsefulLifeYears: 3,
    defaultMethod: "Straight-Line",
    capitalizationThreshold: 100000,
    assetCostAccount: "1520 - IT & Computer Equipment",
    accumDepreciationAccount: "1525 - Accum. Depr. - IT Equipment",
    depreciationExpenseAccount: "6210 - Depreciation Expense",
    disposalGainLossAccount: "7100 - Gain/Loss on Asset Disposal",
    clearingAccount: "1505 - Fixed Asset Clearing / WIP",
  },
  {
    id: "cat-furniture",
    name: "Furniture & Fittings",
    defaultUsefulLifeYears: 5,
    defaultMethod: "Straight-Line",
    capitalizationThreshold: 50000,
    assetCostAccount: "1530 - Furniture & Fittings",
    accumDepreciationAccount: "1535 - Accum. Depr. - Furniture",
    depreciationExpenseAccount: "6210 - Depreciation Expense",
    disposalGainLossAccount: "7100 - Gain/Loss on Asset Disposal",
    clearingAccount: "1505 - Fixed Asset Clearing / WIP",
  },
];

export default function FixedAssetsPage() {
  const { formatNaira, currentUser, createJournalEntry, bankAccounts, chartOfAccounts } = useFinance();

  const [activeTab, setActiveTab] = useState<"register" | "profiles">("register");
  const [profiles, setProfiles] = useState<AssetCategoryProfile[]>(DEFAULT_PROFILES);
  const [assets, setAssets] = useState<FixedAsset[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [depreciationMonth, setDepreciationMonth] = useState(
    new Date().toISOString().slice(0, 7)
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadFixedAssets = async () => {
    const res = await accountingFetch("/api/erp/accounting/fixed-assets").catch(() => null);
    if (res && res.ok) {
      const data = await res.json();
      if (Array.isArray(data.assets)) setAssets(data.assets);
      if (Array.isArray(data.profiles) && data.profiles.length > 0) {
        setProfiles(data.profiles);
      }
    }
  };

  useEffect(() => {
    loadFixedAssets();
  }, []);

  const defaultBankAcct = bankAccounts[0]?.chartAccount || "1000 - Cash and Bank";

  const [showAddModal, setShowAddModal] = useState(false);
  const [newAsset, setNewAsset] = useState({
    assetCode: "",
    name: "",
    categoryId: DEFAULT_PROFILES[0].id,
    inServiceDate: new Date().toISOString().slice(0, 10),
    cost: "",
    salvageValue: "0",
    usefulLifeYears: "5",
    method: "Straight-Line" as DepreciationMethod,
    postAcquisitionJournal: true,
    fundingAccount: defaultBankAcct,
  });

  const [disposeTarget, setDisposeTarget] = useState<FixedAsset | null>(null);
  const [disposalForm, setDisposalForm] = useState({
    disposalDate: new Date().toISOString().slice(0, 10),
    saleProceeds: "0",
    bankAccount: defaultBankAcct,
  });

  const selectedProfile =
    profiles.find((p) => p.id === newAsset.categoryId) || profiles[0];

  const isBelowThreshold =
    parseFloat(newAsset.cost || "0") > 0 &&
    parseFloat(newAsset.cost || "0") < selectedProfile.capitalizationThreshold;

  const filtered = assets.filter(
    (a) =>
      a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.assetCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.categoryName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalCost = assets.reduce((s, a) => s + (a.status === "Disposed" ? 0 : a.cost), 0);
  const totalDep = assets.reduce(
    (s, a) => s + (a.status === "Disposed" ? 0 : a.accumulatedDepreciation),
    0
  );

  const formatDMY = (iso: string) => {
    const [y, m, d] = iso.split("-");
    return d && m && y ? `${d}-${m}-${y}` : iso;
  };

  const handleAddAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    const costNum = parseFloat(newAsset.cost);
    const salvageNum = parseFloat(newAsset.salvageValue) || 0;
    const lifeNum = parseInt(newAsset.usefulLifeYears, 10) || selectedProfile.defaultUsefulLifeYears;
    if (isNaN(costNum) || costNum <= 0) return;

    const code = newAsset.assetCode || `FA-${String(assets.length + 1).padStart(3, "0")}`;
    const res = await accountingFetch("/api/erp/accounting/fixed-assets", {
      method: "POST",
      body: JSON.stringify({
        assetCode: code,
        name: newAsset.name,
        categoryId: selectedProfile.id,
        categoryName: selectedProfile.name,
        inServiceDate: newAsset.inServiceDate,
        cost: costNum,
        salvageValue: salvageNum,
        usefulLifeYears: lifeNum,
        method: newAsset.method,
        actorName: currentUser?.name || "Fixed Asset Register",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      alert(data.error || "Failed to register fixed asset.");
      return;
    }

    if (newAsset.postAcquisitionJournal) {
      await createJournalEntry({
        entryDate: newAsset.inServiceDate,
        reference: `Asset Capitalization: ${code} (${newAsset.name})`,
        description: `Fixed asset acquisition for ${newAsset.name}`,
        sourceModule: "Fixed Assets",
        sourceId: data.id,
        idempotencyKey: `fa-acq-${data.id}`,
        lines: [
          { accountName: selectedProfile.assetCostAccount, debit: costNum, credit: 0 },
          { accountName: newAsset.fundingAccount, debit: 0, credit: costNum },
        ],
      });
    }

    await loadFixedAssets();
    setStatusMessage(
      `Registered ${code} (${newAsset.name})${
        newAsset.postAcquisitionJournal
          ? " and queued capitalization journal for Chief Accountant approval."
          : "."
      }`
    );
    setShowAddModal(false);
    setNewAsset({
      assetCode: "",
      name: "",
      categoryId: profiles[0].id,
      inServiceDate: new Date().toISOString().slice(0, 10),
      cost: "",
      salvageValue: "0",
      usefulLifeYears: String(profiles[0].defaultUsefulLifeYears),
      method: profiles[0].defaultMethod,
      postAcquisitionJournal: true,
      fundingAccount: defaultBankAcct,
    });
  };

  const handleRunDepreciation = async () => {
    const activeAssets = assets.filter((a) => a.status === "Active");
    if (activeAssets.length === 0) {
      alert("No active assets available for depreciation.");
      return;
    }

    const journalLines: Array<{ accountName: string; description: string; debit: number; credit: number }> = [];
    const updates: Array<{ id: string; accumulatedDepreciation: number; status: string }> = [];
    let totalMonthlyDep = 0;

    assets.forEach((asset) => {
      if (asset.status !== "Active") return;
      const profile = profiles.find((p) => p.id === asset.categoryId) || profiles[0];
      const nbv = Math.max(0, asset.cost - asset.accumulatedDepreciation);
      const depreciableBase = Math.max(0, asset.cost - asset.salvageValue);

      let monthlyDep = 0;
      if (asset.method === "Straight-Line") {
        monthlyDep = depreciableBase / (asset.usefulLifeYears * 12);
      } else {
        monthlyDep = (nbv * (2 / asset.usefulLifeYears)) / 12;
      }

      const maxAllowed = Math.max(0, nbv - asset.salvageValue);
      monthlyDep = Math.min(monthlyDep, maxAllowed);
      monthlyDep = Math.round(monthlyDep * 100) / 100;

      if (monthlyDep <= 0) {
        updates.push({ id: asset.id, accumulatedDepreciation: asset.accumulatedDepreciation, status: "Fully Depreciated" });
        return;
      }

      totalMonthlyDep += monthlyDep;
      const nextAccum = Math.round((asset.accumulatedDepreciation + monthlyDep) * 100) / 100;
      const nextStatus =
        asset.cost - nextAccum <= asset.salvageValue + 0.01
          ? "Fully Depreciated"
          : "Active";

      updates.push({ id: asset.id, accumulatedDepreciation: nextAccum, status: nextStatus });
      journalLines.push(
        {
          accountName: profile.depreciationExpenseAccount,
          description: `Monthly Depr. (${depreciationMonth}) - ${asset.assetCode}`,
          debit: monthlyDep,
          credit: 0,
        },
        {
          accountName: profile.accumDepreciationAccount,
          description: `Monthly Depr. (${depreciationMonth}) - ${asset.assetCode}`,
          debit: 0,
          credit: monthlyDep,
        }
      );
    });

    if (journalLines.length === 0) {
      alert("All active assets are already fully depreciated.");
      return;
    }

    await accountingFetch("/api/erp/accounting/fixed-assets", {
      method: "PATCH",
      body: JSON.stringify({
        action: "depreciate",
        periodMonth: depreciationMonth,
        updates,
        actorName: currentUser?.name || "Depreciation Engine",
      }),
    });

    const jRes = await createJournalEntry({
      entryDate: `${depreciationMonth}-28`,
      reference: `Monthly Depreciation ${depreciationMonth}`,
      description: `Automated depreciation run for ${depreciationMonth}`,
      sourceModule: "Fixed Assets",
      idempotencyKey: `fa-dep-${depreciationMonth}`,
      lines: journalLines,
    });

    await loadFixedAssets();
    setStatusMessage(
      `Depreciation Engine posted ${formatNaira(totalMonthlyDep)} (${jRes.journalNumber || "Pending"}) for ${depreciationMonth} to Journal Entries (Pending Chief Accountant approval).`
    );
  };

  const handleConfirmDisposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disposeTarget) return;

    const profile = profiles.find((p) => p.id === disposeTarget.categoryId) || profiles[0];
    const proceeds = parseFloat(disposalForm.saleProceeds) || 0;
    const accumDep = disposeTarget.accumulatedDepreciation;
    const nbv = disposeTarget.cost - accumDep;
    const gainOrLoss = Math.round((proceeds - nbv) * 100) / 100;

    const lines: Array<{ accountName: string; description: string; debit: number; credit: number }> = [];

    if (accumDep > 0) {
      lines.push({
        accountName: profile.accumDepreciationAccount,
        description: `Disposal Accum. Depr. wipeout - ${disposeTarget.assetCode}`,
        debit: accumDep,
        credit: 0,
      });
    }
    if (proceeds > 0) {
      lines.push({
        accountName: disposalForm.bankAccount,
        description: `Disposal Proceeds - ${disposeTarget.assetCode}`,
        debit: proceeds,
        credit: 0,
      });
    }

    lines.push({
      accountName: profile.assetCostAccount,
      description: `Asset Cost Derecognition - ${disposeTarget.assetCode}`,
      debit: 0,
      credit: disposeTarget.cost,
    });

    if (Math.abs(gainOrLoss) > 0.009) {
      lines.push({
        accountName: profile.disposalGainLossAccount,
        description:
          gainOrLoss > 0
            ? `Gain on Disposal - ${disposeTarget.assetCode}`
            : `Loss on Disposal - ${disposeTarget.assetCode}`,
        debit: gainOrLoss < 0 ? Math.abs(gainOrLoss) : 0,
        credit: gainOrLoss > 0 ? gainOrLoss : 0,
      });
    }

    await accountingFetch("/api/erp/accounting/fixed-assets", {
      method: "PATCH",
      body: JSON.stringify({
        action: "dispose",
        id: disposeTarget.id,
        disposalDate: disposalForm.disposalDate,
        saleProceeds: proceeds,
        actorName: currentUser?.name || "Disposal Module",
      }),
    });

    const jRes = await createJournalEntry({
      entryDate: disposalForm.disposalDate,
      reference: `Asset Disposal ${disposeTarget.assetCode}`,
      description: `Disposal of ${disposeTarget.name}`,
      sourceModule: "Fixed Assets",
      sourceId: disposeTarget.id,
      idempotencyKey: `fa-disp-${disposeTarget.id}`,
      lines,
    });

    await loadFixedAssets();
    setStatusMessage(
      `Disposed ${disposeTarget.assetCode} and generated balanced disposal journal ${jRes.journalNumber || ""} (${
        gainOrLoss >= 0 ? `Gain ${formatNaira(gainOrLoss)}` : `Loss ${formatNaira(Math.abs(gainOrLoss))}`
      }).`
    );
    setDisposeTarget(null);
  };

  const updateProfileField = (
    id: string,
    field: keyof AssetCategoryProfile,
    value: string | number
  ) => {
    setProfiles((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4">
        <div>
          <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
            Fixed Assets Register & Depreciation Engine
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-1">
            Each asset class maps 4 GL accounts (Asset Cost, Accum. Depreciation, Depreciation Expense, Disposal Gain/Loss) for automated GL posting.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-gray-200 rounded-xl px-2.5 py-1.5">
            <input
              type="month"
              value={depreciationMonth}
              onChange={(e) => setDepreciationMonth(e.target.value)}
              className="text-xs font-bold bg-transparent outline-none text-slate-700"
            />
            <button
              type="button"
              onClick={handleRunDepreciation}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-lg text-xs inline-flex items-center gap-1.5 border-none cursor-pointer"
            >
              <IconCalculator className="w-3.5 h-3.5" />
              Run Depreciation
            </button>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2.5 bg-[#1A56DB] hover:bg-blue-700 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer border-none shadow-sm"
          >
            <IconPlus className="w-4 h-4" />
            Register Asset
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex justify-between items-center">
          <span>{statusMessage}</span>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-emerald-700 font-black bg-transparent border-none cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Sub-tabs: Register vs Category Profiles & CoA Links */}
      <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
        <button
          onClick={() => setActiveTab("register")}
          className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer border ${
            activeTab === "register"
              ? "bg-[#1A56DB] text-white border-[#1A56DB]"
              : "bg-white text-slate-600 border-gray-200 hover:bg-slate-50"
          }`}
        >
          Asset Register ({assets.length})
        </button>
        <button
          onClick={() => setActiveTab("profiles")}
          className={`px-4 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
            activeTab === "profiles"
              ? "bg-[#1A56DB] text-white border-[#1A56DB]"
              : "bg-white text-slate-600 border-gray-200 hover:bg-slate-50"
          }`}
        >
          <IconSettings className="w-3.5 h-3.5" />
          Category Profiles & 4 CoA Links ({profiles.length})
        </button>
      </div>

      {activeTab === "register" ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-slate-50 border border-gray-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Active Asset Cost</span>
              <p className="text-lg font-black text-slate-800 mt-1">{formatNaira(totalCost)}</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-gray-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Accumulated Depreciation</span>
              <p className="text-lg font-black text-amber-600 mt-1">{formatNaira(totalDep)}</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 border border-gray-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Net Book Value</span>
              <p className="text-lg font-black text-emerald-600 mt-1">{formatNaira(totalCost - totalDep)}</p>
            </div>
          </div>

          <div className="relative w-full sm:w-72">
            <input
              type="text"
              placeholder="Search asset code, name, category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:border-blue-500"
            />
            <IconSearch className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          </div>

          <div className="overflow-x-auto min-h-60 px-2">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                  <th className="pb-3 px-2 min-w-[90px]">Code</th>
                  <th className="pb-3 px-2 min-w-[170px]">Asset</th>
                  <th className="pb-3 px-2 min-w-[140px]">Category</th>
                  <th className="pb-3 px-2 min-w-[110px]">In-Service</th>
                  <th className="pb-3 px-2 min-w-[130px]">Method / Life</th>
                  <th className="pb-3 px-2 min-w-[110px]">Cost</th>
                  <th className="pb-3 px-2 min-w-[110px]">Accum. Depr.</th>
                  <th className="pb-3 px-2 min-w-[110px]">NBV</th>
                  <th className="pb-3 px-2 min-w-[100px]">Status</th>
                  <th className="pb-3 px-2 text-right min-w-[110px]">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
                {filtered.length > 0 ? (
                  filtered.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/50">
                      <td className="py-4 px-2 font-mono text-slate-500">{a.assetCode}</td>
                      <td className="py-4 px-2 font-bold text-slate-800">{a.name}</td>
                      <td className="py-4 px-2 text-slate-500">{a.categoryName}</td>
                      <td className="py-4 px-2 text-slate-500">{a.inServiceDate}</td>
                      <td className="py-4 px-2 text-slate-500">
                        {a.method} ({a.usefulLifeYears}y)
                      </td>
                      <td className="py-4 px-2 font-bold">{formatNaira(a.cost)}</td>
                      <td className="py-4 px-2 font-bold text-amber-700">{formatNaira(a.accumulatedDepreciation)}</td>
                      <td className="py-4 px-2 font-bold text-emerald-700">
                        {formatNaira(a.cost - a.accumulatedDepreciation)}
                      </td>
                      <td className="py-4 px-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border ${
                            a.status === "Active"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                              : a.status === "Disposed"
                              ? "bg-slate-100 text-slate-600 border-slate-200"
                              : "bg-blue-50 text-blue-700 border-blue-100"
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                      <td className="py-4 px-2 text-right">
                        {a.status === "Active" && (
                          <button
                            onClick={() => {
                              setDisposeTarget(a);
                              setDisposalForm({
                                disposalDate: new Date().toISOString().slice(0, 10),
                                saleProceeds: "0",
                                bankAccount: "1030 - Providus Bank",
                              });
                            }}
                            className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <IconTrash className="w-3 h-3" />
                            Dispose
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-xs text-slate-400 font-bold italic">
                      <IconBuildingBank className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                      No fixed assets registered yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-4">
          {profiles.map((p) => (
            <div key={p.id} className="p-5 rounded-2xl border border-gray-200 bg-slate-50/50 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-800">{p.name}</h3>
                  <p className="text-[11px] text-slate-500 font-semibold">
                    Default: {p.defaultMethod} · {p.defaultUsefulLifeYears} yrs · Capitalization Threshold:{" "}
                    {formatNaira(p.capitalizationThreshold)}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                    1. Asset Cost Account (Dr)
                  </label>
                  <input
                    type="text"
                    value={p.assetCostAccount}
                    onChange={(e) => updateProfileField(p.id, "assetCostAccount", e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                    2. Accumulated Depreciation (Cr)
                  </label>
                  <input
                    type="text"
                    value={p.accumDepreciationAccount}
                    onChange={(e) => updateProfileField(p.id, "accumDepreciationAccount", e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                    3. Depreciation Expense (Dr)
                  </label>
                  <input
                    type="text"
                    value={p.depreciationExpenseAccount}
                    onChange={(e) => updateProfileField(p.id, "depreciationExpenseAccount", e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                    4. Gain / Loss on Disposal
                  </label>
                  <input
                    type="text"
                    value={p.disposalGainLossAccount}
                    onChange={(e) => updateProfileField(p.id, "disposalGainLossAccount", e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                    WIP / Clearing Account (Optional)
                  </label>
                  <input
                    type="text"
                    value={p.clearingAccount}
                    onChange={(e) => updateProfileField(p.id, "clearingAccount", e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                    Capitalization Threshold (₦)
                  </label>
                  <input
                    type="number"
                    value={p.capitalizationThreshold}
                    onChange={(e) =>
                      updateProfileField(p.id, "capitalizationThreshold", parseFloat(e.target.value) || 0)
                    }
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Register Asset Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-lg w-full flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-black text-slate-800 text-md">Register Fixed Asset</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-700 font-extrabold text-sm border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleAddAsset} className="flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Asset Code</label>
                  <input
                    type="text"
                    placeholder="FA-001"
                    value={newAsset.assetCode}
                    onChange={(e) => setNewAsset({ ...newAsset, assetCode: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">In-Service Date</label>
                  <input
                    type="date"
                    required
                    value={newAsset.inServiceDate}
                    onChange={(e) => setNewAsset({ ...newAsset, inServiceDate: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Asset Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MacBook Pro 16 / Toyota Hiace"
                  value={newAsset.name}
                  onChange={(e) => setNewAsset({ ...newAsset, name: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Asset Category Profile (4 CoA Links)
                </label>
                <select
                  value={newAsset.categoryId}
                  onChange={(e) => {
                    const prof = profiles.find((p) => p.id === e.target.value) || profiles[0];
                    setNewAsset({
                      ...newAsset,
                      categoryId: prof.id,
                      usefulLifeYears: String(prof.defaultUsefulLifeYears),
                      method: prof.defaultMethod,
                    });
                  }}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.assetCostAccount})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Acquisition Cost (₦)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={newAsset.cost}
                    onChange={(e) => setNewAsset({ ...newAsset, cost: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Salvage Value (₦)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={newAsset.salvageValue}
                    onChange={(e) => setNewAsset({ ...newAsset, salvageValue: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
              </div>

              {isBelowThreshold && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-semibold flex items-start gap-2">
                  <IconAlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Purchase is below the {formatNaira(selectedProfile.capitalizationThreshold)} capitalization threshold for {selectedProfile.name}. Consider recording as an Operating Expense instead.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Depreciation Method</label>
                  <select
                    value={newAsset.method}
                    onChange={(e) =>
                      setNewAsset({ ...newAsset, method: e.target.value as DepreciationMethod })
                    }
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  >
                    <option value="Straight-Line">Straight-Line</option>
                    <option value="Reducing Balance">Reducing Balance</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Useful Life (Years)</label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={newAsset.usefulLifeYears}
                    onChange={(e) => setNewAsset({ ...newAsset, usefulLifeYears: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-gray-200 flex flex-col gap-2">
                <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newAsset.postAcquisitionJournal}
                    onChange={(e) =>
                      setNewAsset({ ...newAsset, postAcquisitionJournal: e.target.checked })
                    }
                    className="accent-blue-600"
                  />
                  Auto-generate Capitalization Journal (Dr. {selectedProfile.assetCostAccount})
                </label>
                {newAsset.postAcquisitionJournal && (
                  <select
                    value={newAsset.fundingAccount}
                    onChange={(e) => setNewAsset({ ...newAsset, fundingAccount: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl font-semibold outline-none"
                  >
                    <option value="1030 - Providus Bank">Credit: 1030 - Providus Bank</option>
                    <option value={selectedProfile.clearingAccount}>
                      Credit: {selectedProfile.clearingAccount}
                    </option>
                    {chartOfAccounts.slice(0, 5).map((acc) => (
                      <option key={acc.code} value={`${acc.code} - ${acc.name}`}>
                        Credit: {acc.code} - {acc.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-gray-200 text-slate-600 rounded-xl text-xs font-bold bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#1A56DB] text-white rounded-xl text-xs font-bold border-none cursor-pointer"
                >
                  Save Asset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dispose Asset Modal */}
      {disposeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-md w-full flex flex-col gap-4 text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-black text-slate-800 text-md">Dispose Asset: {disposeTarget.assetCode}</h3>
              <button
                onClick={() => setDisposeTarget(null)}
                className="text-slate-400 hover:text-slate-700 font-extrabold text-sm border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-gray-200 flex flex-col gap-1 font-semibold">
              <div>Original Cost: {formatNaira(disposeTarget.cost)}</div>
              <div>Accumulated Depreciation: {formatNaira(disposeTarget.accumulatedDepreciation)}</div>
              <div className="font-black text-slate-800">
                Net Book Value: {formatNaira(disposeTarget.cost - disposeTarget.accumulatedDepreciation)}
              </div>
            </div>
            <form onSubmit={handleConfirmDisposal} className="flex flex-col gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Disposal Date</label>
                <input
                  type="date"
                  required
                  value={disposalForm.disposalDate}
                  onChange={(e) => setDisposalForm({ ...disposalForm, disposalDate: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Sale Proceeds (₦ — enter 0 if scrapped)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={disposalForm.saleProceeds}
                  onChange={(e) => setDisposalForm({ ...disposalForm, saleProceeds: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                />
              </div>
              {parseFloat(disposalForm.saleProceeds || "0") > 0 && (
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                    Receiving Bank Account
                  </label>
                  <input
                    type="text"
                    value={disposalForm.bankAccount}
                    onChange={(e) => setDisposalForm({ ...disposalForm, bankAccount: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setDisposeTarget(null)}
                  className="px-4 py-2 border border-gray-200 text-slate-600 rounded-xl font-bold bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 text-white rounded-xl font-bold border-none cursor-pointer"
                >
                  Dispose & Post Journal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
