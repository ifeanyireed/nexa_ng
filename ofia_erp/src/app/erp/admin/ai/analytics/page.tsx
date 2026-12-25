"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { voiceFetch, type VoiceAnalyticsPayload } from "@/lib/voice-client";
import { exportVoiceExecutivePdf } from "@/lib/voice-analytics-pdf";
import { VOICE_PACKAGES } from "@/lib/pricing-plans";
import { getClientTenantSlug } from "@/lib/accounting-client";
import {
  BarChart3,
  Download,
  ExternalLink,
  AlertTriangle,
  Loader2,
  Play,
} from "lucide-react";

const DEMO_VERTICALS = [
  { key: "retail", label: "Retail Sales Demo" },
  { key: "hospitality", label: "Hotel Receptionist Demo" },
  { key: "healthcare", label: "Clinic Receptionist Demo" },
  { key: "real_estate", label: "Real Estate Sales Demo" },
  { key: "professional", label: "Professional Office Demo" },
  { key: "logistics", label: "Dispatch & Mobility Demo" },
];

export default function VoiceAnalyticsPage() {
  const [data, setData] = useState<VoiceAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await voiceFetch("/api/erp/voice/analytics");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || `HTTP ${res.status}`);
      setData(json);
    } catch (err: any) {
      setError(err?.message || "Failed to load Voice Analytics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const tenantSlug = typeof window !== "undefined" ? getClientTenantSlug() || "" : "";

  return (
    <ErpAdminShell
      activeModule="ai"
      title="Voice Analytics & Unit Economics"
      action={
        <NexaButton
          size="sm"
          variant="primary"
          leftIcon={<Download className="w-3.5 h-3.5" />}
          disabled={!data}
          onClick={() => data && exportVoiceExecutivePdf(data)}
        >
          Export Executive PDF
        </NexaButton>
      }
    >
      <div className="space-y-6">
        {loading ? (
          <div className="py-20 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-[#0069FF]" />
            <span>Loading Voice AI analytics...</span>
          </div>
        ) : error ? (
          <NexaCard className="p-6 border-rose-500/30 bg-rose-500/5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-600">
              <AlertTriangle className="w-4 h-4" />
              <span>{error}</span>
            </div>
            <NexaButton size="sm" variant="outline" onClick={loadData}>
              Retry
            </NexaButton>
          </NexaCard>
        ) : data ? (
          <>
            {/* KPI STRIP */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <NexaCard className="p-4 space-y-1">
                <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
                  Connected Calls
                </span>
                <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
                  {data.summary.totalCalls}
                </div>
                <p className="text-[11px] text-[var(--nexa-text-muted)]">
                  {data.summary.inboundCalls} inbound · {data.summary.outboundCalls} outbound
                </p>
              </NexaCard>

              <NexaCard className="p-4 space-y-1">
                <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
                  Task Completion Rate
                </span>
                <div className="text-2xl font-black text-emerald-600">
                  {data.summary.taskCompletionRatePct}%
                </div>
                <p className="text-[11px] text-[var(--nexa-text-muted)]">
                  {data.summary.humanTransferRatePct}% transferred to human
                </p>
              </NexaCard>

              <NexaCard className="p-4 space-y-1">
                <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
                  Cost / Connected Minute
                </span>
                <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
                  ₦{data.summary.costPerConnectedMinuteNgn.toLocaleString()}
                </div>
                <p className="text-[11px] text-[var(--nexa-text-muted)]">
                  {data.usage.usedMinutes} / {data.usage.includedMinutes} monthly mins
                </p>
              </NexaCard>

              <NexaCard className="p-4 space-y-1">
                <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
                  Attributed Voice Revenue
                </span>
                <div className="text-2xl font-black text-[#0069FF]">
                  ₦{data.summary.voiceRevenueAttributedNgn.toLocaleString()}
                </div>
                <p className="text-[11px] text-[var(--nexa-text-muted)]">
                  {data.summary.demoLeadsConverted} demo leads converted
                </p>
              </NexaCard>
            </div>

            {/* AI EMPLOYEE PERFORMANCE */}
            <NexaCard className="p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#0069FF]" />
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  AI Employee Performance Breakdown
                </h3>
              </div>
              {data.byAgent.length === 0 ? (
                <p className="text-xs text-[var(--nexa-text-muted)]">
                  No call sessions recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--nexa-border)] text-[11px] text-[var(--nexa-text-muted)]">
                        <th className="py-2 pr-3">AI Employee</th>
                        <th className="py-2 pr-3">Vertical / Role</th>
                        <th className="py-2 pr-3">Calls</th>
                        <th className="py-2 pr-3">Billable Mins</th>
                        <th className="py-2 pr-3">Completed Tasks</th>
                        <th className="py-2">Human Transfers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--nexa-border)]">
                      {data.byAgent.map((a) => (
                        <tr key={a.agentId}>
                          <td className="py-2.5 pr-3 font-bold">{a.agentName}</td>
                          <td className="py-2.5 pr-3">
                            <NexaBadge variant="neutral">{a.vertical}</NexaBadge>{" "}
                            <span className="text-[11px] text-[var(--nexa-text-muted)]">{a.roleType}</span>
                          </td>
                          <td className="py-2.5 pr-3">{a.calls}</td>
                          <td className="py-2.5 pr-3">{a.connectedMinutes}</td>
                          <td className="py-2.5 pr-3 text-emerald-600 font-bold">{a.completedTasks}</td>
                          <td className="py-2.5">{a.transfers}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </NexaCard>

            {/* SHAREABLE LIVE SALES DEMOS */}
            <NexaCard className="p-5 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                    Interactive Live Sales Demo Links (6 Enterprise Verticals)
                  </h3>
                  <p className="text-xs text-[var(--nexa-text-muted)]">
                    Launch live prospect demonstrations wired directly to your tenant&apos;s ERP tools.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {DEMO_VERTICALS.map((v) => {
                  const href = tenantSlug
                    ? `/voice-demo/${v.key}?tenant=${encodeURIComponent(tenantSlug)}`
                    : `/voice-demo/${v.key}`;
                  return (
                    <Link
                      key={v.key}
                      href={href}
                      target="_blank"
                      className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] hover:border-[#0069FF]/50 flex items-center justify-between text-xs font-bold"
                    >
                      <span className="flex items-center gap-2">
                        <Play className="w-3.5 h-3.5 text-[#0069FF]" />
                        {v.label}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[var(--nexa-text-muted)]" />
                    </Link>
                  );
                })}
              </div>
            </NexaCard>

            {/* VOICE COMMERCIAL PACKAGES */}
            <NexaCard className="p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Ofia Voice AI Commercial Packages ({data.planName} Active)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {VOICE_PACKAGES.map((pkg) => (
                  <div
                    key={pkg.key}
                    className="p-3.5 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-1.5"
                  >
                    <div className="text-xs font-extrabold text-[var(--nexa-text-primary)]">{pkg.name}</div>
                    <div className="text-sm font-black text-[#0069FF]">
                      {pkg.monthlyPriceNGN > 0 ? `₦${pkg.monthlyPriceNGN.toLocaleString()}/mo` : "Custom SLA"}
                    </div>
                    <div className="text-[11px] text-[var(--nexa-text-muted)]">
                      {pkg.maxAgents} agents · {pkg.includedMinutesMonthly} mins/mo
                    </div>
                    <p className="text-[11px] text-[var(--nexa-text-secondary)]">{pkg.description}</p>
                  </div>
                ))}
              </div>
            </NexaCard>
          </>
        ) : null}
      </div>
    </ErpAdminShell>
  );
}
