import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { VoiceAnalyticsPayload } from "@/lib/voice-client";

export function exportVoiceExecutivePdf(data: VoiceAnalyticsPayload): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const dateStr = new Date().toISOString().slice(0, 10);

  doc.setFillColor(0, 105, 255);
  doc.rect(0, 0, 595, 76, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("Ofia Voice AI Executive & Unit-Economics Report", 36, 36);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Tenant: ${data.tenantSlug}  |  Plan: ${data.planName} (${data.planTier})  |  Generated: ${dateStr}`,
    36,
    56
  );

  const s = data.summary;
  autoTable(doc, {
    startY: 96,
    head: [["Metric", "Value", "Notes"]],
    body: [
      ["Total Call Sessions", String(s.totalCalls), `${s.inboundCalls} inbound / ${s.outboundCalls} outbound`],
      ["Connected Billable Minutes", `${s.connectedMinutes} mins`, `${data.usage.usedMinutes}/${data.usage.includedMinutes} monthly allowance`],
      ["Task Completion Rate", `${s.taskCompletionRatePct}%`, "Orders, bookings & qualified leads"],
      ["Human Transfer Rate", `${s.humanTransferRatePct}%`, "Warm escalations to staff"],
      ["Total Voice Cost", `NGN ${s.totalCostNgn.toLocaleString()}`, "Provider + AI inference"],
      ["Cost per Connected Minute", `NGN ${s.costPerConnectedMinuteNgn.toLocaleString()}`, "Unit economics"],
      ["Interactive Sales Demos", `${s.demoSessionsCount} sessions`, `${s.demoLeadsConverted} converted to CRM leads`],
      ["Attributed Voice Revenue", `NGN ${s.voiceRevenueAttributedNgn.toLocaleString()}`, "Voice orders & dispatch bookings"],
    ],
    theme: "grid",
    headStyles: { fillColor: [0, 105, 255], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 36, right: 36 },
  });

  const afterSummaryY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 20 : 380;

  if (data.byAgent.length > 0) {
    autoTable(doc, {
      startY: afterSummaryY,
      head: [["AI Employee", "Vertical", "Role", "Calls", "Mins", "Completed", "Transfers"]],
      body: data.byAgent.map((a) => [
        a.agentName,
        a.vertical,
        a.roleType,
        String(a.calls),
        String(a.connectedMinutes),
        String(a.completedTasks),
        String(a.transfers),
      ]),
      theme: "striped",
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
      bodyStyles: { fontSize: 8.5 },
      margin: { left: 36, right: 36 },
    });
  }

  doc.save(`ofia-voice-executive-report-${data.tenantSlug}-${dateStr}.pdf`);
}
