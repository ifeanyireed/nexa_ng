import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { SocialAnalyticsFunnel, SocialOverviewPayload } from "@/lib/social-client";

export function exportSocialExecutivePdf(
  funnel: SocialAnalyticsFunnel,
  overview?: SocialOverviewPayload | null
): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const dateStr = new Date().toISOString().slice(0, 10);

  // Header Band
  doc.setFillColor(225, 29, 72);
  doc.rect(0, 0, 595, 76, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("Ofia Social Media Executive Report", 36, 36);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Tenant: ${funnel.tenantSlug}  |  Plan: ${overview?.planTier || "GROWTH"}  |  Generated: ${dateStr}`,
    36,
    56
  );

  // Funnel Summary Table
  const s = funnel.summary;
  autoTable(doc, {
    startY: 96,
    head: [["Funnel Metric", "Value", "Attribution Source"]],
    body: [
      ["Impressions / Reach", `${s.impressions.toLocaleString()} / ${s.reach.toLocaleString()}`, "30-Day Channel Analytics"],
      ["Engagements (Rate)", `${s.engagements.toLocaleString()} (${s.engagementRatePct}%)`, "Likes, Comments & Shares"],
      ["Link-in-Bio Clicks", s.bioClicks.toLocaleString(), "/bio/[tenantSlug]"],
      ["Employee Advocacy Clicks", s.advocacyClicks.toLocaleString(), "Staff UTM Share Links"],
      ["Total Tracked Link Clicks", s.totalLinkClicks.toLocaleString(), "Combined Social Traffic"],
      ["Social CRM Leads", s.socialLeads.toLocaleString(), "Unified Inbox + Bio Leads"],
      ["Verified Paid Orders", s.verifiedOrders.toLocaleString(), "Shop & Accounting Invoices"],
      ["Verified Social Revenue", `NGN ${s.verifiedRevenue.toLocaleString()}`, "Paid Commerce & Invoices"],
      ["Paid Ad Spend", `NGN ${s.totalAdSpend.toLocaleString()}`, "Social Ad Spends"],
      ["Creator Commissions", `NGN ${s.creatorCommissions.toLocaleString()}`, "Affiliate Campaigns"],
      ["Blended ROAS", `${s.roas}x`, "Verified Revenue / Total Investment"],
    ],
    theme: "grid",
    headStyles: { fillColor: [225, 29, 72], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 36, right: 36 },
  });

  const afterSummaryY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 20 : 400;

  // Channel Breakdown
  if (funnel.byPlatform.length > 0) {
    autoTable(doc, {
      startY: afterSummaryY,
      head: [["Channel", "Posts", "Inbox Conversations"]],
      body: funnel.byPlatform.map((p) => [
        p.platform.toUpperCase(),
        String(p.posts),
        String(p.inboxMessages),
      ]),
      theme: "striped",
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
      bodyStyles: { fontSize: 9 },
      margin: { left: 36, right: 36 },
    });
  }

  const afterPlatformY = (doc as any).lastAutoTable?.finalY
    ? (doc as any).lastAutoTable.finalY + 20
    : afterSummaryY + 80;

  // Recent Posts
  if (funnel.topPosts.length > 0) {
    autoTable(doc, {
      startY: afterPlatformY,
      head: [["Post Title / Caption", "Status", "UTM Campaign"]],
      body: funnel.topPosts.slice(0, 8).map((post) => [
        (post.title || post.caption || "Untitled").slice(0, 65),
        post.status.toUpperCase(),
        post.utmCampaign || "—",
      ]),
      theme: "grid",
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 9 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 36, right: 36 },
    });
  }

  doc.save(`ofia-social-executive-report-${funnel.tenantSlug}-${dateStr}.pdf`);
}
