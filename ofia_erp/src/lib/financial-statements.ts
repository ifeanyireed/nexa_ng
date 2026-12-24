import { COAAccount, JournalEntryLine } from "@/app/erp/accountant/FinanceContext";

export interface TrialBalanceAccountRow {
  code: string;
  name: string;
  type: string;
  debit: number;
  credit: number;
  netDebitCredit: number; // positive = net debit, negative = net credit
}

function inferAccountType(code: string, name: string): string {
  const lower = name.toLowerCase();
  if (code.startsWith("15") || lower.includes("accum. depr") || lower.includes("vehicle") || lower.includes("equipment") || lower.includes("furniture")) {
    return "Fixed Assets";
  }
  if (code.startsWith("1")) return "Assets";
  if (code.startsWith("2")) return "Liabilities";
  if (code.startsWith("3")) return "Equity";
  if (code.startsWith("4") || lower.includes("income") || lower.includes("revenue") || lower.includes("sales")) {
    return "Income";
  }
  return "Expenses";
}

export function computeTrialBalance(
  chartOfAccounts: COAAccount[],
  journalEntries: JournalEntryLine[]
): TrialBalanceAccountRow[] {
  const map = new Map<string, TrialBalanceAccountRow>();
  const coaCodes = new Set<string>();

  chartOfAccounts.forEach((a) => {
    coaCodes.add(a.code);
    const isCreditNormal = a.isDebit === false || a.normalBalance === "Credit";
    const signedOpening = isCreditNormal ? -(a.openingBalance || 0) : (a.openingBalance || 0);
    const net = signedOpening + (a.debit || 0) - (a.credit || 0);
    map.set(a.code, {
      code: a.code,
      name: a.name,
      type: a.type || inferAccountType(a.code, a.name),
      debit: net >= 0 ? net : 0,
      credit: net < 0 ? Math.abs(net) : 0,
      netDebitCredit: net,
    });
  });

  const posted = journalEntries.filter((j) => (j.status || "Posted") === "Posted");
  posted.forEach((j) => {
    const parts = j.accountName.split(" - ");
    const code = (j.accountCode || parts[0] || j.accountName).trim();
    if (coaCodes.has(code)) return;
    const name = parts.length > 1 ? parts.slice(1).join(" - ").trim() : j.accountName;

    const existing = map.get(code) || {
      code,
      name,
      type: inferAccountType(code, name),
      debit: 0,
      credit: 0,
      netDebitCredit: 0,
    };

    const nextNet = existing.netDebitCredit + (j.debit || 0) - (j.credit || 0);
    map.set(code, {
      ...existing,
      netDebitCredit: nextNet,
      debit: nextNet >= 0 ? nextNet : 0,
      credit: nextNet < 0 ? Math.abs(nextNet) : 0,
    });
  });

  return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
}
