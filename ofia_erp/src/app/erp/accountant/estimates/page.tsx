"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { accountingFetch } from "@/lib/accounting-client";
import {
	extractSubdomainOrParam,
	fetchDatabaseTenants,
	resolveTenantFromList,
	slugToTenantName,
} from "@/lib/tenant-context";
import { Signatory, loadSignatories, formatSignatoryLabel } from "@/lib/signatories";
import { SignatoryManagerModal } from "@/components/erp/SignatoryManagerModal";
import { 
	IconPlus, 
	IconDownload, 
	IconSearch,
	IconFileText,
	IconFilter,
	IconTrash,
	IconPrinter,
	IconSignature,
	IconArrowRight
} from "@tabler/icons-react";

interface QuoteLineItem {
	id: string;
	description: string;
	qty: number;
	unitPrice: number;
}

interface Estimate {
	id: string;
	clientName: string;
	total: number;
	validTill: string;
	createdDate: string;
	status: string;
}

export default function EstimatesPage() {
	const router = useRouter();

	const [estimates, setEstimates] = useState<Estimate[]>([]);
	const [clients, setClients] = useState<any[]>([]);
	const [searchQuery, setSearchQuery] = useState("");
	const [selectedStatusFilter, setSelectedStatusFilter] = useState("All");
	const [showAddModal, setShowAddModal] = useState(false);

	const [newEstimate, setNewEstimate] = useState({
		quoteNumber: "",
		clientName: "",
		clientAddress: "",
		purpose: "",
		total: "",
		validTill: "",
		createdDate: new Date().toISOString().slice(0, 10)
	});
	const [lineItems, setLineItems] = useState<QuoteLineItem[]>([
		{ id: "q-1", description: "", qty: 1, unitPrice: 0 }
	]);
	const [vatPercent, setVatPercent] = useState(7.5);
	const [additionalCharge, setAdditionalCharge] = useState(0);
	const [tenantBranding, setTenantBranding] = useState<{ name: string; logo: string }>({ name: "", logo: "" });
	const [signatories, setSignatories] = useState<Signatory[]>([]);
	const [selectedSignatory, setSelectedSignatory] = useState<Signatory | undefined>(undefined);
	const [showSignatoryModal, setShowSignatoryModal] = useState(false);

	React.useEffect(() => {
		if (typeof window === "undefined") return;
		const slug = extractSubdomainOrParam();
		const cachedName =
			(slug ? localStorage.getItem("tenant_name_" + slug) : null) ||
			localStorage.getItem("nexa_tenant_name") ||
			(slug ? slugToTenantName(slug) : "");
		const cachedLogo =
			(slug ? localStorage.getItem("tenant_logo_" + slug) : null) ||
			localStorage.getItem("nexa_tenant_logo") ||
			"";
		setTenantBranding({ name: cachedName || "", logo: cachedLogo || "" });

		fetchDatabaseTenants()
			.then((tenants) => {
				const matched = resolveTenantFromList(tenants, null, slug);
				if (matched) {
					setTenantBranding({
						name: matched.name || cachedName || "",
						logo: matched.logo || cachedLogo || "",
					});
				}
			})
			.catch(() => {});

		const loaded = loadSignatories();
		setSignatories(loaded);
		const def = loaded.find((s) => s.isDefault) || loaded[0];
		if (def) setSelectedSignatory(def);
	}, []);

	const quoteSubtotal = lineItems.reduce((sum, item) => sum + (Number(item.qty) || 0) * (Number(item.unitPrice) || 0), 0);
	const quoteVat = (quoteSubtotal + additionalCharge) * (vatPercent / 100);
	const quoteGrandTotal = quoteSubtotal + additionalCharge + quoteVat;

	const fetchEstimates = async () => {
		try {
			const res = await accountingFetch("/api/erp/estimates");
			if (res.ok) {
				const data = await res.json();
				const list = Array.isArray(data) ? data : [];
				const mapped = list.map((item: any) => ({
					id: item.estimateNumber,
					clientName: item.clientName || "Unknown Client",
					total: item.amount,
					validTill: item.createdAt ? item.createdAt.split("T")[0].split("-").reverse().join("-") : "",
					createdDate: item.createdAt ? item.createdAt.split("T")[0].split("-").reverse().join("-") : "",
					status: item.status
				}));
				setEstimates(mapped);
			}
		} catch (err) {
			console.error("Error fetching estimates:", err);
		}
	};

	const fetchClients = async () => {
		try {
			const res = await accountingFetch("/api/erp/accounting/counterparties?kind=client");
			if (res.ok) {
				const data = await res.json();
				setClients(Array.isArray(data.counterparties) ? data.counterparties : []);
			}
		} catch (err) {
			console.error("Error fetching clients:", err);
		}
	};

	React.useEffect(() => {
		fetchEstimates();
		fetchClients();
	}, []);

	const filteredEstimates = estimates.filter(est => {
		const matchesSearch = est.clientName.toLowerCase().includes(searchQuery.toLowerCase()) || est.id.toLowerCase().includes(searchQuery.toLowerCase());
		const matchesStatus = selectedStatusFilter === "All" || est.status === selectedStatusFilter;
		return matchesSearch && matchesStatus;
	});

	const handleAddEstimateSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		const computedTotal = quoteGrandTotal > 0 ? quoteGrandTotal : parseFloat(newEstimate.total) || 0;
		if (!newEstimate.clientName || computedTotal <= 0) {
			alert("Please enter a client name and at least one line item amount.");
			return;
		}

		const matchedClient = clients.find(c => c.name.toLowerCase() === newEstimate.clientName.toLowerCase());
		const clientId = matchedClient ? matchedClient.id : (clients[0]?.id || "cli-1");

		const padNum = String(estimates.length + 1).padStart(5, "0");
		const quoteCode = newEstimate.quoteNumber || `QT-${padNum}`;
		const estData = {
			estimateNumber: quoteCode,
			clientId: clientId,
			amount: computedTotal,
			status: "Waiting"
		};

		try {
			const res = await accountingFetch("/api/erp/estimates", {
				method: "POST",
				body: JSON.stringify(estData)
			});
			if (res.ok) {
				fetchEstimates();
			}
		} catch (err) {
			console.error("Error creating estimate:", err);
		}

		setEstimates(prev => [
			{
				id: quoteCode,
				clientName: newEstimate.clientName,
				total: computedTotal,
				validTill: newEstimate.validTill || "--",
				createdDate: newEstimate.createdDate || new Date().toISOString().slice(0, 10),
				status: "Waiting",
			},
			...prev.filter(x => x.id !== quoteCode),
		]);
		setShowAddModal(false);
		setNewEstimate({ quoteNumber: "", clientName: "", clientAddress: "", purpose: "", total: "", validTill: "", createdDate: new Date().toISOString().slice(0, 10) });
		setLineItems([{ id: "q-1", description: "", qty: 1, unitPrice: 0 }]);
		setAdditionalCharge(0);
	};

	const handleDeleteEstimate = (id: string) => {
		if (confirm(`Are you sure you want to remove estimate ${id}?`)) {
			setEstimates(prev => prev.filter(e => e.id !== id));
		}
	};

	const formatNaira = (amount: number) => {
		return new Intl.NumberFormat("en-NG", {
			style: "currency",
			currency: "NGN",
			minimumFractionDigits: 2
		}).format(amount);
	};

	return (
		<div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100/40 flex flex-col gap-6 animate-fadeIn text-[#1e293b]">
			
			{/* Top Filters Block */}
			<div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pb-4 border-b border-gray-50">
				<div className="md:col-span-3">
					<label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">Duration</label>
					<input
						type="text"
						placeholder="Start Date To End Date"
						className="w-full px-3 py-2 bg-gray-50 border border-gray-250 text-xs rounded-xl focus:outline-none focus:border-blue-500 font-semibold"
					/>
				</div>

				<div className="md:col-span-3">
					<label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">Status</label>
					<select
						value={selectedStatusFilter}
						onChange={(e) => setSelectedStatusFilter(e.target.value)}
						className="w-full px-3 py-2 bg-gray-50 border border-gray-250 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-bold"
					>
						<option value="All">All statuses</option>
						<option value="Waiting">Waiting</option>
						<option value="Accepted">Accepted</option>
						<option value="Declined">Declined</option>
					</select>
				</div>

				<div className="md:col-span-4 relative mt-4 md:mt-0">
					<label className="text-[10px] font-bold text-slate-400 block mb-1 uppercase">Search</label>
					<div className="relative">
						<input
							type="text"
							placeholder="Start typing to search"
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-semibold outline-none"
						/>
						<IconSearch className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
					</div>
				</div>

				<div className="md:col-span-2 pt-5">
					<button
						onClick={() => alert("Apply filters...")}
						className="w-full py-2 bg-white hover:bg-slate-50 border border-gray-200 text-slate-700 font-extrabold rounded-xl text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors"
					>
						<IconFilter className="w-3.5 h-3.5" />
						Filters
					</button>
				</div>
			</div>

			{/* Table Actions Row */}
			<div className="flex items-center gap-2 flex-wrap">
				<button
					onClick={() => setShowAddModal(true)}
					className="px-4 py-2.5 bg-red-500 hover:bg-red-600 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all border-none outline-none"
				>
					<IconPlus className="w-4 h-4" />
					Create Estimate
				</button>
				<button
					onClick={() => alert("Estimate templates settings...")}
					className="px-3.5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-650 hover:text-slate-800 font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition-all"
				>
					<IconFileText className="w-4 h-4 text-slate-400" />
					Estimate Template
				</button>
				<button
					onClick={() => alert("Export estimates CSV...")}
					className="px-3.5 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-655 hover:text-slate-850 font-extrabold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer transition-all"
				>
					<IconDownload className="w-4 h-4 text-slate-400" />
					Export
				</button>
			</div>

			{/* Table Grid */}
			<div className="overflow-x-auto min-h-60">
				<table className="w-full text-left border-collapse select-none">
					<thead>
						<tr className="border-b border-gray-100 text-slate-455 text-[11px] font-bold uppercase tracking-wider">
							<th className="pb-3 min-w-[120px]">Estimate</th>
							<th className="pb-3 min-w-[180px]">Client</th>
							<th className="pb-3 min-w-[130px]">Total</th>
							<th className="pb-3 min-w-[110px]">Valid Till</th>
							<th className="pb-3 min-w-[110px]">Created Date</th>
							<th className="pb-3 min-w-[100px]">Status</th>
							<th className="pb-3 text-right w-20">Action</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-gray-50">
						{filteredEstimates.length > 0 ? (
							filteredEstimates.map((est) => (
								<tr key={est.id} className="hover:bg-slate-50/50 transition-colors text-xs font-semibold text-slate-700">
									<td className="py-4">
										<p className="font-extrabold text-blue-600 hover:underline cursor-pointer">{`#${est.id}`}</p>
									</td>
									<td className="py-4 text-slate-800">{est.clientName}</td>
									<td className="py-4 font-bold text-slate-750">{formatNaira(est.total)}</td>
									<td className="py-4 text-slate-550">{est.validTill}</td>
									<td className="py-4 text-slate-550">{est.createdDate}</td>
									<td className="py-4">
										<span className="bg-amber-50 text-amber-700 border border-amber-100 font-extrabold text-[9px] px-2 py-0.5 rounded-md uppercase">
											{est.status}
										</span>
									</td>
									<td className="py-4 text-right">
										<button
											onClick={() => handleDeleteEstimate(est.id)}
											className="p-1 hover:bg-red-50 text-red-500 hover:text-red-700 rounded-lg cursor-pointer transition-colors border-none bg-transparent"
										>
											<IconTrash className="w-4 h-4" />
										</button>
									</td>
								</tr>
							))
						) : (
							<tr>
								<td colSpan={7} className="py-12 text-center text-xs text-slate-400 font-bold italic">
									No data available in table
								</td>
							</tr>
						)}
					</tbody>
				</table>
			</div>

			{/* Pagination area */}
			<div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100">
				<div className="flex items-center gap-1.5 text-xs text-slate-500 font-bold">
					<span>Show</span>
					<select className="px-1.5 py-1 border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white font-extrabold text-slate-700">
						<option value={10}>10</option>
					</select>
					<span>entries</span>
				</div>
				<p className="text-[11px] text-slate-455 font-bold">
					{`Showing 0 to ${filteredEstimates.length} of ${filteredEstimates.length} entries`}
				</p>
				<div className="flex items-center gap-1">
					<button className="px-2.5 py-1 bg-gray-50 border border-gray-200 text-slate-400 rounded-xl text-[10px] font-extrabold cursor-not-allowed" disabled>
						Previous
					</button>
					<button className="px-2.5 py-1 bg-gray-50 border border-gray-200 text-slate-400 rounded-xl text-[10px] font-extrabold cursor-not-allowed" disabled>
						Next
					</button>
				</div>
			</div>

			{/* CREATE QUOTE MODAL (PAPER-STYLE MATCHING INVOICE) */}
			{showAddModal && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4 animate-fadeIn">
					<div className="bg-white rounded-3xl w-full max-w-4xl max-h-[92vh] shadow-2xl border border-gray-100 flex flex-col overflow-hidden animate-slideUp">
						<div className="flex justify-between items-center px-6 py-4 border-b border-gray-100 bg-slate-50/70 shrink-0">
							<div>
								<h3 className="font-black text-slate-800 text-sm">Create Quotation</h3>
								<p className="text-[11px] text-slate-500 font-semibold">Generate a company-branded quotation matching invoice format</p>
							</div>
							<div className="flex items-center gap-2">
								<button
									type="button"
									onClick={() => setShowSignatoryModal(true)}
									className="px-3 py-1.5 bg-white border border-gray-200 text-slate-700 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
								>
									<IconSignature className="w-3.5 h-3.5 text-blue-600" />
									Signatory ({signatories.length})
								</button>
								<button
									type="button"
									onClick={() => window.print()}
									className="px-3 py-1.5 bg-white border border-gray-200 text-slate-700 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
								>
									<IconPrinter className="w-3.5 h-3.5" />
									Print
								</button>
								<button
									onClick={() => setShowAddModal(false)}
									className="w-7 h-7 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer text-sm font-bold border-none bg-transparent"
								>
									✕
								</button>
							</div>
						</div>

						<form onSubmit={handleAddEstimateSubmit} className="p-6 overflow-y-auto flex flex-col gap-6 text-left text-xs text-slate-900">
							{/* QUOTE PAPER HEADER */}
							<div className="flex flex-col sm:flex-row justify-between items-start gap-4">
								<div className="flex items-center gap-3">
									{tenantBranding.logo ? (
										<img
											src={tenantBranding.logo}
											alt={`${tenantBranding.name || "Company"} Logo`}
											className="w-14 h-14 object-contain rounded-lg shrink-0"
										/>
									) : (
										<div className="w-14 h-14 rounded-xl bg-slate-900 text-white flex items-center justify-center font-black text-xl shrink-0">
											{(tenantBranding.name || "CO").slice(0, 2).toUpperCase()}
										</div>
									)}
									<div>
										<h1 className="text-xl font-black tracking-tight text-slate-900 uppercase">
											{tenantBranding.name || "Company Quotation"}
										</h1>
										<p className="text-[10px] font-extrabold tracking-widest text-slate-500 uppercase">
											OFFICIAL QUOTATION DOCUMENT
										</p>
									</div>
								</div>
								<div className="text-left sm:text-right">
									<span className="px-3 py-1 rounded-md bg-slate-900 text-white text-[10px] font-black tracking-widest uppercase">
										QUOTATION
									</span>
								</div>
							</div>

							{/* METADATA TABLE */}
							<div className="border-2 border-slate-900 rounded-sm overflow-hidden">
								<table className="w-full text-left border-collapse table-fixed">
									<tbody className="divide-y divide-slate-900 text-xs">
										<tr>
											<td className="p-2 font-black uppercase text-[10px] bg-slate-100 border-r border-slate-900 w-1/4">Quote #</td>
											<td className="p-1.5 border-r border-slate-900 w-1/4">
												<input
													type="text"
													placeholder={`QT-${String(estimates.length + 1).padStart(5, "0")}`}
													value={newEstimate.quoteNumber}
													onChange={(e) => setNewEstimate(prev => ({ ...prev, quoteNumber: e.target.value }))}
													className="w-full px-2 py-1 bg-transparent font-mono font-bold outline-none"
												/>
											</td>
											<td className="p-2 font-black uppercase text-[10px] bg-slate-100 border-r border-slate-900 w-1/4">Quote Date</td>
											<td className="p-1.5 w-1/4">
												<input
													type="date"
													required
													value={newEstimate.createdDate}
													onChange={(e) => setNewEstimate(prev => ({ ...prev, createdDate: e.target.value }))}
													className="w-full px-2 py-1 bg-transparent font-semibold outline-none"
												/>
											</td>
										</tr>
										<tr>
											<td className="p-2 font-black uppercase text-[10px] bg-slate-100 border-r border-slate-900">Client / Billed To</td>
											<td className="p-1.5 border-r border-slate-900">
												<input
													type="text"
													required
													placeholder="Client Name"
													value={newEstimate.clientName}
													onChange={(e) => setNewEstimate(prev => ({ ...prev, clientName: e.target.value }))}
													className="w-full px-2 py-1 bg-transparent font-bold outline-none"
												/>
											</td>
											<td className="p-2 font-black uppercase text-[10px] bg-slate-100 border-r border-slate-900">Valid Till</td>
											<td className="p-1.5">
												<input
													type="date"
													required
													value={newEstimate.validTill}
													onChange={(e) => setNewEstimate(prev => ({ ...prev, validTill: e.target.value }))}
													className="w-full px-2 py-1 bg-transparent font-semibold outline-none"
												/>
											</td>
										</tr>
										<tr>
											<td className="p-2 font-black uppercase text-[10px] bg-slate-100 border-r border-slate-900">Purpose / Scope</td>
											<td colSpan={3} className="p-1.5">
												<input
													type="text"
													placeholder="e.g. Monthly Fleet Charter Quotation"
													value={newEstimate.purpose}
													onChange={(e) => setNewEstimate(prev => ({ ...prev, purpose: e.target.value }))}
													className="w-full px-2 py-1 bg-transparent font-semibold outline-none"
												/>
											</td>
										</tr>
									</tbody>
								</table>
							</div>

							{/* LINE ITEMS TABLE */}
							<div className="border-2 border-slate-900 rounded-sm overflow-hidden">
								<table className="w-full text-left border-collapse">
									<thead>
										<tr className="bg-slate-900 text-white text-[10px] font-black uppercase tracking-wider">
											<th className="p-2 w-10">#</th>
											<th className="p-2">Description / Service</th>
											<th className="p-2 w-24 text-right">Qty</th>
											<th className="p-2 w-36 text-right">Unit Price (₦)</th>
											<th className="p-2 w-36 text-right">Amount (₦)</th>
											<th className="p-2 w-10"></th>
										</tr>
									</thead>
									<tbody className="divide-y divide-slate-200">
										{lineItems.map((item, idx) => (
											<tr key={item.id}>
												<td className="p-2 font-mono text-slate-500">{idx + 1}</td>
												<td className="p-1.5">
													<input
														type="text"
														required
														placeholder="Item or service description"
														value={item.description}
														onChange={(e) =>
															setLineItems(prev => prev.map(r => (r.id === item.id ? { ...r, description: e.target.value } : r)))
														}
														className="w-full px-2 py-1 border border-slate-200 rounded font-semibold outline-none"
													/>
												</td>
												<td className="p-1.5">
													<input
														type="number"
														min="1"
														value={item.qty}
														onChange={(e) =>
															setLineItems(prev => prev.map(r => (r.id === item.id ? { ...r, qty: parseFloat(e.target.value) || 0 } : r)))
														}
														className="w-full px-2 py-1 border border-slate-200 rounded text-right font-mono outline-none"
													/>
												</td>
												<td className="p-1.5">
													<input
														type="number"
														min="0"
														step="0.01"
														value={item.unitPrice}
														onChange={(e) =>
															setLineItems(prev => prev.map(r => (r.id === item.id ? { ...r, unitPrice: parseFloat(e.target.value) || 0 } : r)))
														}
														className="w-full px-2 py-1 border border-slate-200 rounded text-right font-mono outline-none"
													/>
												</td>
												<td className="p-2 text-right font-mono font-bold">
													{formatNaira((Number(item.qty) || 0) * (Number(item.unitPrice) || 0))}
												</td>
												<td className="p-2 text-center">
													{lineItems.length > 1 && (
														<button
															type="button"
															onClick={() => setLineItems(prev => prev.filter(r => r.id !== item.id))}
															className="text-red-500 hover:text-red-700 bg-transparent border-none cursor-pointer font-bold"
														>
															×
														</button>
													)}
												</td>
											</tr>
										))}
									</tbody>
								</table>
								<div className="p-2 bg-slate-50 border-t border-slate-200">
									<button
										type="button"
										onClick={() => setLineItems(prev => [...prev, { id: `q-${Date.now()}`, description: "", qty: 1, unitPrice: 0 }])}
										className="px-3 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
									>
										+ Add Line Item
									</button>
								</div>
							</div>

							{/* TOTALS */}
							<div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
								<div className="flex flex-col items-start gap-2 pt-2">
									<div className="w-56 h-16 border-b-2 border-dashed border-slate-900 flex items-end justify-center pb-1">
										{selectedSignatory ? (
											<img src={selectedSignatory.signatureUrl} alt={selectedSignatory.name} className="max-h-14 max-w-full object-contain" />
										) : (
											<span className="font-serif italic text-slate-400 text-sm">Authorized Signatory</span>
										)}
									</div>
									<p className="font-black text-xs text-slate-900 uppercase">
										{selectedSignatory ? formatSignatoryLabel(selectedSignatory) : "Authorized Signatory"}
									</p>
									<button
										type="button"
										onClick={() => setShowSignatoryModal(true)}
										className="text-[10px] font-bold text-blue-600 hover:underline bg-transparent border-none cursor-pointer"
									>
										{selectedSignatory ? "Change Saved Signature" : "+ Pick Saved Signature"}
									</button>
								</div>

								<div className="border-2 border-slate-900 rounded-sm overflow-hidden">
									<div className="flex justify-between p-2 border-b border-slate-300 bg-white">
										<span className="font-bold text-slate-600 uppercase text-[10px]">Subtotal</span>
										<span className="font-mono font-bold">{formatNaira(quoteSubtotal)}</span>
									</div>
									<div className="flex justify-between items-center p-2 border-b border-slate-300 bg-white">
										<span className="font-bold text-slate-600 uppercase text-[10px]">Additional Charges</span>
										<input
											type="number"
											min="0"
											step="0.01"
											value={additionalCharge}
											onChange={(e) => setAdditionalCharge(parseFloat(e.target.value) || 0)}
											className="w-28 px-2 py-0.5 border border-slate-300 rounded text-right font-mono font-bold"
										/>
									</div>
									<div className="flex justify-between items-center p-2 border-b border-slate-900 bg-white">
										<div className="flex items-center gap-2">
											<span className="font-bold text-slate-600 uppercase text-[10px]">VAT (%)</span>
											<input
												type="number"
												step="0.1"
												value={vatPercent}
												onChange={(e) => setVatPercent(parseFloat(e.target.value) || 0)}
												className="w-14 px-1 py-0.5 border border-slate-300 rounded text-center font-mono"
											/>
										</div>
										<span className="font-mono font-bold">{formatNaira(quoteVat)}</span>
									</div>
									<div className="flex justify-between items-center p-3 bg-slate-900 text-white">
										<span className="font-black uppercase text-xs">GRAND TOTAL</span>
										<span className="font-mono font-black text-sm text-emerald-400">{formatNaira(quoteGrandTotal)}</span>
									</div>
								</div>
							</div>

							<div className="flex justify-between items-center pt-4 border-t border-gray-100">
								<button
									type="button"
									onClick={() => router.push("/erp/accountant/billing/invoices?create=true")}
									className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 border-none cursor-pointer"
								>
									Convert to Invoice
									<IconArrowRight className="w-3.5 h-3.5" />
								</button>
								<div className="flex gap-2">
									<button
										type="button"
										onClick={() => setShowAddModal(false)}
										className="px-4 py-2 border border-gray-200 text-slate-600 rounded-xl text-xs font-bold bg-white cursor-pointer"
									>
										Cancel
									</button>
									<button
										type="submit"
										className="px-5 py-2 bg-red-500 hover:bg-red-600 text-white font-extrabold rounded-xl text-xs border-none cursor-pointer shadow-sm"
									>
										Save Quotation
									</button>
								</div>
							</div>
						</form>
					</div>
				</div>
			)}

			<SignatoryManagerModal
				isOpen={showSignatoryModal}
				onClose={() => setShowSignatoryModal(false)}
				onUpdated={(list) => {
					setSignatories(list);
					setSelectedSignatory((cur) => (cur ? list.find((s) => s.id === cur.id) : cur));
				}}
				onSelectSignatory={(sig) => setSelectedSignatory(sig)}
			/>

		</div>
	);
}
