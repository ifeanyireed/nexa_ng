import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

function applyHeader(doc: jsPDF, title: string, subtitle: string) {
  doc.setFillColor(13, 148, 136);
  doc.rect(0, 0, 595, 76, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.setFont("helvetica", "bold");
  doc.text(title, 36, 36);
  doc.setFontSize(9.5);
  doc.setFont("helvetica", "normal");
  doc.text(subtitle, 36, 56);
}

export function exportFeeProposalPdf(params: {
  tenantSlug: string;
  projectTitle: string;
  projectCode: string;
  clientName: string;
  contractValue: number;
  milestones: Array<{
    label: string;
    amount: number;
    vatAmount: number;
    whtAmount: number;
    netReceivable: number;
    status: string;
  }>;
}): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const dateStr = new Date().toISOString().slice(0, 10);
  applyHeader(
    doc,
    `Fee Schedule & Proposal — ${params.projectCode}`,
    `Client: ${params.clientName}  |  Project: ${params.projectTitle}  |  Date: ${dateStr}`
  );

  autoTable(doc, {
    startY: 96,
    head: [["Milestone", "Fee (NGN)", "VAT 7.5%", "WHT", "Net Receivable", "Status"]],
    body: params.milestones.map((m) => [
      m.label,
      m.amount.toLocaleString(),
      m.vatAmount.toLocaleString(),
      m.whtAmount.toLocaleString(),
      m.netReceivable.toLocaleString(),
      m.status.toUpperCase(),
    ]),
    theme: "grid",
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 36, right: 36 },
  });

  doc.save(`aec-fee-schedule-${params.projectCode}-${dateStr}.pdf`);
}

export function exportVariationOrderPdf(params: {
  voNumber: string;
  projectCode: string;
  projectTitle: string;
  title: string;
  description: string;
  feeDelta: number;
  daysDelta: number;
  status: string;
  approvedBy?: string;
}): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const dateStr = new Date().toISOString().slice(0, 10);
  applyHeader(
    doc,
    `Variation Order ${params.voNumber}`,
    `Project: ${params.projectCode} — ${params.projectTitle}  |  Status: ${params.status.toUpperCase()}  |  ${dateStr}`
  );

  autoTable(doc, {
    startY: 96,
    head: [["Field", "Details"]],
    body: [
      ["Variation Title", params.title],
      ["Scope Change Description", params.description || "—"],
      ["Fee Impact (NGN)", `NGN ${Number(params.feeDelta || 0).toLocaleString()}`],
      ["Schedule Impact", `${params.daysDelta || 0} calendar days`],
      ["Approval Status", params.status.toUpperCase()],
      ["Approved By", params.approvedBy || "Pending Sign-Off"],
    ],
    theme: "grid",
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 36, right: 36 },
  });

  doc.save(`aec-vo-${params.voNumber}-${dateStr}.pdf`);
}

export function exportTransmittalPdf(params: {
  transmittalNo: string;
  projectCode: string;
  projectTitle: string;
  recipientName: string;
  recipientEmail: string;
  purpose: string;
  drawings: Array<{ drawingNo: string; title: string; revCode: string; status: string }>;
}): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const dateStr = new Date().toISOString().slice(0, 10);
  applyHeader(
    doc,
    `Drawing Transmittal ${params.transmittalNo}`,
    `Project: ${params.projectCode} — ${params.projectTitle}  |  Purpose: ${params.purpose.replace(/_/g, " ").toUpperCase()}  |  ${dateStr}`
  );

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  doc.text(`To: ${params.recipientName} (${params.recipientEmail})`, 36, 98);

  autoTable(doc, {
    startY: 114,
    head: [["Drawing No.", "Title", "Revision", "Status"]],
    body: params.drawings.map((d) => [d.drawingNo, d.title, d.revCode, d.status.toUpperCase()]),
    theme: "grid",
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 36, right: 36 },
  });

  doc.save(`aec-transmittal-${params.transmittalNo}-${dateStr}.pdf`);
}

export function exportSiteReportPdf(params: {
  reportNo: string;
  projectCode: string;
  projectTitle: string;
  visitDate: string;
  weather: string;
  workforceCount: number;
  summary: string;
  observations: string;
  preparedBy: string;
}): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  applyHeader(
    doc,
    `Site Inspection Report ${params.reportNo}`,
    `Project: ${params.projectCode} — ${params.projectTitle}  |  Visit: ${params.visitDate}`
  );

  autoTable(doc, {
    startY: 96,
    head: [["Inspection Item", "Record"]],
    body: [
      ["Visit Date", params.visitDate],
      ["Weather Conditions", params.weather || "Clear"],
      ["Site Workforce Headcount", String(params.workforceCount || 0)],
      ["Prepared By", params.preparedBy || "Resident Architect / Engineer"],
      ["Executive Summary", params.summary],
      ["Site Observations & NCNs", params.observations || "None recorded"],
    ],
    theme: "grid",
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 36, right: 36 },
  });

  doc.save(`aec-site-report-${params.reportNo}.pdf`);
}

export function exportIpcCertificatePdf(params: {
  ipcNumber: string;
  projectCode: string;
  projectTitle: string;
  contractorName: string;
  grossValuation: number;
  previousCertified: number;
  retentionDeducted: number;
  advanceRecovery: number;
  vatAmount: number;
  whtAmount: number;
  netPayable: number;
  qsVerifiedBy: string;
  principalCertifiedBy: string;
  status: string;
}): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const dateStr = new Date().toISOString().slice(0, 10);
  applyHeader(
    doc,
    `Interim Payment Certificate — ${params.ipcNumber}`,
    `Project: ${params.projectCode} — ${params.projectTitle}  |  Status: ${params.status.toUpperCase()}  |  ${dateStr}`
  );

  autoTable(doc, {
    startY: 96,
    head: [["Valuation Component", "Amount (NGN)"]],
    body: [
      ["Contractor", params.contractorName],
      ["Gross Cumulative Valuation", params.grossValuation.toLocaleString()],
      ["Less: Previous Certified", `(${params.previousCertified.toLocaleString()})`],
      ["Less: Retention Deducted", `(${params.retentionDeducted.toLocaleString()})`],
      ["Less: Advance Payment Recovery", `(${params.advanceRecovery.toLocaleString()})`],
      ["Add: FIRS VAT (7.5%)", params.vatAmount.toLocaleString()],
      ["Less: Withholding Tax (WHT)", `(${params.whtAmount.toLocaleString()})`],
      ["NET AMOUNT CERTIFIED FOR PAYMENT", `NGN ${params.netPayable.toLocaleString()}`],
      ["QS Verified By", params.qsVerifiedBy || "Pending"],
      ["Principal Certified By", params.principalCertifiedBy || "Pending"],
    ],
    theme: "grid",
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 36, right: 36 },
  });

  doc.save(`aec-ipc-${params.ipcNumber}-${dateStr}.pdf`);
}

export function exportStudioPnlPdf(params: {
  tenantSlug: string;
  rows: Array<{
    code: string;
    title: string;
    contractValue: number;
    invoicedRevenue: number;
    laborCost: number;
    expensesCost: number;
    subconsultantCost: number;
    netMargin: number;
  }>;
}): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const dateStr = new Date().toISOString().slice(0, 10);
  doc.setFillColor(13, 148, 136);
  doc.rect(0, 0, 842, 70, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("Ofia AEC Practice — Studio Project P&L Summary", 36, 34);
  doc.setFontSize(9.5);
  doc.setFont("helvetica", "normal");
  doc.text(`Tenant: ${params.tenantSlug}  |  Generated: ${dateStr}`, 36, 54);

  autoTable(doc, {
    startY: 88,
    head: [["Code", "Project", "Contract (NGN)", "Invoiced", "Labor Cost", "Expenses", "Sub-Consultants", "Net Margin"]],
    body: params.rows.map((r) => [
      r.code,
      r.title,
      r.contractValue.toLocaleString(),
      r.invoicedRevenue.toLocaleString(),
      r.laborCost.toLocaleString(),
      r.expensesCost.toLocaleString(),
      r.subconsultantCost.toLocaleString(),
      r.netMargin.toLocaleString(),
    ]),
    theme: "striped",
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 36, right: 36 },
  });

  doc.save(`aec-studio-pnl-${params.tenantSlug}-${dateStr}.pdf`);
}
