"use client";

import React, { createContext, useContext } from "react";
import { User } from "@/lib/erp-store";

export type ExpenseDocumentType =
	| "Quotation"
	| "Proforma Invoice"
	| "Supplier Invoice"
	| "Receipt"
	| "Payment Receipt"
	| "Other";

export interface ExpenseDocument {
	id: string;
	docType: ExpenseDocumentType;
	fileName: string;
	url: string;
	uploadedAt: string;
}

export interface Expense {
	id: string;
	title: string;
	category: string;
	amount: number;
	status: string;
	requestedBy: string;
	approvedBy?: string;
	description?: string;
	supportingDocs?: ExpenseDocument[];
	paymentReceipt?: ExpenseDocument;
	createdAt: string;
}

export interface Invoice {
	id: string;
	invoiceNumber: string;
	customerName: string;
	customerEmail: string;
	amount: number;
	dueDate: string;
	status: string;
	description?: string;
	createdAt: string;
}

export interface Reconciliation {
	id: string;
	bankAccountId?: string;
	title: string;
	type: string;
	periodStart: string;
	periodEnd: string;
	expectedAmount: number;
	actualAmount: number;
	discrepancy: number;
	status: string;
	preparedBy: string;
	notes?: string;
	createdAt: string;
}

export interface Transaction {
	id: string;
	referenceId?: string;
	type: string; // "Credit" or "Debit"
	category: string;
	amount: number;
	date: string;
	description?: string;
	createdAt: string;
}

export interface Stats {
	totalRevenue: number;
	totalExpenses: number;
	pendingPayables: number;
	outstandingInvoice: number;
}

export interface JournalEntryLine {
	id: string;
	journalId?: string;
	date: string;
	accountCode?: string;
	accountName: string;
	reference: string;
	debit: number;
	credit: number;
	originalDebit?: number;
	originalCredit?: number;
	currency?: string;
	exchangeRate?: number;
	companyId?: string;
	department?: string;
	project?: string;
	costCentre?: string;
	sourceModule?: string;
	sourceId?: string;
	status?: "Draft" | "Pending Approval" | "Posted" | "Rejected" | "Reversed";
	preparedBy?: string;
	approvedBy?: string;
	approvedAt?: string;
	reversedJournalId?: string;
}

export interface BudgetTarget {
	id: string;
	fiscalYear: string;
	granularity: "Monthly" | "Quarterly" | "Annual";
	department: string;
	project: string;
	coaAccount: string;
	accountType: "Revenue" | "Expense" | "CapEx (Fixed Asset)";
	owner: string;
	priorYearActual: number;
	plannedAmount: number;
	committedAmount: number;
	version: string;
	status: "Draft" | "Submitted" | "Consolidated" | "Approved Baseline";
}

export interface COAAccount {
	id?: string;
	code: string;
	name: string;
	type: string;
	normalBalance?: string;
	isDebit?: boolean;
	openingBalance?: number;
	debit: number;
	credit: number;
	closingBalance?: number;
	status: string;
}

export interface BankAccountItem {
	id: string;
	bankName: string;
	accountNumber?: string;
	holderName?: string;
	accountType: string;
	chartAccount: string;
	currency: string;
	balance: number;
	status: string;
}

export interface AccountingCompany {
	id: string;
	code: string;
	name: string;
	legalName?: string;
	rcNumber?: string;
	tin?: string;
	baseCurrency: string;
	fiscalYearStartMonth: number;
	coaMode: "shared" | "independent";
	isParent: boolean;
	status: string;
	description?: string;
	counts?: {
		coa: number;
		journals: number;
		invoices: number;
		expenses: number;
		banks: number;
	};
}

export interface CreateJournalPayload {
	entryDate: string;
	reference: string;
	description?: string;
	currency?: string;
	exchangeRate?: number;
	rateDate?: string;
	rateSource?: string;
	companyId?: string;
	sourceModule?: string;
	sourceId?: string;
	idempotencyKey?: string;
	lines: Array<{
		accountCode?: string;
		accountName: string;
		description?: string;
		debit: number;
		credit: number;
		department?: string;
		project?: string;
		costCentre?: string;
		counterparty?: string;
	}>;
}

interface FinanceContextType {
	currentUser: User | null;
	companies: AccountingCompany[];
	activeCompanyId: string;
	activeCompany: AccountingCompany | null;
	isConsolidatedView: boolean;
	coaModeInfo: { mode: "shared" | "independent" | "consolidated"; effectiveCoaCompanyId?: string };
	setActiveCompanyId: (companyId: string) => void;
	refreshCompanies: () => Promise<void>;
	stats: Stats;
	expenses: Expense[];
	invoices: Invoice[];
	reconciliations: Reconciliation[];
	transactions: Transaction[];
	journalEntries: JournalEntryLine[];
	setJournalEntries: React.Dispatch<React.SetStateAction<JournalEntryLine[]>>;
	budgetTargets: BudgetTarget[];
	setBudgetTargets: React.Dispatch<React.SetStateAction<BudgetTarget[]>>;
	bankAccounts: BankAccountItem[];
	loading: boolean;
	error: string | null;
	
	// COA state
	accountsList: any[];
	setAccountsList: React.Dispatch<React.SetStateAction<any[]>>;
	chartOfAccounts: COAAccount[];
	coaSearchQuery: string;
	setCoaSearchQuery: (q: string) => void;
	coaFilterType: string;
	setCoaFilterType: (t: string) => void;
	showAddAccountModal: boolean;
	setShowAddAccountModal: (show: boolean) => void;
	newAccount: any;
	setNewAccount: React.Dispatch<React.SetStateAction<any>>;

	// Ledger state
	ledgerSearchQuery: string;
	setLedgerSearchQuery: (q: string) => void;

	// Modal states
	showInvoiceModal: boolean;
	setShowInvoiceModal: (show: boolean) => void;
	showExpenseModal: boolean;
	setShowExpenseModal: (show: boolean) => void;
	showReconcileModal: boolean;
	setShowReconcileModal: (show: boolean) => void;

	// Form input states
	newInvoice: any;
	setNewInvoice: React.Dispatch<React.SetStateAction<any>>;
	newExpense: any;
	setNewExpense: React.Dispatch<React.SetStateAction<any>>;
	newReconcile: any;
	setNewReconcile: React.Dispatch<React.SetStateAction<any>>;

	// Action triggers
	fetchFinanceData: () => Promise<void>;
	handleCreateInvoice: (e: React.FormEvent) => Promise<void>;
	handleCreateExpense: (e: React.FormEvent) => Promise<void>;
	handleCreateReconciliation: (e: React.FormEvent) => Promise<void>;
	handleResolveReconciliation: (id: string) => Promise<void>;
	handleUpdateInvoiceStatus: (id: string, status: string) => Promise<void>;
	handleUpdateExpenseStatus: (id: string, status: string) => Promise<void>;
	uploadExpenseDocument: (file: File, docType: ExpenseDocumentType) => Promise<ExpenseDocument>;
	handleAttachDisbursementReceipt: (expenseId: string, file: File) => Promise<void>;

	// Accounting DB Actions
	createJournalEntry: (payload: CreateJournalPayload) => Promise<{ ok: boolean; error?: string; journalNumber?: string }>;
	approveJournalEntry: (journalId: string) => Promise<{ ok: boolean; error?: string }>;
	rejectJournalEntry: (journalId: string, reason?: string) => Promise<{ ok: boolean; error?: string }>;
	reverseJournalEntry: (journalId: string, reason?: string) => Promise<{ ok: boolean; error?: string }>;
	deleteJournalEntry: (journalId: string) => Promise<{ ok: boolean; error?: string }>;
	createCoaAccount: (payload: any) => Promise<{ ok: boolean; error?: string }>;
	updateCoaAccount: (payload: any) => Promise<{ ok: boolean; error?: string }>;
	deleteCoaAccount: (code: string) => Promise<{ ok: boolean; error?: string }>;

	formatNaira: (amount: number) => string;
	formatNairaShort: (amount: number) => string;
}

export const FinanceContext = createContext<FinanceContextType | null>(null);

export function useFinance() {
	const context = useContext(FinanceContext);
	if (!context) {
		throw new Error("useFinance must be used within a FinanceProvider");
	}
	return context;
}
