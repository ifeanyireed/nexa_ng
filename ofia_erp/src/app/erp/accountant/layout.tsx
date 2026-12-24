"use client";

import React, { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useERPStore, User } from "@/lib/erp-store";
import { motion } from "framer-motion";
import { BusinessShell } from "@/components/business/BusinessShell";
import { RoleGuard } from "@/components/auth/RoleGuard";
import {
	FinanceContext,
	Stats,
	Expense,
	ExpenseDocument,
	ExpenseDocumentType,
	Invoice,
	Reconciliation,
	Transaction,
	JournalEntryLine,
	BudgetTarget,
	COAAccount,
	BankAccountItem,
	CreateJournalPayload,
	AccountingCompany
} from "./FinanceContext";
import {
	accountingFetch,
	getActiveAccountingCompanyId,
	setActiveAccountingCompanyId
} from "@/lib/accounting-client";

const FINANCE_API_URL = process.env.NEXT_PUBLIC_FINANCE_API_URL || "";

export default function AccountantLayout({ children }: { children: React.ReactNode }) {
	const router = useRouter();
	const pathname = usePathname();
	const { users } = useERPStore();
	const [currentUser, setCurrentUser] = useState<User | null>(null);

	const [stats, setStats] = useState<Stats>({ totalRevenue: 0, totalExpenses: 0, pendingPayables: 0, outstandingInvoice: 0 });
	const [expenses, setExpenses] = useState<Expense[]>([]);
	const [invoices, setInvoices] = useState<Invoice[]>([]);
	const [reconciliations, setReconciliations] = useState<Reconciliation[]>([]);
	const [transactions, setTransactions] = useState<Transaction[]>([]);
	const [journalEntries, setJournalEntries] = useState<JournalEntryLine[]>([]);
	const [budgetTargets, setBudgetTargets] = useState<BudgetTarget[]>([]);
	const [bankAccounts, setBankAccounts] = useState<BankAccountItem[]>([]);
	const [companies, setCompanies] = useState<AccountingCompany[]>([]);
	const [activeCompanyId, setActiveCompanyIdState] = useState<string>("");
	const [companiesLoaded, setCompaniesLoaded] = useState<boolean>(false);
	const [coaModeInfo, setCoaModeInfo] = useState<{ mode: "shared" | "independent" | "consolidated"; effectiveCoaCompanyId?: string }>({ mode: "independent" });
	const [loading, setLoading] = useState<boolean>(true);
	const [error, setError] = useState<string | null>(null);

	// Form Modals states
	const [showInvoiceModal, setShowInvoiceModal] = useState(false);
	const [showExpenseModal, setShowExpenseModal] = useState(false);
	const [showReconcileModal, setShowReconcileModal] = useState(false);

	// New records states
	const [newInvoice, setNewInvoice] = useState({
		customerName: "",
		customerEmail: "",
		amount: "",
		dueDate: "",
		description: ""
	});

	const [newExpense, setNewExpense] = useState({
		title: "",
		category: "Fleet Operations",
		amount: "",
		description: "",
		docType: "Quotation" as ExpenseDocumentType,
		supportingDocs: [] as ExpenseDocument[]
	});
	const [uploadingExpenseDoc, setUploadingExpenseDoc] = useState(false);

	const [newReconcile, setNewReconcile] = useState({
		title: "",
		type: "Shuttle",
		periodStart: "",
		periodEnd: "",
		expectedAmount: "",
		actualAmount: "",
		notes: ""
	});

	// Chart of Accounts (COA) state — loaded from tenant Neon DB
	const [accountsList, setAccountsList] = useState<COAAccount[]>([]);
	const [coaSearchQuery, setCoaSearchQuery] = useState("");
	const [coaFilterType, setCoaFilterType] = useState("All");
	const [showAddAccountModal, setShowAddAccountModal] = useState(false);
	const [newAccount, setNewAccount] = useState({
		code: "",
		name: "",
		type: "Assets",
		isDebit: "true",
		baseVal: ""
	});

	const [ledgerSearchQuery, setLedgerSearchQuery] = useState("");

	// Fetch accounting data from tenant-scoped Neon DB APIs + optional ERP microservice
	const fetchFinanceData = async () => {
		try {
			const [coaRes, jrnRes, bankRes, recRes, docRes] = await Promise.all([
				accountingFetch("/api/erp/accounting/coa").catch(() => null),
				accountingFetch("/api/erp/accounting/journals").catch(() => null),
				accountingFetch("/api/erp/accounting/bank-accounts").catch(() => null),
				accountingFetch("/api/erp/accounting/reconciliations").catch(() => null),
				accountingFetch("/api/erp/accounting/documents").catch(() => null),
			]);

			if (coaRes && coaRes.ok) {
				const coaData = await coaRes.json();
				if (Array.isArray(coaData.accounts)) {
					setAccountsList(coaData.accounts);
				}
				if (coaData.coaMode) {
					setCoaModeInfo({
						mode: coaData.coaMode,
						effectiveCoaCompanyId: coaData.effectiveCoaCompanyId,
					});
				}
			}

			if (jrnRes && jrnRes.ok) {
				const jrnData = await jrnRes.json();
				if (Array.isArray(jrnData.lines)) {
					setJournalEntries(jrnData.lines);
				}
			}

			if (bankRes && bankRes.ok) {
				const bankData = await bankRes.json();
				if (Array.isArray(bankData.accounts)) {
					setBankAccounts(bankData.accounts);
				}
			}

			if (recRes && recRes.ok) {
				const recData = await recRes.json();
				if (Array.isArray(recData.reconciliations)) {
					setReconciliations(recData.reconciliations);
				}
			}

			if (docRes && docRes.ok) {
				const docData = await docRes.json();
				const loadedInvs: Invoice[] = Array.isArray(docData.invoices) ? docData.invoices : [];
				const loadedExps: Expense[] = Array.isArray(docData.expenses) ? docData.expenses : [];
				setInvoices(loadedInvs);
				setExpenses(loadedExps);
				const totalRevenue = loadedInvs.filter(i => i.status === "Paid").reduce((s, i) => s + i.amount, 0);
				const outstandingInvoice = loadedInvs.filter(i => i.status !== "Paid" && i.status !== "Cancelled").reduce((s, i) => s + i.amount, 0);
				const totalExpenses = loadedExps.filter(e => e.status === "Disbursed").reduce((s, e) => s + e.amount, 0);
				const pendingPayables = loadedExps.filter(e => e.status === "Pending" || e.status === "Approved").reduce((s, e) => s + e.amount, 0);
				setStats({ totalRevenue, totalExpenses, pendingPayables, outstandingInvoice });
			}

			if (FINANCE_API_URL) {
				const timeoutSignal = AbortSignal.timeout(2500);
				const [statsRes, expRes, invRes, txRes] = await Promise.all([
					fetch(`${FINANCE_API_URL}/stats`, { signal: timeoutSignal }).catch(() => null),
					fetch(`${FINANCE_API_URL}/expenses`, { signal: timeoutSignal }).catch(() => null),
					fetch(`${FINANCE_API_URL}/invoices`, { signal: timeoutSignal }).catch(() => null),
					fetch(`${FINANCE_API_URL}/transactions`, { signal: timeoutSignal }).catch(() => null),
				]);

				if (statsRes && statsRes.ok) {
					setStats(await statsRes.json());
				}
				if (expRes && expRes.ok) {
					const expData = await expRes.json();
					if (Array.isArray(expData)) setExpenses(expData);
				}
				if (invRes && invRes.ok) {
					const invData = await invRes.json();
					if (Array.isArray(invData)) setInvoices(invData);
				}
				if (txRes && txRes.ok) {
					const txData = await txRes.json();
					if (Array.isArray(txData)) setTransactions(txData);
				}
			}

			setError(null);
		} catch (err: any) {
			setError(err?.message || "Failed to load accounting data");
		} finally {
			setLoading(false);
		}
	};

	const refreshCompanies = async () => {
		try {
			const res = await accountingFetch("/api/erp/accounting/companies").catch(() => null);
			if (res && res.ok) {
				const data = await res.json();
				const list: AccountingCompany[] = Array.isArray(data.companies) ? data.companies : [];
				setCompanies(list);
				const storedId = getActiveAccountingCompanyId();
				const validStored =
					storedId === "consolidated" ||
					list.some((c) => c.id === storedId && c.status !== "Archived");
				const resolvedId = validStored
					? storedId
					: String(data.primaryCompanyId || list[0]?.id || "");
				if (resolvedId) {
					setActiveAccountingCompanyId(resolvedId);
					setActiveCompanyIdState(resolvedId);
				}
			}
		} finally {
			setCompaniesLoaded(true);
		}
	};

	const setActiveCompanyId = (companyId: string) => {
		setActiveAccountingCompanyId(companyId);
		setActiveCompanyIdState(companyId);
	};

	useEffect(() => {
		const stored = localStorage.getItem("erp_current_user");
		if (stored) {
			setCurrentUser(JSON.parse(stored));
		}
		refreshCompanies();
	}, []);

	useEffect(() => {
		if (!companiesLoaded) return;
		fetchFinanceData();
	}, [companiesLoaded, activeCompanyId]);

	useEffect(() => {
		if (showInvoiceModal) {
			setShowInvoiceModal(false);
			router.push("/erp/accountant/invoices?create=true");
		}
	}, [showInvoiceModal, router]);

	// Actions
	const handleCreateInvoice = async (e: React.FormEvent) => {
		e.preventDefault();
		const amountNum = parseFloat(newInvoice.amount);
		if (isNaN(amountNum) || amountNum <= 0) {
			alert("Please enter a valid amount");
			return;
		}

		try {
			const res = await accountingFetch("/api/erp/accounting/documents", {
				method: "POST",
				body: JSON.stringify({
					kind: "invoice",
					customerName: newInvoice.customerName,
					customerEmail: newInvoice.customerEmail,
					amount: amountNum,
					dueDate: newInvoice.dueDate,
					description: newInvoice.description || undefined,
					actorName: currentUser?.name || "Billing Desk"
				})
			});
			const data = await res.json().catch(() => ({}));
			if (res.ok && data.success) {
				setShowInvoiceModal(false);
				setNewInvoice({ customerName: "", customerEmail: "", amount: "", dueDate: "", description: "" });
				await fetchFinanceData();
			} else {
				alert(data.error || "Failed to save invoice.");
			}
		} catch (err: any) {
			alert(err?.message || "Failed to save invoice.");
		}
	};

	const uploadExpenseDocument = async (file: File, docType: ExpenseDocumentType): Promise<ExpenseDocument> => {
		const formData = new FormData();
		formData.append("file", file);
		formData.append("folder", "accounting/expenses");
		if (typeof window !== "undefined") {
			const params = new URLSearchParams(window.location.search);
			const tenant = params.get("tenant") || localStorage.getItem("tenantSlug") || "";
			if (tenant) formData.append("tenantSlug", tenant);
		}
		try {
			const res = await fetch("/api/upload", { method: "POST", body: formData });
			if (res.ok) {
				const data = await res.json();
				const uploadedUrl = data.url || data.secure_url || data.data?.url;
				if (uploadedUrl) {
					return {
						id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
						docType,
						fileName: file.name,
						url: uploadedUrl,
						uploadedAt: new Date().toISOString()
					};
				}
			}
		} catch {
			// Fall back to local object URL when upload endpoint is unavailable in offline dev
		}
		return {
			id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
			docType,
			fileName: file.name,
			url: URL.createObjectURL(file),
			uploadedAt: new Date().toISOString()
		};
	};

	const handleAttachDisbursementReceipt = async (expenseId: string, file: File) => {
		const receiptDoc = await uploadExpenseDocument(file, "Payment Receipt");
		setExpenses(prev =>
			prev.map(exp => (exp.id === expenseId ? { ...exp, paymentReceipt: receiptDoc } : exp))
		);
	};

	const handleCreateExpense = async (e: React.FormEvent) => {
		e.preventDefault();
		const amountNum = parseFloat(newExpense.amount);
		if (isNaN(amountNum) || amountNum <= 0) {
			alert("Please enter a valid amount");
			return;
		}

		const requestedBy = currentUser?.name || "Employee";

		try {
			const res = await accountingFetch("/api/erp/accounting/documents", {
				method: "POST",
				body: JSON.stringify({
					kind: "expense",
					title: newExpense.title,
					category: newExpense.category,
					amount: amountNum,
					requestedBy,
					description: newExpense.description || undefined,
					supportingDocs: newExpense.supportingDocs
				})
			});
			const data = await res.json().catch(() => ({}));
			if (res.ok && data.success) {
				setShowExpenseModal(false);
				setNewExpense({ title: "", category: "Operations", amount: "", description: "", docType: "Quotation", supportingDocs: [] });
				await fetchFinanceData();
			} else {
				alert(data.error || "Failed to submit expense request.");
			}
		} catch (err: any) {
			alert(err?.message || "Failed to submit expense request.");
		}
	};

	const handleCreateReconciliation = async (e: React.FormEvent) => {
		e.preventDefault();
		const expectedNum = parseFloat(newReconcile.expectedAmount);
		const actualNum = parseFloat(newReconcile.actualAmount);
		if (isNaN(expectedNum) || isNaN(actualNum)) {
			alert("Please enter valid amount values");
			return;
		}

		const preparedBy = currentUser?.name || "Accountant";

		try {
			const res = await accountingFetch("/api/erp/accounting/reconciliations", {
				method: "POST",
				body: JSON.stringify({
					title: newReconcile.title,
					type: newReconcile.type,
					periodStart: newReconcile.periodStart,
					periodEnd: newReconcile.periodEnd,
					expectedAmount: expectedNum,
					actualAmount: actualNum,
					preparedBy,
					notes: newReconcile.notes || undefined
				})
			});
			const data = await res.json().catch(() => ({}));
			if (res.ok && data.success) {
				setShowReconcileModal(false);
				setNewReconcile({ title: "", type: "Shuttle", periodStart: "", periodEnd: "", expectedAmount: "", actualAmount: "", notes: "" });
				fetchFinanceData();
			} else {
				alert(data.error || "Failed to save reconciliation log.");
			}
		} catch (err: any) {
			alert(err?.message || "Failed to save reconciliation log.");
		}
	};

	const handleResolveReconciliation = async (id: string) => {
		try {
			const res = await accountingFetch("/api/erp/accounting/reconciliations", {
				method: "PATCH",
				body: JSON.stringify({ id, actorName: currentUser?.name || "Chief Accountant" })
			});
			if (res.ok) {
				fetchFinanceData();
			} else {
				const data = await res.json().catch(() => ({}));
				alert(data.error || "Failed to update reconciliation status.");
			}
		} catch (err: any) {
			alert(err?.message || "Failed to resolve reconciliation.");
		}
	};

	const handleUpdateInvoiceStatus = async (id: string, status: string) => {
		const inv = invoices.find(i => i.id === id);
		await accountingFetch("/api/erp/accounting/documents", {
			method: "PATCH",
			body: JSON.stringify({
				kind: "invoice",
				id,
				status,
				actorName: currentUser?.name || "Chief Accountant"
			})
		});

		if (inv && status === "Paid") {
			const today = new Date().toISOString().split("T")[0];
			const bankAcct = bankAccounts[0]?.chartAccount || "1000 - Cash and Bank";
			await createJournalEntry({
				entryDate: today,
				reference: `Invoice Payment ${inv.invoiceNumber}`,
				description: `Payment received from ${inv.customerName} for ${inv.invoiceNumber}`,
				sourceModule: "Billing",
				sourceId: inv.id,
				idempotencyKey: `inv-paid-${inv.id}`,
				lines: [
					{ accountName: bankAcct, debit: inv.amount, credit: 0, counterparty: inv.customerName },
					{ accountName: "1100 - Accounts Receivable", debit: 0, credit: inv.amount, counterparty: inv.customerName },
				],
			});
		}
		await fetchFinanceData();
	};

	const handleUpdateExpenseStatus = async (id: string, status: string) => {
		const exp = expenses.find(e => e.id === id);
		await accountingFetch("/api/erp/accounting/documents", {
			method: "PATCH",
			body: JSON.stringify({
				kind: "expense",
				id,
				status,
				actorName: currentUser?.name || "Chief Accountant"
			})
		});

		if (exp && status === "Disbursed") {
			const today = new Date().toISOString().split("T")[0];
			const bankAcct = bankAccounts[0]?.chartAccount || "1000 - Cash and Bank";
			await createJournalEntry({
				entryDate: today,
				reference: `Expense Disbursement ${exp.title}`,
				description: `Disbursement for ${exp.title} (${exp.category})`,
				sourceModule: "Expense",
				sourceId: exp.id,
				idempotencyKey: `exp-disbursed-${exp.id}`,
				lines: [
					{ accountName: `5000 - ${exp.category}`, debit: exp.amount, credit: 0, counterparty: exp.requestedBy },
					{ accountName: bankAcct, debit: 0, credit: exp.amount, counterparty: exp.requestedBy },
				],
			});
		}
		await fetchFinanceData();
	};

	// Format currency (Naira)
	const formatNaira = (amount: number) => {
		return new Intl.NumberFormat("en-NG", {
			style: "currency",
			currency: "NGN",
			minimumFractionDigits: 2
		}).format(amount);
	};

	const formatNairaShort = (val: number) => {
		const isNegative = val < 0;
		const absVal = Math.abs(val);
		let formatted = "";
		if (absVal >= 1000000) {
			formatted = `₦${(absVal / 1000000).toFixed(2)}M`;
		} else if (absVal >= 1000) {
			formatted = `₦${(absVal / 1000).toFixed(1)}k`;
		} else {
			formatted = `₦${absVal.toFixed(2)}`;
		}
		return isNegative ? `-${formatted}` : formatted;
	};

	const createJournalEntry = async (payload: CreateJournalPayload) => {
		try {
			const res = await accountingFetch("/api/erp/accounting/journals", {
				method: "POST",
				body: JSON.stringify({
					...payload,
					preparedBy: currentUser?.name || "Finance Preparer",
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.success) {
				return { ok: false, error: data.error || "Failed to create journal entry" };
			}
			await fetchFinanceData();
			return { ok: true, journalNumber: data.journalNumber };
		} catch (err: any) {
			return { ok: false, error: err?.message || "Failed to create journal entry" };
		}
	};

	const approveJournalEntry = async (journalId: string) => {
		try {
			const res = await accountingFetch("/api/erp/accounting/journals", {
				method: "PATCH",
				body: JSON.stringify({
					action: "approve",
					journalId,
					actorName: currentUser?.name || "Chief Accountant",
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.success) {
				return { ok: false, error: data.error || "Failed to approve journal entry" };
			}
			await fetchFinanceData();
			return { ok: true };
		} catch (err: any) {
			return { ok: false, error: err?.message || "Failed to approve journal entry" };
		}
	};

	const rejectJournalEntry = async (journalId: string, reason?: string) => {
		try {
			const res = await accountingFetch("/api/erp/accounting/journals", {
				method: "PATCH",
				body: JSON.stringify({
					action: "reject",
					journalId,
					reason,
					actorName: currentUser?.name || "Chief Accountant",
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.success) {
				return { ok: false, error: data.error || "Failed to reject journal entry" };
			}
			await fetchFinanceData();
			return { ok: true };
		} catch (err: any) {
			return { ok: false, error: err?.message || "Failed to reject journal entry" };
		}
	};

	const reverseJournalEntry = async (journalId: string, reason?: string) => {
		try {
			const res = await accountingFetch("/api/erp/accounting/journals", {
				method: "PATCH",
				body: JSON.stringify({
					action: "reverse",
					journalId,
					reason,
					actorName: currentUser?.name || "Accountant",
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.success) {
				return { ok: false, error: data.error || "Failed to reverse journal entry" };
			}
			await fetchFinanceData();
			return { ok: true };
		} catch (err: any) {
			return { ok: false, error: err?.message || "Failed to reverse journal entry" };
		}
	};

	const deleteJournalEntry = async (journalId: string) => {
		try {
			const actor = encodeURIComponent(currentUser?.name || "Accountant");
			const res = await accountingFetch(
				`/api/erp/accounting/journals?id=${encodeURIComponent(journalId)}&actorName=${actor}`,
				{ method: "DELETE" }
			);
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.success) {
				return { ok: false, error: data.error || "Failed to delete journal entry" };
			}
			await fetchFinanceData();
			return { ok: true };
		} catch (err: any) {
			return { ok: false, error: err?.message || "Failed to delete journal entry" };
		}
	};

	const createCoaAccount = async (payload: any) => {
		try {
			const res = await accountingFetch("/api/erp/accounting/coa", {
				method: "POST",
				body: JSON.stringify({
					...payload,
					actorName: currentUser?.name || "Accountant",
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.success) {
				return { ok: false, error: data.error || "Failed to create account" };
			}
			await fetchFinanceData();
			return { ok: true };
		} catch (err: any) {
			return { ok: false, error: err?.message || "Failed to create account" };
		}
	};

	const updateCoaAccount = async (payload: any) => {
		try {
			const res = await accountingFetch("/api/erp/accounting/coa", {
				method: "PUT",
				body: JSON.stringify({
					...payload,
					actorName: currentUser?.name || "Accountant",
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.success) {
				return { ok: false, error: data.error || "Failed to update account" };
			}
			await fetchFinanceData();
			return { ok: true };
		} catch (err: any) {
			return { ok: false, error: err?.message || "Failed to update account" };
		}
	};

	const deleteCoaAccount = async (code: string) => {
		try {
			const actor = encodeURIComponent(currentUser?.name || "Accountant");
			const res = await accountingFetch(
				`/api/erp/accounting/coa?code=${encodeURIComponent(code)}&actorName=${actor}`,
				{ method: "DELETE" }
			);
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.success) {
				return { ok: false, error: data.error || "Failed to delete account" };
			}
			await fetchFinanceData();
			return { ok: true };
		} catch (err: any) {
			return { ok: false, error: err?.message || "Failed to delete account" };
		}
	};

	// Chart of Accounts derived directly from Neon DB (with posted GL totals)
	const chartOfAccounts: COAAccount[] = accountsList.map((a: any) => ({
		id: a.id,
		code: a.code,
		name: a.name,
		type: a.type,
		normalBalance: a.normalBalance,
		isDebit: a.isDebit ?? a.normalBalance === "Debit",
		openingBalance: Number(a.openingBalance || 0),
		debit: Number(a.debit || 0),
		credit: Number(a.credit || 0),
		closingBalance: Number(a.closingBalance || 0),
		status: a.status || "Active"
	}));

	const getActiveTab = () => {
		if (pathname.includes("/coa")) return "coa";
		return "overview";
	};

	const activeTab = getActiveTab();
	const isClientsPage = pathname.includes("/billing") ||
		pathname.includes("/companies") ||
		pathname.includes("/expense") ||
		pathname.includes("/accounting") ||
		pathname.includes("/budget") ||
		pathname.includes("/reporting") ||
		pathname.includes("/fixed-assets") ||
		pathname.includes("/external-audit") ||
		pathname.includes("/clients") || 
		pathname.includes("/vendors") || 
		pathname.includes("/bills") || 
		pathname.includes("/debit-notes") || 
		pathname.includes("/bank-accounts") || 
		pathname.includes("/banking") || 
		pathname.includes("/products") || 
		pathname.includes("/product-stock") ||
		pathname.includes("/proposals") ||
		pathname.includes("/retainers") ||
		pathname.includes("/estimates") ||
		pathname.includes("/invoices") ||
		pathname.includes("/payments") ||
		pathname.includes("/credit-notes") ||
		pathname.includes("/journal-entries") ||
		pathname.includes("/recurring-journals") ||
		pathname.includes("/reconcile") ||
		pathname.includes("/budget-planner") ||
		pathname.includes("/period-close") ||
		pathname.includes("/audit-trail") ||
		pathname.includes("/finance-reports") ||
		pathname.includes("/ledger-summary") ||
		pathname.includes("/trial-balance") ||
		pathname.includes("/financial-position") ||
		pathname.includes("/aged-receivables") ||
		pathname.includes("/aged-payables") ||
		pathname.includes("/payment-processing") ||
		pathname.includes("/expenses") ||
		pathname.includes("/payment-payroll") ||
		pathname.includes("/payroll-payment-processing") ||
		pathname.includes("/statutory-remittances") ||
		pathname.includes("/employee-salaries") ||
		pathname.includes("/email-notification-recipients");

	const getHeaderContent = () => {
		switch (activeTab) {
			case "coa":
				return {
					title: "Chart of Accounts (COA)",
					desc: "Organize and manage your general ledger accounts, codes, classifications, and balance sides."
				};
			case "overview":
			default:
				return {
					title: "Finance Hub Overview",
					desc: "Manage corporate accounts, invoice approvals, cashbook reconciliations, and imprest distributions."
				};
		}
	};

	const headerContent = getHeaderContent();

	const activeCompany = companies.find((c) => c.id === activeCompanyId) || null;
	const isConsolidatedView = activeCompanyId === "consolidated";
	const isCompaniesPage = pathname.includes("/companies");

	return (
		<FinanceContext.Provider
			value={{
				currentUser,
				companies,
				activeCompanyId,
				activeCompany,
				isConsolidatedView,
				coaModeInfo,
				setActiveCompanyId,
				refreshCompanies,
				stats,
				expenses,
				invoices,
				reconciliations,
				transactions,
				journalEntries,
				setJournalEntries,
				budgetTargets,
				setBudgetTargets,
				bankAccounts,
				loading,
				error,
				accountsList,
				setAccountsList,
				chartOfAccounts,
				coaSearchQuery,
				setCoaSearchQuery,
				coaFilterType,
				setCoaFilterType,
				showAddAccountModal,
				setShowAddAccountModal,
				newAccount,
				setNewAccount,
				ledgerSearchQuery,
				setLedgerSearchQuery,
				showInvoiceModal,
				setShowInvoiceModal,
				showExpenseModal,
				setShowExpenseModal,
				showReconcileModal,
				setShowReconcileModal,
				newInvoice,
				setNewInvoice,
				newExpense,
				setNewExpense,
				newReconcile,
				setNewReconcile,
				fetchFinanceData,
				handleCreateInvoice,
				handleCreateExpense,
				handleCreateReconciliation,
				handleResolveReconciliation,
				handleUpdateInvoiceStatus,
				handleUpdateExpenseStatus,
				uploadExpenseDocument,
				handleAttachDisbursementReceipt,
				createJournalEntry,
				approveJournalEntry,
				rejectJournalEntry,
				reverseJournalEntry,
				deleteJournalEntry,
				createCoaAccount,
				updateCoaAccount,
				deleteCoaAccount,
				formatNaira,
				formatNairaShort
			}}
		>
			<RoleGuard allowedRoles={["admin", "md", "accountant", "accounts_payable", "accounts_receivable"]} requiredModule="accounting">
				<BusinessShell
					title="Finance & Accounting Hub"
					subtitle="Corporate financial governance, invoice management, cashbook reconciliations, and Chart of Accounts."
				>
				{companies.length > 0 && (
					<div className="mb-4 bg-white rounded-2xl px-4 py-3 border border-gray-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
						<div className="flex flex-wrap items-center gap-2.5">
							<span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
								Active Entity
							</span>
							<select
								value={activeCompanyId}
								onChange={(e) => setActiveCompanyId(e.target.value)}
								className="px-3 py-1.5 bg-slate-50 border border-gray-200 rounded-xl text-xs font-extrabold text-slate-800 outline-none focus:border-blue-500 cursor-pointer"
							>
								{companies
									.filter((c) => c.status !== "Archived")
									.map((c) => (
										<option key={c.id} value={c.id}>
											[{c.code}] {c.name} {c.isParent ? "(Parent)" : ""}
										</option>
									))}
								<option value="consolidated">
									Consolidated Group (All Subsidiaries)
								</option>
							</select>
							{activeCompany && !isConsolidatedView && (
								<>
									<span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-100 text-[10px] font-extrabold text-blue-700">
										{activeCompany.baseCurrency}
									</span>
									<span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600">
										{activeCompany.isParent
											? "Parent COA"
											: activeCompany.coaMode === "independent"
											? "Independent COA"
											: "Shared Group COA"}
									</span>
								</>
							)}
							{isConsolidatedView && (
								<span className="px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-extrabold text-amber-800">
									Consolidated Read-Only Rollup
								</span>
							)}
						</div>
						<div className="flex items-center gap-2">
							<button
								type="button"
								onClick={() => router.push("/erp/accountant/accounting/companies")}
								className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-gray-200 text-[11px] font-extrabold text-slate-700 cursor-pointer transition-colors"
							>
								Manage Subsidiaries ({companies.filter((c) => c.status !== "Archived").length})
							</button>
						</div>
					</div>
				)}
				{isConsolidatedView && !isCompaniesPage && (
					<div className="mb-4 px-4 py-2.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs font-semibold text-amber-900">
						Viewing Consolidated Group books across all active subsidiaries. Switch to a specific subsidiary above before posting journals, invoices, or expenses.
					</div>
				)}
				{isClientsPage ? (
					loading ? (
						<div className="py-20 flex justify-center items-center">
							<div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
						</div>
					) : isCompaniesPage ? (
						children
					) : (
						<React.Fragment key={activeCompanyId || "default"}>{children}</React.Fragment>
					)
				) : (
					<div className="flex flex-col gap-6">
						
						{/* Top Command Banner - Title & Subtitle block */}
						<div>
							<h2 className="text-[20px] font-black text-slate-800 tracking-tight">{headerContent.title}</h2>
							<p className="text-xs text-slate-455 font-semibold mt-1">
								{headerContent.desc}
							</p>
						</div>

						{loading ? (
							<div className="py-20 flex justify-center items-center">
								<div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
							</div>
						) : (
							<div className="flex flex-col gap-6" key={activeCompanyId || "default"}>
								{children}
							</div>
						)}

					</div>
				)}

				{/* MODAL 5: ADD ACCOUNT FORM */}
				{showAddAccountModal && (
					<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fadeIn">
						<div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-gray-100 flex flex-col overflow-hidden animate-slideUp">
							{/* Header */}
							<div className="flex justify-between items-center p-6 border-b border-gray-100 bg-slate-50/50">
								<div>
									<h3 className="font-extrabold text-slate-800 text-sm">Add New Ledger Account</h3>
									<p className="text-[10px] text-slate-450 mt-0.5 font-semibold">Integrate a new code into the Chart of Accounts</p>
								</div>
								<button
									onClick={() => setShowAddAccountModal(false)}
									className="w-7 h-7 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer text-sm font-bold border-none bg-transparent"
								>
									✕
								</button>
							</div>

							{/* Form Body */}
							<form
								onSubmit={async (e) => {
									e.preventDefault();
									if (!newAccount.code || !newAccount.name) {
										alert("Please fill in Code and Name fields.");
										return;
									}
									const baseNum = parseFloat(newAccount.baseVal) || 0;
									const res = await createCoaAccount({
										code: newAccount.code,
										name: newAccount.name,
										type: newAccount.type,
										isDebit: newAccount.isDebit === "true",
										openingBalance: baseNum
									});
									if (!res.ok) {
										alert(res.error || "Failed to register account");
										return;
									}
									setShowAddAccountModal(false);
									setNewAccount({ code: "", name: "", type: "Assets", isDebit: "true", baseVal: "" });
								}}
								className="p-6 flex flex-col gap-4 text-left"
							>
								{/* Account Code */}
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-450 uppercase">Account Code</label>
									<input
										type="text"
										placeholder="e.g. 1005"
										required
										value={newAccount.code}
										onChange={(e) => setNewAccount(prev => ({ ...prev, code: e.target.value }))}
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
									/>
								</div>

								{/* Account Name */}
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-455 uppercase">Account Name</label>
									<input
										type="text"
										placeholder="e.g. Apex Bank Account"
										required
										value={newAccount.name}
										onChange={(e) => setNewAccount(prev => ({ ...prev, name: e.target.value }))}
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
									/>
								</div>

								{/* Account Type */}
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-450 uppercase">Account Type</label>
									<select
										value={newAccount.type}
										onChange={(e) => setNewAccount(prev => ({ ...prev, type: e.target.value }))}
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
									>
										<option value="Assets">Assets</option>
										<option value="Liabilities">Liabilities</option>
										<option value="Equity">Equity</option>
										<option value="Income">Income (Revenue)</option>
										<option value="Expenses">Expenses</option>
									</select>
								</div>

								{/* Balance Type (Debit / Credit) */}
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-450 uppercase">Normal Balance side</label>
									<select
										value={newAccount.isDebit}
										onChange={(e) => setNewAccount(prev => ({ ...prev, isDebit: e.target.value }))}
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
									>
										<option value="true">Debit Side (Asset / Expense)</option>
										<option value="false">Credit Side (Liability / Equity / Revenue)</option>
									</select>
								</div>

								{/* Base Balance */}
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-450 uppercase">Initial Balance (NGN)</label>
									<input
										type="number"
										step="0.01"
										placeholder="e.g. 500000"
										value={newAccount.baseVal}
										onChange={(e) => setNewAccount(prev => ({ ...prev, baseVal: e.target.value }))}
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
									/>
								</div>

								{/* Actions */}
								<div className="flex justify-end gap-2.5 mt-2 pt-4 border-t border-gray-100">
									<button
										type="button"
										onClick={() => setShowAddAccountModal(false)}
										className="px-4 py-2 border border-gray-200 hover:bg-slate-50 text-slate-500 rounded-xl text-xs font-bold transition-all cursor-pointer bg-white"
									>
										Cancel
									</button>
									<button
										type="submit"
										className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-extrabold transition-all cursor-pointer shadow-sm shadow-blue-500/10 border-none"
									>
										Register Account
									</button>
								</div>
							</form>
						</div>
					</div>
				)}

				{/* MODAL 1: CREATE INVOICE REDIRECT HANDLER */}
				{showInvoiceModal && (
					<React.Fragment>
						{/* Redirecting to document invoice modal on invoices page */}
					</React.Fragment>
				)}

				{/* MODAL 2: REQUEST IMPREST */}
				{showExpenseModal && (
					<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-fadeIn">
						<div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-md w-full flex flex-col gap-4">
							<div className="flex justify-between items-center pb-2 border-b border-gray-100">
								<h3 className="font-black text-slate-800 text-md">Request Imprest / Expense</h3>
								<button onClick={() => setShowExpenseModal(false)} className="text-slate-400 hover:text-slate-700 font-extrabold text-sm border-none bg-transparent">✕</button>
							</div>
							<form onSubmit={handleCreateExpense} className="flex flex-col gap-3">
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-450 uppercase">Imprest Title</label>
									<input
										type="text"
										required
										value={newExpense.title}
										onChange={(e) => setNewExpense({ ...newExpense, title: e.target.value })}
										placeholder="e.g. Fuel purchase for staff bus hiace"
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
									/>
								</div>
								<div className="grid grid-cols-2 gap-3">
									<div className="flex flex-col gap-1">
										<label className="text-[10px] font-bold text-slate-450 uppercase">Category</label>
										<select
											value={newExpense.category}
											onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
											className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
										>
											<option value="Fleet Operations">Fleet Operations</option>
											<option value="Office Administration">Office Administration</option>
											<option value="Petty Cash">Petty Cash</option>
											<option value="Travel & Logistics">Travel & Logistics</option>
										</select>
									</div>
									<div className="flex flex-col gap-1">
										<label className="text-[10px] font-bold text-slate-450 uppercase">Amount (NGN)</label>
										<input
											type="number"
											required
											min="1"
											step="0.01"
											value={newExpense.amount}
											onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })}
											placeholder="15000"
											className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
										/>
									</div>
								</div>
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-450 uppercase">Expense Description</label>
									<textarea
										rows={3}
										value={newExpense.description}
										onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
										placeholder="Spare parts replacement for Hiace Staff Bus"
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold resize-none"
									/>
								</div>
								<div className="flex flex-col gap-2 pt-2 border-t border-gray-100">
									<label className="text-[10px] font-bold text-slate-450 uppercase">
										Supporting Documents (Quotation / Proforma / Invoice / Receipt)
									</label>
									<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
										<select
											value={newExpense.docType}
											onChange={(e) => setNewExpense({ ...newExpense, docType: e.target.value as ExpenseDocumentType })}
											className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
										>
											<option value="Quotation">Quotation</option>
											<option value="Proforma Invoice">Proforma Invoice</option>
											<option value="Supplier Invoice">Supplier Invoice</option>
											<option value="Receipt">Receipt</option>
											<option value="Other">Other</option>
										</select>
										<label className="px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-dashed border-gray-300 text-xs rounded-xl text-slate-700 font-bold text-center cursor-pointer transition-colors">
											{uploadingExpenseDoc ? "Uploading..." : "+ Attach File"}
											<input
												type="file"
												accept=".pdf,.png,.jpg,.jpeg,.webp"
												disabled={uploadingExpenseDoc}
												className="hidden"
												onChange={async (e) => {
													const file = e.target.files?.[0];
													if (!file) return;
													setUploadingExpenseDoc(true);
													try {
														const uploaded = await uploadExpenseDocument(file, newExpense.docType);
														setNewExpense((prev: any) => ({
															...prev,
															supportingDocs: [...(prev.supportingDocs || []), uploaded]
														}));
													} finally {
														setUploadingExpenseDoc(false);
														e.target.value = "";
													}
												}}
											/>
										</label>
									</div>
									{newExpense.supportingDocs?.length > 0 && (
										<div className="flex flex-wrap gap-1.5 mt-1">
											{newExpense.supportingDocs.map((doc: ExpenseDocument) => (
												<span
													key={doc.id}
													className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-100 text-[11px] font-bold text-blue-700"
												>
													<span>{doc.docType}: {doc.fileName}</span>
													<button
														type="button"
														onClick={() =>
															setNewExpense((prev: any) => ({
																...prev,
																supportingDocs: prev.supportingDocs.filter((d: ExpenseDocument) => d.id !== doc.id)
															}))
														}
														className="text-blue-500 hover:text-blue-800 bg-transparent border-none cursor-pointer font-black"
													>
														×
													</button>
												</span>
											))}
										</div>
									)}
								</div>
								<div className="flex justify-end gap-2 mt-4 pt-4 border-t border-gray-100">
									<button type="button" onClick={() => setShowExpenseModal(false)} className="px-4 py-2 border border-gray-200 text-slate-500 rounded-xl text-xs font-bold hover:bg-slate-50 bg-white">Cancel</button>
									<button type="submit" className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold border-none cursor-pointer">Submit Request</button>
								</div>
							</form>
						</div>
					</div>
				)}

				{/* MODAL 3: LOG BANK RECONCILIATION */}
				{showReconcileModal && (
					<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-fadeIn">
						<div className="bg-white rounded-3xl p-6 shadow-xl border border-gray-100 max-w-md w-full flex flex-col gap-4">
							<div className="flex justify-between items-center pb-2 border-b border-gray-100">
								<h3 className="font-black text-slate-800 text-md">New Reconciliation Log</h3>
								<button onClick={() => setShowReconcileModal(false)} className="text-slate-400 hover:text-slate-700 font-extrabold text-sm border-none bg-transparent">✕</button>
							</div>
							<form onSubmit={handleCreateReconciliation} className="flex flex-col gap-3">
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-450 uppercase">Reconciliation Title</label>
									<input
										type="text"
										required
										value={newReconcile.title}
										onChange={(e) => setNewReconcile({ ...newReconcile, title: e.target.value })}
										placeholder="e.g. W28 GTBank Cashbook Match"
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
									/>
								</div>
								<div className="grid grid-cols-2 gap-3">
									<div className="flex flex-col gap-1">
										<label className="text-[10px] font-bold text-slate-450 uppercase">Reconcile Type</label>
										<select
											value={newReconcile.type}
											onChange={(e) => setNewReconcile({ ...newReconcile, type: e.target.value })}
											className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
										>
											<option value="Shuttle">Shuttle Services</option>
											<option value="KHLC">KHLC Operations</option>
											<option value="Rental Bus">Rental Bus</option>
											<option value="General Ops">General Operations</option>
										</select>
									</div>
									<div className="flex flex-col gap-1">
										<label className="text-[10px] font-bold text-slate-455 uppercase">Expected Amount (NGN)</label>
										<input
											type="number"
											required
											value={newReconcile.expectedAmount}
											onChange={(e) => setNewReconcile({ ...newReconcile, expectedAmount: e.target.value })}
											placeholder="expected from cashbook"
											className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
										/>
									</div>
								</div>
								<div className="grid grid-cols-2 gap-3">
									<div className="flex flex-col gap-1">
										<label className="text-[10px] font-bold text-slate-450 uppercase">Actual Bank Amount (NGN)</label>
										<input
											type="number"
											required
											value={newReconcile.actualAmount}
											onChange={(e) => setNewReconcile({ ...newReconcile, actualAmount: e.target.value })}
											placeholder="actual from statement"
											className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
										/>
									</div>
									<div className="flex flex-col gap-1">
										<label className="text-[10px] font-bold text-slate-455 uppercase">Period Start</label>
										<input
											type="date"
											required
											value={newReconcile.periodStart}
											onChange={(e) => setNewReconcile({ ...newReconcile, periodStart: e.target.value })}
											className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
										/>
									</div>
								</div>
								<div className="grid grid-cols-2 gap-3">
									<div className="flex flex-col gap-1">
										<label className="text-[10px] font-bold text-slate-455 uppercase">Period End</label>
										<input
											type="date"
											required
											value={newReconcile.periodEnd}
											onChange={(e) => setNewReconcile({ ...newReconcile, periodEnd: e.target.value })}
											className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold"
										/>
									</div>
								</div>
								<div className="flex flex-col gap-1">
									<label className="text-[10px] font-bold text-slate-450 uppercase">Notes</label>
									<textarea
										rows={2}
										value={newReconcile.notes}
										onChange={(e) => setNewReconcile({ ...newReconcile, notes: e.target.value })}
										placeholder="Add reconciliation comments"
										className="px-3 py-2 bg-gray-50 border border-gray-200 text-xs rounded-xl focus:outline-none focus:border-blue-500 text-slate-800 font-semibold resize-none"
									/>
								</div>
								<div className="flex justify-end gap-2 mt-4 pt-4 border-t border-gray-100">
									<button type="button" onClick={() => setShowReconcileModal(false)} className="px-4 py-2 border border-gray-200 text-slate-500 rounded-xl text-xs font-bold hover:bg-slate-50 bg-white">Cancel</button>
									<button type="submit" className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold border-none cursor-pointer">Save Log</button>
								</div>
							</form>
						</div>
					</div>
				)}
				</BusinessShell>
			</RoleGuard>
		</FinanceContext.Provider>
	);
}
