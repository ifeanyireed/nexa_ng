"use client";

import React, { useMemo, useState } from "react";
import { useFinance, JournalEntryLine } from "../FinanceContext";
import {
  IconPlus,
  IconCheck,
  IconUpload,
  IconAlertTriangle,
  IconLock,
  IconArrowsExchange,
} from "@tabler/icons-react";

type MatchState = "Unmatched" | "Matched" | "Partially Matched" | "Duplicate" | "Disputed";
type AdjustmentKind =
  | "Bank Charges"
  | "EMTL / Stamp Duty"
  | "Interest Earned"
  | "Direct Customer / POS";

interface StatementLine {
  id: string;
  date: string;
  description: string;
  reference: string;
  amount: number; // positive = deposit/credit on bank statement, negative = withdrawal/debit
  matchState: MatchState;
  linkedJournalId?: string;
}

export default function AccountantReconcile() {
  const {
    reconciliations,
    journalEntries,
    setJournalEntries,
    currentUser,
    formatNaira,
    setShowReconcileModal,
    handleResolveReconciliation,
  } = useFinance();

  const [selectedBankAccount, setSelectedBankAccount] = useState("1030 - Providus Bank");
  const [statementLines, setStatementLines] = useState<StatementLine[]>([]);
  const [timingFlags, setTimingFlags] = useState<Record<string, "Deposit in Transit" | "Outstanding Transfer">>({});
  const [showAddStmtModal, setShowAddStmtModal] = useState(false);
  const [stmtForm, setStmtForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    description: "",
    reference: "",
    direction: "Debit" as "Credit" | "Debit",
    amount: "",
  });
  const [adjustTarget, setAdjustTarget] = useState<StatementLine | null>(null);
  const [adjustKind, setAdjustKind] = useState<AdjustmentKind>("Bank Charges");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Posted GL entries for the selected bank account
  const glBankEntries = useMemo(() => {
    return journalEntries.filter(
      (j) =>
        (j.status || "Posted") === "Posted" &&
        j.accountName.toLowerCase().includes(selectedBankAccount.split(" - ")[0].toLowerCase())
    );
  }, [journalEntries, selectedBankAccount]);

  const glBookBalance = useMemo(() => {
    return glBankEntries.reduce((sum, j) => sum + (j.debit || 0) - (j.credit || 0), 0);
  }, [glBankEntries]);

  const statementNetTotal = useMemo(() => {
    return statementLines.reduce((sum, l) => sum + l.amount, 0);
  }, [statementLines]);

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const rows = text
      .split(/\r?\n/)
      .map((r) => r.trim())
      .filter(Boolean);

    const existingKeys = new Set(
      statementLines.map((s) => `${s.date}|${s.reference}|${s.amount}`)
    );

    const imported: StatementLine[] = [];
    let skippedDupes = 0;

    rows.forEach((row, idx) => {
      if (idx === 0 && row.toLowerCase().includes("date")) return;
      const parts = row.split(",").map((p) => p.trim());
      if (parts.length < 3) return;
      const [date, description, amountStr, ref] = parts;
      const amt = parseFloat(amountStr);
      if (isNaN(amt)) return;
      const key = `${date}|${ref || description}|${amt}`;
      if (existingKeys.has(key)) {
        skippedDupes++;
        return;
      }
      existingKeys.add(key);
      imported.push({
        id: `stmt-${Date.now()}-${idx}`,
        date,
        description,
        reference: ref || `STMT-${idx + 1}`,
        amount: amt,
        matchState: "Unmatched",
      });
    });

    setStatementLines((prev) => [...imported, ...prev]);
    setStatusMessage(
      `Imported ${imported.length} statement lines${
        skippedDupes > 0 ? ` (${skippedDupes} duplicate lines skipped)` : ""
      }.`
    );
    e.target.value = "";
  };

  const handleAddStatementLine = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(stmtForm.amount);
    if (isNaN(amt) || amt <= 0) return;
    const signedAmt = stmtForm.direction === "Credit" ? amt : -amt;
    const isDupe = statementLines.some(
      (s) =>
        s.date === stmtForm.date &&
        s.reference === stmtForm.reference &&
        s.amount === signedAmt
    );

    setStatementLines((prev) => [
      {
        id: `stmt-${Date.now()}`,
        date: stmtForm.date,
        description: stmtForm.description,
        reference: stmtForm.reference || `REF-${Date.now().toString().slice(-4)}`,
        amount: signedAmt,
        matchState: isDupe ? "Duplicate" : "Unmatched",
      },
      ...prev,
    ]);
    setShowAddStmtModal(false);
    setStmtForm({
      date: new Date().toISOString().slice(0, 10),
      description: "",
      reference: "",
      direction: "Debit",
      amount: "",
    });
  };

  const handlePostAdjustingJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;

    const absAmt = Math.abs(adjustTarget.amount);
    const jrnId = `JRN-REC-${Date.now().toString().slice(-4)}`;
    const [y, m, d] = adjustTarget.date.split("-");
    const dateDMY = d && m && y ? `${d}-${m}-${y}` : adjustTarget.date;
    const maker = currentUser?.name || "Bank Reconciliation";

    let lines: JournalEntryLine[] = [];
    if (adjustKind === "Bank Charges" || adjustKind === "EMTL / Stamp Duty") {
      const expAcct =
        adjustKind === "Bank Charges"
          ? "6310 - Bank Charges & Maintenance"
          : "6320 - EMTL / Stamp Duty & Levies";
      lines = [
        {
          id: jrnId,
          date: dateDMY,
          accountName: expAcct,
          reference: `${adjustKind}: ${adjustTarget.description} (${adjustTarget.reference})`,
          debit: absAmt,
          credit: 0,
          status: "Pending Approval",
          preparedBy: maker,
        },
        {
          id: jrnId,
          date: dateDMY,
          accountName: selectedBankAccount,
          reference: `${adjustKind}: ${adjustTarget.description} (${adjustTarget.reference})`,
          debit: 0,
          credit: absAmt,
          status: "Pending Approval",
          preparedBy: maker,
        },
      ];
    } else {
      const creditAcct =
        adjustKind === "Interest Earned"
          ? "4200 - Interest Income"
          : "1100 - Accounts Receivable";
      lines = [
        {
          id: jrnId,
          date: dateDMY,
          accountName: selectedBankAccount,
          reference: `${adjustKind}: ${adjustTarget.description} (${adjustTarget.reference})`,
          debit: absAmt,
          credit: 0,
          status: "Pending Approval",
          preparedBy: maker,
        },
        {
          id: jrnId,
          date: dateDMY,
          accountName: creditAcct,
          reference: `${adjustKind}: ${adjustTarget.description} (${adjustTarget.reference})`,
          debit: 0,
          credit: absAmt,
          status: "Pending Approval",
          preparedBy: maker,
        },
      ];
    }

    setJournalEntries((prev) => [...lines, ...prev]);
    setStatementLines((prev) =>
      prev.map((s) =>
        s.id === adjustTarget.id
          ? { ...s, matchState: "Matched", linkedJournalId: jrnId }
          : s
      )
    );
    setStatusMessage(
      `Generated adjusting journal ${jrnId} (${adjustKind}) for ${formatNaira(absAmt)} — queued for Chief Accountant approval.`
    );
    setAdjustTarget(null);
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
      {/* Top Workspace Card */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6">
        <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4">
          <div>
            <h2 className="text-[20px] font-black text-slate-800 tracking-tight">
              Bank Reconciliation
            </h2>
            <p className="text-xs text-slate-500 font-semibold mt-1">
              Verify GL Bank/Cash balances against external bank statements, flag timing differences, and post adjusting journals for unrecorded bank activity.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <label className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-gray-200 text-slate-700 font-bold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer">
              <IconUpload className="w-4 h-4 text-blue-600" />
              Import Statement (CSV)
              <input type="file" accept=".csv" onChange={handleImportCsv} className="hidden" />
            </label>
            <button
              onClick={() => setShowAddStmtModal(true)}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5 border-none cursor-pointer"
            >
              <IconPlus className="w-4 h-4" />
              Add Statement Line
            </button>
            <button
              onClick={() => setShowReconcileModal(true)}
              className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer border-none shadow-sm"
            >
              <IconPlus className="w-4 h-4" />
              New Reconciliation Run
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

        {/* Bank Account Selector & Side-by-Side Totals */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
              GL Bank / Cash Account
            </label>
            <select
              value={selectedBankAccount}
              onChange={(e) => setSelectedBankAccount(e.target.value)}
              className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-800 outline-none"
            >
              <option value="1030 - Providus Bank">1030 - Providus Bank</option>
              <option value="1050 - Globus Bank">1050 - Globus Bank</option>
              <option value="1010 - GT Bank">1010 - GT Bank</option>
              <option value="1000 - Cash and Bank">1000 - Cash and Bank</option>
            </select>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-gray-100">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">GL Book Balance</span>
            <span className="text-base font-black text-slate-800">{formatNaira(glBookBalance)}</span>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-gray-100">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Statement Net</span>
            <span className="text-base font-black text-blue-700">{formatNaira(statementNetTotal)}</span>
          </div>
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-gray-100">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Variance</span>
            <span
              className={`text-base font-black ${
                Math.abs(glBookBalance - statementNetTotal) < 0.01
                  ? "text-emerald-600"
                  : "text-amber-600"
              }`}
            >
              {formatNaira(glBookBalance - statementNetTotal)}
            </span>
          </div>
        </div>

        {/* Side-by-Side Comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Bank Statement Lines */}
          <div className="border border-gray-200 rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                1. External Bank Statement Lines ({statementLines.length})
              </h3>
            </div>
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] font-bold text-slate-400 uppercase">
                    <th className="py-2 pr-2">Date / Ref</th>
                    <th className="py-2 px-2">Description</th>
                    <th className="py-2 px-2 text-right">Amount</th>
                    <th className="py-2 px-2">State</th>
                    <th className="py-2 pl-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 font-semibold">
                  {statementLines.length > 0 ? (
                    statementLines.map((line) => (
                      <tr key={line.id}>
                        <td className="py-2.5 pr-2">
                          <div className="text-slate-700">{line.date}</div>
                          <div className="text-[10px] font-mono text-slate-400">{line.reference}</div>
                        </td>
                        <td className="py-2.5 px-2 text-slate-700">{line.description}</td>
                        <td
                          className={`py-2.5 px-2 text-right font-mono font-bold ${
                            line.amount >= 0 ? "text-emerald-700" : "text-red-600"
                          }`}
                        >
                          {formatNaira(line.amount)}
                        </td>
                        <td className="py-2.5 px-2">
                          <select
                            value={line.matchState}
                            onChange={(e) =>
                              setStatementLines((prev) =>
                                prev.map((s) =>
                                  s.id === line.id ? { ...s, matchState: e.target.value as MatchState } : s
                                )
                              )
                            }
                            className="px-2 py-1 border border-gray-200 rounded-lg text-[10px] font-bold bg-white outline-none"
                          >
                            <option value="Unmatched">Unmatched</option>
                            <option value="Matched">Matched</option>
                            <option value="Partially Matched">Partially Matched</option>
                            <option value="Duplicate">Duplicate</option>
                            <option value="Disputed">Disputed</option>
                          </select>
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          {line.matchState === "Unmatched" ? (
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustTarget(line);
                                setAdjustKind(line.amount < 0 ? "Bank Charges" : "Direct Customer / POS");
                              }}
                              className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border border-blue-200 cursor-pointer"
                              title="Post Adjusting Journal Entry"
                            >
                              <IconArrowsExchange className="w-3 h-3" />
                              Adjust GL
                            </button>
                          ) : line.linkedJournalId ? (
                            <span className="text-[10px] font-mono text-emerald-700">{line.linkedJournalId}</span>
                          ) : null}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400 italic">
                        Import a CSV bank statement or add statement lines to reconcile.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: GL Bank Account Entries & Timing Differences */}
          <div className="border border-gray-200 rounded-2xl p-4 flex flex-col gap-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
              2. GL Book Entries for {selectedBankAccount} ({glBankEntries.length})
            </h3>
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] font-bold text-slate-400 uppercase">
                    <th className="py-2 pr-2">Journal / Date</th>
                    <th className="py-2 px-2">Reference</th>
                    <th className="py-2 px-2 text-right">Amount</th>
                    <th className="py-2 pl-2 text-right">Timing Difference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 font-semibold">
                  {glBankEntries.length > 0 ? (
                    glBankEntries.map((entry, idx) => {
                      const net = (entry.debit || 0) - (entry.credit || 0);
                      const key = `${entry.id}-${idx}`;
                      return (
                        <tr key={key}>
                          <td className="py-2.5 pr-2">
                            <div className="font-mono font-bold text-slate-800">{entry.id}</div>
                            <div className="text-[10px] text-slate-400">{entry.date}</div>
                          </td>
                          <td className="py-2.5 px-2 text-slate-600">{entry.reference}</td>
                          <td
                            className={`py-2.5 px-2 text-right font-mono font-bold ${
                              net >= 0 ? "text-emerald-700" : "text-red-600"
                            }`}
                          >
                            {formatNaira(net)}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <select
                              value={timingFlags[key] || ""}
                              onChange={(e) => {
                                const val = e.target.value as "Deposit in Transit" | "Outstanding Transfer" | "";
                                setTimingFlags((prev) => {
                                  const next = { ...prev };
                                  if (!val) delete next[key];
                                  else next[key] = val;
                                  return next;
                                });
                              }}
                              className="px-2 py-1 border border-gray-200 rounded-lg text-[10px] font-bold bg-white outline-none"
                            >
                              <option value="">Cleared</option>
                              <option value="Deposit in Transit">Deposit in Transit</option>
                              <option value="Outstanding Transfer">Outstanding Transfer</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-400 italic">
                        No posted GL entries for {selectedBankAccount}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Reconciliation Runs Log */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-4">
        <h3 className="text-sm font-black text-slate-800">Reconciliation Runs & Audit Lock</h3>
        <div className="overflow-x-auto min-h-40 px-2">
          <table className="w-full text-left border-collapse select-none">
            <thead>
              <tr className="border-b border-gray-100 text-slate-455 text-[11px] font-bold uppercase tracking-wider">
                <th className="pb-3 min-w-[200px]">Reconciled Item</th>
                <th className="pb-3 min-w-[130px]">Expected (System)</th>
                <th className="pb-3 min-w-[130px]">Actual (Bank)</th>
                <th className="pb-3 min-w-[130px]">Discrepancy</th>
                <th className="pb-3 min-w-[100px]">Status</th>
                <th className="pb-3 text-right w-32">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {reconciliations.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50/50 transition-colors text-xs font-semibold text-slate-700">
                  <td className="py-4">
                    <p className="font-bold text-slate-800 text-xs">{rec.title}</p>
                    <p className="text-[10px] text-slate-450 mt-0.5">
                      Period: {rec.periodStart} to {rec.periodEnd} • Prepared by {rec.preparedBy}
                    </p>
                    {rec.notes && <p className="text-[10px] text-amber-700 italic mt-0.5">Notes: {rec.notes}</p>}
                  </td>
                  <td className="py-4 text-slate-600">{formatNaira(rec.expectedAmount)}</td>
                  <td className="py-4 text-slate-600">{formatNaira(rec.actualAmount)}</td>
                  <td className={`py-4 font-extrabold ${rec.discrepancy === 0 ? "text-emerald-600" : "text-red-500"}`}>
                    {formatNaira(rec.discrepancy)}
                  </td>
                  <td className="py-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-extrabold border uppercase inline-flex items-center gap-1 ${
                        rec.status === "Resolved"
                          ? "bg-emerald-50 border-emerald-100 text-emerald-700"
                          : "bg-red-50 border-red-100 text-red-700"
                      }`}
                    >
                      {rec.status === "Resolved" ? <IconLock className="w-3 h-3" /> : <IconAlertTriangle className="w-3 h-3" />}
                      {rec.status}
                    </span>
                  </td>
                  <td className="py-4 text-right">
                    {rec.status !== "Resolved" ? (
                      <button
                        onClick={() => handleResolveReconciliation(rec.id)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-[10px] cursor-pointer border-none shadow-sm"
                      >
                        Lock & Resolve
                      </button>
                    ) : (
                      <span className="text-[10px] text-emerald-700 font-bold inline-flex items-center gap-1">
                        <IconCheck className="w-3.5 h-3.5 stroke-[3]" />
                        Locked
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Statement Line Modal */}
      {showAddStmtModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-md w-full flex flex-col gap-4 text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-black text-slate-800 text-sm">Add Bank Statement Line</h3>
              <button
                onClick={() => setShowAddStmtModal(false)}
                className="text-slate-400 hover:text-slate-700 font-bold border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleAddStatementLine} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={stmtForm.date}
                    onChange={(e) => setStmtForm({ ...stmtForm, date: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Type</label>
                  <select
                    value={stmtForm.direction}
                    onChange={(e) => setStmtForm({ ...stmtForm, direction: e.target.value as "Credit" | "Debit" })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  >
                    <option value="Debit">Withdrawal / Charge (-)</option>
                    <option value="Credit">Deposit / Credit (+)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Statement Description</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. EMTL Stamp Duty / SMS Alert Charge"
                  value={stmtForm.description}
                  onChange={(e) => setStmtForm({ ...stmtForm, description: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Bank Reference</label>
                  <input
                    type="text"
                    placeholder="NIP/REF-001"
                    value={stmtForm.reference}
                    onChange={(e) => setStmtForm({ ...stmtForm, reference: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Amount (₦)</label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={stmtForm.amount}
                    onChange={(e) => setStmtForm({ ...stmtForm, amount: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowAddStmtModal(false)}
                  className="px-4 py-2 border border-gray-200 text-slate-600 rounded-xl font-bold bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#1A56DB] text-white rounded-xl font-bold border-none cursor-pointer"
                >
                  Add Line
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post Adjusting Journal Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-md w-full flex flex-col gap-4 text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-black text-slate-800 text-sm">Post Adjusting Journal Entry</h3>
              <button
                onClick={() => setAdjustTarget(null)}
                className="text-slate-400 hover:text-slate-700 font-bold border-none bg-transparent cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-gray-200 font-semibold">
              <div>{adjustTarget.description}</div>
              <div className="text-slate-500 mt-0.5">
                {adjustTarget.date} · {adjustTarget.reference} · {formatNaira(Math.abs(adjustTarget.amount))}
              </div>
            </div>
            <form onSubmit={handlePostAdjustingJournal} className="flex flex-col gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Unrecorded Activity Type
                </label>
                <select
                  value={adjustKind}
                  onChange={(e) => setAdjustKind(e.target.value as AdjustmentKind)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold outline-none"
                >
                  <option value="Bank Charges">Bank Charges & Maintenance (Dr. Bank Charges / Cr. Bank)</option>
                  <option value="EMTL / Stamp Duty">EMTL / Stamp Duty / SMS Fees (Dr. Bank Levies / Cr. Bank)</option>
                  <option value="Interest Earned">Interest Earned (Dr. Bank / Cr. Interest Income)</option>
                  <option value="Direct Customer / POS">Direct Customer / POS Settlement (Dr. Bank / Cr. AR)</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="px-4 py-2 border border-gray-200 text-slate-600 rounded-xl font-bold bg-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#1A56DB] text-white rounded-xl font-bold border-none cursor-pointer"
                >
                  Create Adjusting Journal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
