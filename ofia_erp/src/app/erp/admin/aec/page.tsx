"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, formatNgn, type AecOverviewPayload } from "@/lib/aec-client";
import {
  Compass,
  Layers,
  DollarSign,
  Clock,
  HardHat,
  FileCheck,
  Users,
  ShieldCheck,
  Globe,
  AlertTriangle,
  ArrowRight,
  Lock,
  Loader2,
  Plus,
} from "lucide-react";

const AEC_MODULES = [
  { key: "aec_projects", label: "Projects & Stage Gates", desc: "RIBA 0-7 & engineering phases", href: "/erp/admin/aec/projects", icon: Compass, phase: "Phase 1" },
  { key: "aec_drawings", label: "Drawing Register & Transmittals", desc: "Revisions, QR check & PDF transmittals", href: "/erp/admin/aec/drawings", icon: Layers, phase: "Phase 2" },
  { key: "aec_fees", label: "Scale of Fees & Variations", desc: "ARCON/COREN fees, VAT/WHT & AR sync", href: "/erp/admin/aec/fees", icon: DollarSign, phase: "Phase 1" },
  { key: "aec_utilization", label: "Timesheets & Project P&L", desc: "Hours, expenses & live project margins", href: "/erp/admin/aec/utilization", icon: Clock, phase: "Phase 1" },
  { key: "aec_site", label: "Site Supervision & RFIs", desc: "Site reports, RFIs, submittals & snags", href: "/erp/admin/aec/site", icon: HardHat, phase: "Phase 3" },
  { key: "aec_ipcs", label: "Contractor Valuations & IPCs", desc: "QS verification & Principal certification", href: "/erp/admin/aec/ipcs", icon: FileCheck, phase: "Phase 3" },
  { key: "aec_consultants", label: "Sub-Consultants & Consortiums", desc: "Back-to-back contracts & AP bills", href: "/erp/admin/aec/consultants", icon: Users, phase: "Phase 3" },
  { key: "aec_compliance", label: "Permits & Practice Compliance", desc: "LASPPPA/FCDA permits & ARCON/COREN seals", href: "/erp/admin/aec/compliance", icon: ShieldCheck, phase: "Phase 3" },
  { key: "aec_client_portal", label: "Client Approvals Portal", desc: "Drawing/stage/VO sign-off & checkout", href: "/erp/client", icon: Globe, phase: "Phase 2" },
];

export default function AecOverviewPage() {
  const [data, setData] = useState<AecOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await aecFetch("/api/erp/aec/overview");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setData(json);
    } catch (err: any) {
      setError(err?.message || "Failed to load AEC Practice Manager overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const m = data?.metrics;

  return (
    <ErpAdminShell
      activeModule="aec"
      title="AEC Practice Manager"
      action={
        <div className="flex items-center gap-2">
          <Link href="/erp/admin/aec/projects">
            <NexaButton variant="primary" size="sm">
              <Plus className="w-4 h-4 mr-1.5" /> New Project
            </NexaButton>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {loading && (
          <div className="flex items-center gap-2 text-sm text-[var(--nexa-text-muted)] py-8">
            <Loader2 className="w-4 h-4 animate-spin text-[#0D9488]" />
            Loading AEC Practice Studio telemetry...
          </div>
        )}

        {error && (
          <NexaCard className="border-rose-500/30 bg-rose-500/5 p-5">
            <div className="flex items-center gap-2 text-rose-600 font-bold text-sm">
              <AlertTriangle className="w-4 h-4" />
              {error}
            </div>
          </NexaCard>
        )}

        {!loading && data && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <NexaCard className="p-5">
                <p className="text-xs font-bold uppercase text-[var(--nexa-text-muted)]">Active Projects</p>
                <p className="text-2xl font-black text-[var(--nexa-text-primary)] mt-1">{m?.activeProjects ?? 0}</p>
                <p className="text-xs text-[var(--nexa-text-muted)] mt-1">Contract Value: {formatNgn(m?.totalContractValue || 0)}</p>
              </NexaCard>
              <NexaCard className="p-5">
                <p className="text-xs font-bold uppercase text-[var(--nexa-text-muted)]">Unbilled WIP Backlog</p>
                <p className="text-2xl font-black text-[#0D9488] mt-1">{formatNgn(m?.unbilledWip || 0)}</p>
                <p className="text-xs text-[var(--nexa-text-muted)] mt-1">Invoiced: {formatNgn(m?.totalInvoiced || 0)}</p>
              </NexaCard>
              <NexaCard className="p-5">
                <p className="text-xs font-bold uppercase text-[var(--nexa-text-muted)]">30-Day Utilization</p>
                <p className="text-2xl font-black text-[var(--nexa-text-primary)] mt-1">{m?.utilizationPct ?? 0}%</p>
                <p className="text-xs text-[var(--nexa-text-muted)] mt-1">Billable vs. non-billable hours</p>
              </NexaCard>
              <NexaCard className="p-5">
                <p className="text-xs font-bold uppercase text-[var(--nexa-text-muted)]">Site &amp; Compliance Alerts</p>
                <p className="text-2xl font-black text-amber-600 mt-1">{(m?.openRfis || 0) + (m?.expiringPermitsOrLicenses || 0)}</p>
                <p className="text-xs text-[var(--nexa-text-muted)] mt-1">
                  {m?.openRfis || 0} open RFIs · {m?.expiringPermitsOrLicenses || 0} expiring permits/seals
                </p>
              </NexaCard>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {AEC_MODULES.map((card) => {
                const Icon = card.icon;
                const enabled = data.aecSubModules?.[card.key] !== false;
                return (
                  <NexaCard key={card.key} className={`p-5 transition-all ${enabled ? "hover:border-[#0D9488]/50" : "opacity-60"}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#0D9488]/10 text-[#0D9488] flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[var(--nexa-text-primary)]">{card.label}</h3>
                          <p className="text-xs text-[var(--nexa-text-muted)] mt-0.5">{card.desc}</p>
                        </div>
                      </div>
                      <NexaBadge variant={enabled ? "brand" : "neutral"}>{card.phase}</NexaBadge>
                    </div>
                    <div className="mt-4 flex items-center justify-between">
                      {enabled ? (
                        <Link href={card.href} className="text-xs font-bold text-[#0D9488] flex items-center gap-1 hover:underline">
                          Open workspace <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      ) : (
                        <span className="text-xs text-[var(--nexa-text-muted)] flex items-center gap-1">
                          <Lock className="w-3.5 h-3.5" /> Disabled in tenant plan
                        </span>
                      )}
                    </div>
                  </NexaCard>
                );
              })}
            </div>

            <NexaCard className="p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-[var(--nexa-text-primary)]">Recent Studio Projects</h2>
                <Link href="/erp/admin/aec/projects" className="text-xs font-bold text-[#0D9488] hover:underline">
                  View all projects →
                </Link>
              </div>
              {data.recentProjects.length === 0 ? (
                <p className="text-sm text-[var(--nexa-text-muted)] py-6 text-center">
                  No AEC projects yet. Create your first project or convert a won CRM deal to begin.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[var(--nexa-border)] text-left text-xs uppercase text-[var(--nexa-text-muted)]">
                        <th className="py-2 pr-4">Code</th>
                        <th className="py-2 pr-4">Project</th>
                        <th className="py-2 pr-4">Client</th>
                        <th className="py-2 pr-4">Discipline</th>
                        <th className="py-2 pr-4">Stage</th>
                        <th className="py-2 pr-4">Contract Fee</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentProjects.map((p) => (
                        <tr key={p.id} className="border-b border-[var(--nexa-border)]/50">
                          <td className="py-2.5 pr-4 font-mono text-xs font-bold">{p.code}</td>
                          <td className="py-2.5 pr-4 font-semibold">
                            <Link href={`/erp/admin/aec/projects/${p.id}`} className="text-[#0D9488] hover:underline">
                              {p.title}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-4">{p.clientName || "—"}</td>
                          <td className="py-2.5 pr-4 capitalize">{p.discipline}</td>
                          <td className="py-2.5 pr-4 font-mono text-xs">{p.currentStage}</td>
                          <td className="py-2.5 pr-4 font-semibold">{formatNgn(p.contractValue)}</td>
                          <td className="py-2.5">
                            <NexaBadge variant={p.status === "active" ? "success" : "neutral"}>{p.status}</NexaBadge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </NexaCard>
          </>
        )}
      </div>
    </ErpAdminShell>
  );
}
