"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, formatNgn, type AecFeeMilestone, type AecProject } from "@/lib/aec-client";
import { exportFeeProposalPdf, exportVariationOrderPdf } from "@/lib/aec-pdf";
import { Plus, Send, Download, CheckCircle2, Loader2 } from "lucide-react";

export default function AecFeesPage() {
  const [projects, setProjects] = useState<AecProject[]>([]);
  const [milestones, setMilestones] = useState<AecFeeMilestone[]>([]);
  const [variations, setVariations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const [projectId, setProjectId] = useState("");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [voTitle, setVoTitle] = useState("");
  const [voDelta, setVoDelta] = useState("");
  const [voDays, setVoDays] = useState("0");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, fRes, vRes] = await Promise.all([
        aecFetch("/api/erp/aec/projects"),
        aecFetch("/api/erp/aec/fees"),
        aecFetch("/api/erp/aec/variations"),
      ]);
      const [pJson, fJson, vJson] = await Promise.all([pRes.json(), fRes.json(), vRes.json()]);
      if (pJson.success) {
        setProjects(pJson.projects || []);
        if (!projectId && pJson.projects?.[0]?.id) setProjectId(pJson.projects[0].id);
      }
      if (fJson.success) setMilestones(fJson.milestones || []);
      if (vJson.success) setVariations(vJson.variations || []);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const addMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await aecFetch("/api/erp/aec/fees", {
      method: "POST",
      body: JSON.stringify({ projectId, label, amount: Number(amount || 0) }),
    });
    const json = await res.json();
    if (json.success) {
      setLabel("");
      setAmount("");
      setMsg("Fee milestone added with FIRS 7.5% VAT & 5% WHT calculation.");
      await load();
    } else {
      setMsg(json.error || "Failed to add milestone.");
    }
  };

  const syncToAccounting = async (milestoneId: string) => {
    setMsg(null);
    const res = await aecFetch(`/api/erp/aec/fees/${milestoneId}/sync-invoice`, { method: "POST" });
    const json = await res.json();
    if (res.ok && json.success) {
      setMsg(`Synced to Accounting AR Invoice ${json.invoice?.invoiceNumber}.`);
      await load();
    } else {
      setMsg(json.error || "Failed to sync invoice.");
    }
  };

  const addVariation = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await aecFetch("/api/erp/aec/variations", {
      method: "POST",
      body: JSON.stringify({ projectId, title: voTitle, feeDelta: Number(voDelta || 0), daysDelta: Number(voDays || 0) }),
    });
    const json = await res.json();
    if (json.success) {
      setVoTitle("");
      setVoDelta("");
      setMsg("Variation Order created.");
      await load();
    }
  };

  const approveVariation = async (id: string) => {
    const res = await aecFetch("/api/erp/aec/variations", {
      method: "PATCH",
      body: JSON.stringify({ id, status: "approved" }),
    });
    const json = await res.json();
    if (json.success) {
      setMsg("Variation approved — project contract value & billable milestone updated.");
      await load();
    }
  };

  const activeProject = projects.find((p) => p.id === projectId) || projects[0];

  return (
    <ErpAdminShell
      activeModule="aec"
      title="Scale of Fees, VAT/WHT & Variations"
      action={
        activeProject ? (
          <NexaButton
            variant="secondary"
            size="sm"
            onClick={() =>
              exportFeeProposalPdf({
                tenantSlug: activeProject.tenantSlug,
                projectTitle: activeProject.title,
                projectCode: activeProject.code,
                clientName: activeProject.clientName || "Client",
                contractValue: activeProject.contractValue,
                milestones: milestones.filter((m) => m.projectId === activeProject.id),
              })
            }
          >
            <Download className="w-4 h-4 mr-1.5" /> Export Fee PDF
          </NexaButton>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {msg && <NexaCard className="p-4 bg-[#0D9488]/10 border-[#0D9488]/30 text-sm font-semibold">{msg}</NexaCard>}

        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-3">Add Fee Milestone (FIRS 7.5% VAT + 5% WHT)</h2>
          <form onSubmit={addMilestone} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.title}</option>
              ))}
            </select>
            <input
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Milestone label (e.g., Stage 3 Technical Design)"
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            />
            <input
              required
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Base Fee (NGN)"
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            />
            <NexaButton type="submit" variant="primary" size="sm">
              <Plus className="w-4 h-4 mr-1" /> Add Milestone
            </NexaButton>
          </form>
        </NexaCard>

        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-4">Fee Milestones &amp; Accounting AR Sync</h2>
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-[var(--nexa-text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--nexa-border)] text-left text-xs uppercase text-[var(--nexa-text-muted)]">
                    <th className="py-2 pr-3">Project</th>
                    <th className="py-2 pr-3">Milestone</th>
                    <th className="py-2 pr-3">Base Fee</th>
                    <th className="py-2 pr-3">VAT 7.5%</th>
                    <th className="py-2 pr-3">WHT</th>
                    <th className="py-2 pr-3">Net Receivable</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {milestones.map((m) => (
                    <tr key={m.id} className="border-b border-[var(--nexa-border)]/50">
                      <td className="py-2.5 pr-3 font-mono text-xs">{m.projectCode}</td>
                      <td className="py-2.5 pr-3 font-semibold">{m.label}</td>
                      <td className="py-2.5 pr-3">{formatNgn(m.amount)}</td>
                      <td className="py-2.5 pr-3">{formatNgn(m.vatAmount)}</td>
                      <td className="py-2.5 pr-3 text-rose-600">-{formatNgn(m.whtAmount)}</td>
                      <td className="py-2.5 pr-3 font-bold text-[#0D9488]">{formatNgn(m.netReceivable)}</td>
                      <td className="py-2.5 pr-3">
                        <NexaBadge variant={m.status === "invoiced" || m.status === "paid" ? "success" : "neutral"}>
                          {m.status}
                        </NexaBadge>
                      </td>
                      <td className="py-2.5">
                        {!m.accountingInvoiceId ? (
                          <NexaButton variant="primary" size="sm" onClick={() => syncToAccounting(m.id)}>
                            <Send className="w-3.5 h-3.5 mr-1" /> Push to Invoice
                          </NexaButton>
                        ) : (
                          <span className="text-xs font-mono text-emerald-600">Synced ({m.accountingInvoiceId.slice(0, 10)})</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </NexaCard>

        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-3">Variation Orders (Scope Changes)</h2>
          <form onSubmit={addVariation} className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
            <input
              required
              value={voTitle}
              onChange={(e) => setVoTitle(e.target.value)}
              placeholder="Variation title (e.g., Additional Penthouse Floor)"
              className="md:col-span-2 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            />
            <input
              required
              type="number"
              value={voDelta}
              onChange={(e) => setVoDelta(e.target.value)}
              placeholder="Fee Delta (NGN)"
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            />
            <div className="flex gap-2">
              <input
                type="number"
                value={voDays}
                onChange={(e) => setVoDays(e.target.value)}
                placeholder="Days"
                className="w-20 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
              />
              <NexaButton type="submit" variant="secondary" size="sm" className="flex-1">
                Log VO
              </NexaButton>
            </div>
          </form>

          <div className="space-y-2">
            {variations.map((v) => (
              <div key={v.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-[#0D9488] mr-2">{v.vo_number}</span>
                  <span className="font-bold text-sm">{v.title}</span>
                  <span className="text-xs text-[var(--nexa-text-muted)] ml-3">
                    {formatNgn(Number(v.fee_delta || 0))} · +{v.days_delta || 0} days
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <NexaBadge variant={v.status === "approved" ? "success" : "warning"}>{v.status}</NexaBadge>
                  <NexaButton
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      exportVariationOrderPdf({
                        voNumber: v.vo_number,
                        projectCode: v.project_code || "AEC",
                        projectTitle: v.project_title || "",
                        title: v.title,
                        description: v.description || "",
                        feeDelta: Number(v.fee_delta || 0),
                        daysDelta: Number(v.days_delta || 0),
                        status: v.status,
                        approvedBy: v.approved_by,
                      })
                    }
                  >
                    <Download className="w-3.5 h-3.5" />
                  </NexaButton>
                  {v.status !== "approved" && (
                    <NexaButton variant="primary" size="sm" onClick={() => approveVariation(v.id)}>
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve VO
                    </NexaButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        </NexaCard>
      </div>
    </ErpAdminShell>
  );
}
