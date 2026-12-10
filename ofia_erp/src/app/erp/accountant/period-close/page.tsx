"use client";

import React, { useEffect, useState } from "react";
import { useFinance } from "../FinanceContext";
import { accountingFetch } from "@/lib/accounting-client";
import { 
	IconLock,
	IconPlus, 
	IconSearch
} from "@tabler/icons-react";

interface ClosePeriodRecord {
	id: string;
	name: string;
	startDate: string;
	endDate: string;
	closedOn: string;
	closedBy: string;
	reopenedBy?: string;
	reopenReason?: string;
	status: string;
}

export default function PeriodClosePage() {
	const { currentUser } = useFinance();

	const [periods, setPeriods] = useState<ClosePeriodRecord[]>([]);
	const [searchQuery, setSearchQuery] = useState("");
	const [showAddModal, setShowAddModal] = useState(false);

	const [newPeriod, setNewPeriod] = useState({
		name: "",
		startDate: "",
		endDate: ""
	});

	const loadPeriods = async () => {
		const res = await accountingFetch("/api/erp/accounting/periods").catch(() => null);
		if (res && res.ok) {
			const data = await res.json();
			if (Array.isArray(data.periods)) setPeriods(data.periods);
		}
	};

	useEffect(() => {
		loadPeriods();
	}, []);

	const filteredPeriods = periods.filter(p =>
		p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
		p.closedBy.toLowerCase().includes(searchQuery.toLowerCase())
	);

	const handleClosePeriodSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		const res = await accountingFetch("/api/erp/accounting/periods", {
			method: "POST",
			body: JSON.stringify({
				name: newPeriod.name,
				startDate: newPeriod.startDate,
				endDate: newPeriod.endDate,
				closedBy: currentUser?.name || "Chief Accountant"
			})
		});
		const data = await res.json().catch(() => ({}));
		if (!res.ok || !data.success) {
			alert(data.error || "Failed to close period");
			return;
		}
		await loadPeriods();
		setShowAddModal(false);
		setNewPeriod({ name: "", startDate: "", endDate: "" });
	};

	const handleReopenPeriod = async (id: string) => {
		const reason = prompt("Enter mandatory reason for reopening this closed accounting period:");
		if (!reason || !reason.trim()) return;
		const res = await accountingFetch("/api/erp/accounting/periods", {
			method: "PATCH",
			body: JSON.stringify({
				id,
				reason: reason.trim(),
				actorName: currentUser?.name || "Chief Accountant"
			})
		});
		const data = await res.json().catch(() => ({}));
		if (!res.ok || !data.success) {
			alert(data.error || "Failed to reopen period");
			return;
		}
		await loadPeriods();
	};

	return (
		<div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
			
			{/* Header */}
			<div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
				<div>
					<h2 className="text-[20px] font-black text-slate-800 tracking-tight">Period Close</h2>
					<p className="text-xs text-slate-455 font-semibold mt-1">Lock financial accounting periods to prevent retrospective entries</p>
				</div>
				<button
					onClick={() => setShowAddModal(true)}
					className="px-4 py-2.5 bg-red-500 hover:bg-red-600 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all border-none outline-none self-start sm:self-center"
				>
					<IconPlus className="w-4 h-4" />
					Run Period Close
				</button>
			</div>

			{/* Search */}
			<div className="flex justify-end">
				<div className="relative w-full sm:w-64">
					<input
						type="text"
						placeholder="Search closed periods..."
						value={searchQuery}
						onChange={(e) => setSearchQuery(e.target.value)}
						className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-semibold outline-none"
					/>
					<IconSearch className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
				</div>
			</div>

			{/* Table Grid */}
			<div className="overflow-x-auto min-h-60">
				<table className="w-full text-left border-collapse select-none">
					<thead>
						<tr className="border-b border-gray-100 text-slate-455 text-[11px] font-bold uppercase tracking-wider">
							<th className="pb-3 min-w-[200px]">Period Name</th>
							<th className="pb-3 min-w-[110px]">Start Date</th>
							<th className="pb-3 min-w-[110px]">End Date</th>
							<th className="pb-3 min-w-[110px]">Closed On</th>
							<th className="pb-3 min-w-[150px]">Closed By</th>
							<th className="pb-3 min-w-[100px]">Status</th>
							<th className="pb-3 text-right w-20">Action</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-gray-50">
						{filteredPeriods.length > 0 ? (
							filteredPeriods.map((p) => (
								<tr key={p.id} className="hover:bg-slate-50/50 transition-colors text-xs font-semibold text-slate-700">
									<td className="py-4 text-slate-800 font-bold flex items-center gap-1.5">
										<IconLock className="w-4 h-4 text-red-500" />
										{p.name}
									</td>
									<td className="py-4 text-slate-550">{p.startDate}</td>
									<td className="py-4 text-slate-550">{p.endDate}</td>
									<td className="py-4 text-slate-550">{p.closedOn}</td>
									<td className="py-4 text-slate-600">{p.closedBy}</td>
									<td className="py-4">
										<span className="bg-red-50 text-red-700 border border-red-100 font-extrabold text-[9px] px-2 py-0.5 rounded-md uppercase">
											{p.status}
										</span>
									</td>
									<td className="py-4 text-right">
										{p.status === "Locked" && (
											<button
												onClick={() => handleReopenPeriod(p.id)}
												className="p-1 hover:bg-slate-100 text-blue-600 hover:text-blue-800 rounded-lg cursor-pointer transition-colors border-none bg-transparent"
												title="Re-open Period"
											>
												Re-open
											</button>
										)}
									</td>
								</tr>
							))
						) : (
							<tr>
								<td colSpan={7} className="py-12 text-center text-xs text-slate-400 font-bold italic">
									No closed periods found.
								</td>
							</tr>
						)}
					</tbody>
				</table>
			</div>

			{/* RUN CLOSE PERIOD MODAL */}
			{showAddModal && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fadeIn">
					<div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-gray-100 flex flex-col overflow-hidden animate-slideUp">
						<div className="flex justify-between items-center p-6 border-b border-gray-100 bg-slate-50/50">
							<div>
								<h3 className="font-extrabold text-slate-800 text-sm">Run Period Close</h3>
								<p className="text-[10px] text-slate-455 mt-0.5 font-semibold">Perform accounting closing balances lock</p>
							</div>
							<button
								onClick={() => setShowAddModal(false)}
								className="w-7 h-7 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer text-sm font-bold border-none bg-transparent"
							>
								✕
							</button>
						</div>

						<form onSubmit={handleClosePeriodSubmit} className="p-6 flex flex-col gap-4 text-left">
							<div className="flex flex-col gap-1">
								<label className="text-[10px] font-bold text-slate-450 uppercase">Period / Book Name</label>
								<input
									type="text"
									required
									placeholder="e.g. Q3 FY26 Closed Book"
									value={newPeriod.name}
									onChange={(e) => setNewPeriod(prev => ({ ...prev, name: e.target.value }))}
									className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
								/>
							</div>

							<div className="grid grid-cols-2 gap-3">
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-455 uppercase">Start Date</label>
									<input
										type="date"
										required
										value={newPeriod.startDate}
										onChange={(e) => setNewPeriod(prev => ({ ...prev, startDate: e.target.value }))}
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
									/>
								</div>
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-455 uppercase">End Date</label>
									<input
										type="date"
										required
										value={newPeriod.endDate}
										onChange={(e) => setNewPeriod(prev => ({ ...prev, endDate: e.target.value }))}
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
									/>
								</div>
							</div>

							<button
								type="submit"
								className="w-full py-2.5 mt-2 bg-red-500 hover:bg-red-600 text-white font-extrabold rounded-xl text-xs transition-all shadow-md active:scale-[0.99] border-none outline-none cursor-pointer"
							>
								Lock Period Ledger
							</button>
						</form>
					</div>
				</div>
			)}

		</div>
	);
}
