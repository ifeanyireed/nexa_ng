"use client";

import React from "react";
import { useFinance } from "../FinanceContext";
import { 
	IconPlus, 
	IconSearch,
	IconRefresh,
	IconCheck
} from "@tabler/icons-react";

export default function AccountantExpenses() {
	const {
		stats,
		expenses,
		formatNaira,
		setShowExpenseModal,
		handleUpdateExpenseStatus,
		handleAttachDisbursementReceipt
	} = useFinance();

	return (
		<div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
			
			{/* Header */}
			<div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
				<div>
					<h2 className="text-[20px] font-black text-slate-800 tracking-tight">Imprests & Expenses</h2>
					<p className="text-xs text-slate-455 font-semibold mt-1">Awaiting Settlement: {formatNaira(stats.pendingPayables)}</p>
				</div>
				<button
					onClick={() => setShowExpenseModal(true)}
					className="px-4 py-2.5 bg-red-500 hover:bg-red-600 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all border-none outline-none self-start sm:self-center"
				>
					<IconPlus className="w-4 h-4" />
					Request Imprest
				</button>
			</div>

			{/* Table Grid */}
			<div className="overflow-x-auto min-h-60">
				<table className="w-full text-left border-collapse select-none">
					<thead>
						<tr className="border-b border-gray-100 text-slate-455 text-[11px] font-bold uppercase tracking-wider">
							<th className="pb-3 min-w-[200px]">Expense Item</th>
							<th className="pb-3 min-w-[130px]">Category</th>
							<th className="pb-3 min-w-[130px]">Amount</th>
							<th className="pb-3 min-w-[150px]">Requested By</th>
							<th className="pb-3 min-w-[160px]">Evidence</th>
							<th className="pb-3 min-w-[120px]">Status</th>
							<th className="pb-3 text-right min-w-[180px]">Actions</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-700">
						{expenses.map((exp) => (
							<tr key={exp.id} className="hover:bg-slate-50/50 transition-colors">
								<td className="py-4">
									<p className="font-bold text-slate-800 text-xs">{exp.title}</p>
									<p className="text-[10px] text-slate-450 mt-0.5">{exp.description || "No description provided"}</p>
								</td>
								<td className="py-4 text-slate-650">{exp.category}</td>
								<td className="py-4 text-slate-800 font-bold">{formatNaira(exp.amount)}</td>
								<td className="py-4 text-slate-550">{exp.requestedBy}</td>
								<td className="py-4">
									<div className="flex flex-wrap gap-1">
										{exp.supportingDocs && exp.supportingDocs.length > 0 ? (
											exp.supportingDocs.map((doc) => (
												<a
													key={doc.id}
													href={doc.url}
													target="_blank"
													rel="noreferrer"
													className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold no-underline"
													title={doc.fileName}
												>
													{doc.docType}
												</a>
											))
										) : (
											<span className="text-[10px] text-slate-400 italic">No docs</span>
										)}
									</div>
								</td>
								<td className="py-4">
									<span className={`px-2 py-0.5 rounded text-[9px] font-extrabold border uppercase ${
										exp.status === "Disbursed" ? "bg-emerald-50 border-emerald-100 text-emerald-700" :
										exp.status === "Approved" ? "bg-blue-50 border-blue-100 text-blue-700" :
										exp.status === "Rejected" ? "bg-red-50 border-red-100 text-red-700" :
										"bg-amber-50 border-amber-100 text-amber-700"
									}`}>
										{exp.status}
									</span>
								</td>
								<td className="py-4 text-right flex gap-1 justify-end">
									{exp.status === "Pending" && (
										<>
											<button
												onClick={() => handleUpdateExpenseStatus(exp.id, "Approved")}
												className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl text-[9px] cursor-pointer transition-all border-none outline-none shadow-sm active:scale-95"
											>
												Approve
											</button>
											<button
												onClick={() => handleUpdateExpenseStatus(exp.id, "Rejected")}
												className="px-2.5 py-1.5 bg-red-105 hover:bg-red-200 text-red-600 font-extrabold rounded-xl text-[9px] cursor-pointer transition-all border-none outline-none shadow-sm active:scale-95"
											>
												Reject
											</button>
										</>
									)}
									{exp.status === "Approved" && (
										<button
											onClick={() => handleUpdateExpenseStatus(exp.id, "Disbursed")}
											className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-[10px] cursor-pointer transition-all border-none outline-none shadow-sm active:scale-95"
										>
											Disburse Cash
										</button>
									)}
									{exp.status === "Disbursed" && (
										<div className="flex items-center justify-end gap-1.5 flex-wrap">
											{exp.paymentReceipt ? (
												<a
													href={exp.paymentReceipt.url}
													target="_blank"
													rel="noreferrer"
													className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 no-underline"
													title={exp.paymentReceipt.fileName}
												>
													<IconCheck className="w-3 h-3 stroke-[3]" />
													Receipt
												</a>
											) : null}
											<label className="px-2.5 py-1 bg-white hover:bg-slate-50 text-slate-700 border border-gray-200 rounded-lg text-[10px] font-bold cursor-pointer">
												{exp.paymentReceipt ? "Replace" : "Upload Receipt"}
												<input
													type="file"
													accept=".pdf,.png,.jpg,.jpeg,.webp"
													className="hidden"
													onChange={async (e) => {
														const file = e.target.files?.[0];
														if (!file) return;
														await handleAttachDisbursementReceipt(exp.id, file);
														e.target.value = "";
													}}
												/>
											</label>
										</div>
									)}
									{exp.status === "Rejected" && (
										<span className="text-[10px] text-red-500 font-bold">Declined</span>
									)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>

		</div>
	);
}
