"use client";

import React, { useMemo, useState } from "react";
import { useFinance, JournalEntryLine } from "../FinanceContext";
import { IconChevronDown, IconChevronRight, IconSearch, IconCheck } from "@tabler/icons-react";

interface AccountBucket {
  accountName: string;
  entries: JournalEntryLine[];
  totalDebit: number;
  totalCredit: number;
  netBalance: number;
}

export default function AccountantLedger() {
  const {
    journalEntries,
    ledgerSearchQuery,
    setLedgerSearchQuery,
    formatNaira,
  } = useFinance();

  const [expandedAccounts, setExpandedAccounts] = useState<Record<string, boolean>>({});
  const [selectedAccountFilter, setSelectedAccountFilter] = useState<string>("All");

  // Only Posted journal entries affect the General Ledger
  const postedEntries = useMemo(
    () => journalEntries.filter((j) => (j.status || "Posted") === "Posted"),
    [journalEntries]
  );

  // Group posted journal entries by Account (bucketed totals)
  const accountBuckets: AccountBucket[] = useMemo(() => {
    const map = new Map<string, JournalEntryLine[]>();
    postedEntries.forEach((entry) => {
      const key = entry.accountName || "Uncategorized Account";
      const list = map.get(key) || [];
      list.push(entry);
      map.set(key, list);
    });

    return Array.from(map.entries())
      .map(([accountName, entries]) => {
        const totalDebit = entries.reduce((s, e) => s + (e.debit || 0), 0);
        const totalCredit = entries.reduce((s, e) => s + (e.credit || 0), 0);
        return {
          accountName,
          entries,
          totalDebit,
          totalCredit,
          netBalance: totalDebit - totalCredit,
        };
      })
      .sort((a, b) => a.accountName.localeCompare(b.accountName));
  }, [postedEntries]);

  const filteredBuckets = useMemo(() => {
    return accountBuckets.filter((b) => {
      const matchesAccount =
        selectedAccountFilter === "All" || b.accountName === selectedAccountFilter;
      if (!matchesAccount) return false;
      if (!ledgerSearchQuery) return true;
      const q = ledgerSearchQuery.toLowerCase();
      return (
        b.accountName.toLowerCase().includes(q) ||
        b.entries.some(
          (e) =>
            e.reference.toLowerCase().includes(q) ||
            e.id.toLowerCase().includes(q)
        )
      );
    });
  }, [accountBuckets, selectedAccountFilter, ledgerSearchQuery]);

  const grandTotalDebit = filteredBuckets.reduce((s, b) => s + b.totalDebit, 0);
  const grandTotalCredit = filteredBuckets.reduce((s, b) => s + b.totalCredit, 0);
  const isBalanced = Math.abs(grandTotalDebit - grandTotalCredit) < 0.01;

  const toggleAccount = (accountName: string) => {
    setExpandedAccounts((prev) => ({
      ...prev,
      [accountName]: !(prev[accountName] ?? true),
    }));
  };

  const setAllExpanded = (val: boolean) => {
    const next: Record<string, boolean> = {};
    accountBuckets.forEach((b) => {
      next[b.accountName] = val;
    });
    setExpandedAccounts(next);
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col gap-5 animate-fadeIn text-[#1e293b]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-3 border-b border-gray-100">
        <div>
          <h3 className="font-black text-slate-800 text-lg">General Ledger (Grouped by Account)</h3>
          <p className="text-xs text-slate-500 font-semibold mt-0.5">
            Bucketed account totals derived strictly from posted Journal Entries. Totals reconcile 1:1 with the Journal.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-3 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 border ${
              isBalanced
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-red-50 text-red-700 border-red-200"
            }`}
          >
            <IconCheck className="w-3.5 h-3.5" />
            {isBalanced ? "Ledger Balanced" : "Out of Balance"}
          </span>
          <button
            type="button"
            onClick={() => setAllExpanded(true)}
            className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-gray-200 rounded-xl text-[11px] font-bold text-slate-700 cursor-pointer"
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={() => setAllExpanded(false)}
            className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-gray-200 rounded-xl text-[11px] font-bold text-slate-700 cursor-pointer"
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* Totals & Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-3 p-3.5 rounded-2xl bg-slate-50 border border-gray-100">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Posted Debits</span>
          <span className="text-base font-black text-emerald-700">{formatNaira(grandTotalDebit)}</span>
        </div>
        <div className="md:col-span-3 p-3.5 rounded-2xl bg-slate-50 border border-gray-100">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Posted Credits</span>
          <span className="text-base font-black text-red-600">{formatNaira(grandTotalCredit)}</span>
        </div>
        <div className="md:col-span-3">
          <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Filter Account</label>
          <select
            value={selectedAccountFilter}
            onChange={(e) => setSelectedAccountFilter(e.target.value)}
            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="All">All Accounts ({accountBuckets.length})</option>
            {accountBuckets.map((b) => (
              <option key={b.accountName} value={b.accountName}>
                {b.accountName}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3 relative">
          <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Search</label>
          <div className="relative">
            <input
              type="text"
              placeholder="Account, ref, or JRN#..."
              value={ledgerSearchQuery}
              onChange={(e) => setLedgerSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-semibold outline-none"
            />
            <IconSearch className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </div>
        </div>
      </div>

      {/* Account Buckets */}
      <div className="flex flex-col gap-3">
        {filteredBuckets.length > 0 ? (
          filteredBuckets.map((bucket) => {
            const isOpen = expandedAccounts[bucket.accountName] ?? true;
            return (
              <div
                key={bucket.accountName}
                className="border border-gray-200 rounded-2xl overflow-hidden bg-white"
              >
                <button
                  type="button"
                  onClick={() => toggleAccount(bucket.accountName)}
                  className="w-full px-5 py-3.5 bg-slate-50/80 hover:bg-slate-100/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left border-none cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    {isOpen ? (
                      <IconChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <IconChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span className="font-black text-xs text-slate-800">{bucket.accountName}</span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[10px] font-bold text-slate-500">
                      {bucket.entries.length} {bucket.entries.length === 1 ? "entry" : "entries"}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono">
                    <span className="text-emerald-700 font-bold">Dr: {formatNaira(bucket.totalDebit)}</span>
                    <span className="text-red-600 font-bold">Cr: {formatNaira(bucket.totalCredit)}</span>
                    <span className="text-slate-900 font-black">
                      Net: {formatNaira(Math.abs(bucket.netBalance))} {bucket.netBalance >= 0 ? "Dr" : "Cr"}
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div className="overflow-x-auto px-4 py-2">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-gray-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          <th className="py-2 px-2">Journal #</th>
                          <th className="py-2 px-2">Date</th>
                          <th className="py-2 px-2">Reference / Event</th>
                          <th className="py-2 px-2 text-right">Debit</th>
                          <th className="py-2 px-2 text-right">Credit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
                        {bucket.entries.map((entry, idx) => (
                          <tr key={`${entry.id}-${idx}`} className="hover:bg-slate-50/40">
                            <td className="py-2.5 px-2 font-mono font-bold text-slate-800">{entry.id}</td>
                            <td className="py-2.5 px-2 text-slate-500">{entry.date}</td>
                            <td className="py-2.5 px-2 text-slate-600">{entry.reference}</td>
                            <td className="py-2.5 px-2 text-right font-mono text-emerald-700 font-bold">
                              {entry.debit > 0 ? formatNaira(entry.debit) : "--"}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono text-red-600 font-bold">
                              {entry.credit > 0 ? formatNaira(entry.credit) : "--"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="py-12 text-center text-xs text-slate-400 font-bold italic">
            No posted journal entries in the General Ledger yet. Approve pending journals to post them to the ledger.
          </div>
        )}
      </div>
    </div>
  );
}
