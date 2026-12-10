"use client";

import React, { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useFinance } from "../FinanceContext";
import { 
	IconDownload, 
	IconCheck,
	IconTrendingUp,
	IconReportMoney
} from "@tabler/icons-react";

const REPORTS_TABS = [
	{ id: "finance-reports", label: "Finance Reports", slug: "/accountant/finance-reports" },
	{ id: "ledger-summary", label: "Ledger Summary", slug: "/accountant/ledger-summary" },
	{ id: "trial-balance", label: "Trial Balance", slug: "/accountant/trial-balance" },
	{ id: "income-statement", label: "Income Statement", slug: "/accountant/income-statement" },
	{ id: "financial-position", label: "Financial Position", slug: "/accountant/financial-position" },
	{ id: "aged-receivables", label: "Aged Receivables", slug: "/accountant/aged-receivables" },
	{ id: "aged-payables", label: "Aged Payables", slug: "/accountant/aged-payables" }
];

export default function IncomeStatementPage() {
	const router = useRouter();
	const { chartOfAccounts, invoices, expenses } = useFinance();

	const incomeAccounts = useMemo(
		() => chartOfAccounts.filter((a) => a.type === "Income"),
		[chartOfAccounts]
	);
	const expenseAccounts = useMemo(
		() => chartOfAccounts.filter((a) => a.type === "Expenses"),
		[chartOfAccounts]
	);

	const coaRevenue = incomeAccounts.reduce(
		(sum, a) => sum + ((a.openingBalance || 0) + (a.credit || 0) - (a.debit || 0)),
		0
	);
	const coaExpenses = expenseAccounts.reduce(
		(sum, a) => sum + ((a.openingBalance || 0) + (a.debit || 0) - (a.credit || 0)),
		0
	);

	const totalRevenue =
		coaRevenue > 0
			? coaRevenue
			: invoices.filter((i) => i.status === "Paid").reduce((s, i) => s + i.amount, 0);
	const totalOperatingExpenses =
		coaExpenses > 0
			? coaExpenses
			: expenses.filter((e) => e.status === "Disbursed").reduce((s, e) => s + e.amount, 0);

	const grossProfit = totalRevenue;
	const operatingProfit = grossProfit - totalOperatingExpenses;
	const netIncome = operatingProfit;

	const formatNaira = (amount: number) => {
		const formatted = new Intl.NumberFormat("en-NG", {
			style: "currency",
			currency: "NGN",
			minimumFractionDigits: 2
		}).format(Math.abs(amount));
		return amount < 0 ? `-${formatted}` : formatted;
	};

	return (
		<div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
			
			{/* Header */}
			<div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
				<div>
					<h2 className="text-[20px] font-black text-slate-800 tracking-tight">Income Statement</h2>
					<p className="text-xs text-slate-455 font-semibold mt-1">Profit & Loss · Statement of Financial Performance for FY26</p>
				</div>
				<button
					onClick={() => alert("Exporting Income Statement...")}
					className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-gray-200 text-slate-700 font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all outline-none self-start sm:self-center"
				>
					<IconDownload className="w-4 h-4 text-slate-455" />
					Export Report
				</button>
			</div>

			{/* Financial Summary Banner */}
			{netIncome > 0 && (
				<div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4 flex gap-3 text-emerald-800 text-xs font-semibold">
					<IconTrendingUp className="w-5 h-5 text-emerald-600 shrink-0 stroke-[3]" />
					<p>Company operating with positive net margins! Net Income for current period is {formatNaira(netIncome)}.</p>
				</div>
			)}

			{/* Income Statement Card Layout (Matches Balance Sheet) */}
			<div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-2 text-left text-xs font-semibold">
				
				{/* Revenues & Costs Card */}
				<div className="flex flex-col gap-4 bg-slate-50/50 p-6 rounded-3xl border border-gray-100">
					<h3 className="text-sm font-black text-slate-800 border-b border-gray-200 pb-2 uppercase tracking-wide">Trading Revenue & Direct Costs</h3>
					
					<div className="space-y-4">
						{/* Revenue */}
						<div>
							<h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Revenue Accounts</h4>
							{incomeAccounts.length > 0 ? (
								incomeAccounts.map((acc) => {
									const bal = (acc.openingBalance || 0) + (acc.credit || 0) - (acc.debit || 0);
									return (
										<div key={acc.code} className="flex justify-between border-b border-gray-50 pb-1.5 mt-1.5">
											<span className="text-slate-700">{acc.code} - {acc.name}</span>
											<span className="text-slate-850 font-bold">{formatNaira(bal)}</span>
										</div>
									);
								})
							) : (
								<div className="flex justify-between border-b border-gray-50 pb-1.5">
									<span className="text-slate-500 italic">Paid Invoices Revenue</span>
									<span className="text-slate-850 font-bold">{formatNaira(totalRevenue)}</span>
								</div>
							)}
							<div className="flex justify-between pt-1.5 font-bold text-slate-800">
								<span>Total Revenue</span>
								<span>{formatNaira(totalRevenue)}</span>
							</div>
						</div>
					</div>

					<div className="flex justify-between border-t border-gray-200 pt-4 mt-auto text-slate-850 font-black text-sm">
						<span>Gross Profit</span>
						<span className="text-blue-600">{formatNaira(grossProfit)}</span>
					</div>
				</div>

				{/* Expenses & Earnings Card */}
				<div className="flex flex-col gap-4 bg-slate-50/50 p-6 rounded-3xl border border-gray-100">
					<h3 className="text-sm font-black text-slate-800 border-b border-gray-200 pb-2 uppercase tracking-wide">Operating Overhead & Earnings</h3>
					
					<div className="space-y-4">
						{/* Operating Expenses */}
						<div>
							<h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Operating Expenses</h4>
							{expenseAccounts.length > 0 ? (
								expenseAccounts.map((acc) => {
									const bal = (acc.openingBalance || 0) + (acc.debit || 0) - (acc.credit || 0);
									return (
										<div key={acc.code} className="flex justify-between border-b border-gray-50 pb-1.5 mt-1.5">
											<span className="text-slate-700">{acc.code} - {acc.name}</span>
											<span className="text-slate-850 font-bold">{formatNaira(bal)}</span>
										</div>
									);
								})
							) : (
								<div className="flex justify-between border-b border-gray-50 pb-1.5">
									<span className="text-slate-500 italic">Disbursed Operating Expenses</span>
									<span className="text-slate-850 font-bold">{formatNaira(totalOperatingExpenses)}</span>
								</div>
							)}
							<div className="flex justify-between pt-1.5 font-bold text-slate-800">
								<span>Total Operating Expenses</span>
								<span>{formatNaira(totalOperatingExpenses)}</span>
							</div>
						</div>

						{/* Earnings & Tax */}
						<div>
							<h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Earnings</h4>
							<div className="flex justify-between border-b border-gray-50 pb-1.5">
								<span className="text-slate-700">Operating Profit (EBIT)</span>
								<span className="text-slate-850 font-bold">{formatNaira(operatingProfit)}</span>
							</div>
						</div>
					</div>

					<div className="flex justify-between border-t border-gray-200 pt-4 mt-auto text-slate-850 font-black text-sm">
						<span>Net Income (Net Profit)</span>
						<span className="text-emerald-600">{formatNaira(netIncome)}</span>
					</div>
				</div>

			</div>

		</div>
	);
}
