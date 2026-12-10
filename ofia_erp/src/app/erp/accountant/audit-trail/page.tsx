"use client";

import React, { useEffect, useState } from "react";
import { accountingFetch } from "@/lib/accounting-client";
import { 
	IconDownload, 
	IconSearch,
	IconRefresh
} from "@tabler/icons-react";

interface AuditRecord {
	id: string;
	timestamp: string;
	user: string;
	action: string;
	section: string;
	ip: string;
	details: string;
}

export default function AuditTrailPage() {
	const [audits, setAudits] = useState<AuditRecord[]>([]);
	const [searchQuery, setSearchQuery] = useState("");

	const loadLogs = async () => {
		const res = await accountingFetch("/api/erp/accounting/audit-trail").catch(() => null);
		if (res && res.ok) {
			const data = await res.json();
			if (Array.isArray(data.logs)) setAudits(data.logs);
		}
	};

	useEffect(() => {
		loadLogs();
	}, []);

	const filteredAudits = audits.filter(a =>
		a.user.toLowerCase().includes(searchQuery.toLowerCase()) ||
		a.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
		a.section.toLowerCase().includes(searchQuery.toLowerCase())
	);

	return (
		<div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
			
			{/* Header */}
			<div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
				<div>
					<h2 className="text-[20px] font-black text-slate-800 tracking-tight">Audit Trail</h2>
					<p className="text-xs text-slate-455 font-semibold mt-1">Review ledger modification histories and general user action log sheets</p>
				</div>
				<div className="flex items-center gap-2">
					<button
						onClick={loadLogs}
						className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-gray-200 text-slate-700 font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all outline-none"
					>
						<IconRefresh className="w-4 h-4 text-slate-455" />
						Refresh
					</button>
					<button
						onClick={() => alert("Exporting immutable audit logs...")}
						className="px-4 py-2.5 bg-white hover:bg-slate-50 border border-gray-200 text-slate-700 font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all outline-none"
					>
						<IconDownload className="w-4 h-4 text-slate-455" />
						Export logs
					</button>
				</div>
			</div>

			{/* Search */}
			<div className="flex justify-end">
				<div className="relative w-full sm:w-64">
					<input
						type="text"
						placeholder="Search audit trail..."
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
							<th className="pb-3 min-w-[150px]">Timestamp</th>
							<th className="pb-3 min-w-[150px]">User</th>
							<th className="pb-3 min-w-[200px]">Action Performed</th>
							<th className="pb-3 min-w-[120px]">Section</th>
							<th className="pb-3 min-w-[110px]">IP Address</th>
							<th className="pb-3 min-w-[250px]">Details</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-gray-50">
						{filteredAudits.length > 0 ? (
							filteredAudits.map((a) => (
								<tr key={a.id} className="hover:bg-slate-50/50 transition-colors text-xs font-semibold text-slate-700">
									<td className="py-4 text-slate-550 font-mono">{a.timestamp}</td>
									<td className="py-4 text-slate-800 font-bold">{a.user}</td>
									<td className="py-4 text-slate-800">{a.action}</td>
									<td className="py-4">
										<span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-extrabold uppercase border border-gray-200">
											{a.section}
										</span>
									</td>
									<td className="py-4 text-slate-450 font-mono">{a.ip}</td>
									<td className="py-4 text-slate-500 leading-relaxed max-w-xs">{a.details}</td>
								</tr>
							))
						) : (
							<tr>
								<td colSpan={6} className="py-12 text-center text-xs text-slate-400 font-bold italic">
									No audit logs recorded matching filters.
								</td>
							</tr>
						)}
					</tbody>
				</table>
			</div>

		</div>
	);
}
