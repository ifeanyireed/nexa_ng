"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, formatNgn, type AecProject } from "@/lib/aec-client";
import { Plus, Loader2, ArrowRight, Compass, Briefcase } from "lucide-react";

export default function AecProjectsPage() {
  const [projects, setProjects] = useState<AecProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showFromDeal, setShowFromDeal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [clientName, setClientName] = useState("");
  const [discipline, setDiscipline] = useState("architecture");
  const [contractType, setContractType] = useState("percentage");
  const [constructionBudget, setConstructionBudget] = useState("");
  const [feePct, setFeePct] = useState("6.5");
  const [contractValue, setContractValue] = useState("");
  const [stageTemplate, setStageTemplate] = useState<"RIBA" | "ENGINEERING">("RIBA");
  const [siteLocation, setSiteLocation] = useState("");
  const [crmDealId, setCrmDealId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await aecFetch("/api/erp/aec/projects");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || `HTTP ${res.status}`);
      setProjects(json.projects || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load projects.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const endpoint = showFromDeal ? "/api/erp/aec/projects/from-deal" : "/api/erp/aec/projects";
      const res = await aecFetch(endpoint, {
        method: "POST",
        body: JSON.stringify({
          title,
          code: code || undefined,
          clientName,
          discipline,
          contractType,
          constructionBudget: Number(constructionBudget || 0),
          feePct: Number(feePct || 0),
          contractValue: Number(contractValue || 0),
          stageTemplate,
          siteLocation,
          crmDealId: showFromDeal ? crmDealId : undefined,
          autoSeedStages: true,
          autoSeedMilestones: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to create project");
      setShowCreate(false);
      setShowFromDeal(false);
      setTitle("");
      setCode("");
      setClientName("");
      setCrmDealId("");
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to save project.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ErpAdminShell
      activeModule="aec"
      title="Projects & Stage Gates"
      action={
        <div className="flex items-center gap-2">
          <NexaButton
            variant="secondary"
            size="sm"
            onClick={() => {
              setShowFromDeal(true);
              setShowCreate(true);
            }}
          >
            <Briefcase className="w-4 h-4 mr-1.5" /> Convert CRM Deal
          </NexaButton>
          <NexaButton
            variant="primary"
            size="sm"
            onClick={() => {
              setShowFromDeal(false);
              setShowCreate(true);
            }}
          >
            <Plus className="w-4 h-4 mr-1.5" /> New Project
          </NexaButton>
        </div>
      }
    >
      <div className="space-y-6">
        {error && (
          <NexaCard className="p-4 border-rose-500/30 bg-rose-500/5 text-rose-600 text-sm font-semibold">
            {error}
          </NexaCard>
        )}

        {showCreate && (
          <NexaCard className="p-6">
            <h2 className="text-base font-bold mb-4 flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#0D9488]" />
              {showFromDeal ? "Convert Won CRM Deal to AEC Project" : "Create AEC Practice Project"}
            </h2>
            <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">Project Title *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Victoria Island Mixed-Use Tower"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Project Code</label>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Client / Developer</label>
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Client organization name"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                />
              </div>
              {showFromDeal && (
                <div>
                  <label className="block text-xs font-bold mb-1">CRM Deal ID</label>
                  <input
                    value={crmDealId}
                    onChange={(e) => setCrmDealId(e.target.value)}
                    placeholder="deal_..."
                    className="w-full px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold mb-1">Primary Discipline</label>
                <select
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                >
                  <option value="architecture">Architecture</option>
                  <option value="structural">Structural Engineering</option>
                  <option value="civil">Civil Engineering</option>
                  <option value="mep">MEP Services</option>
                  <option value="qs">Quantity Surveying</option>
                  <option value="multidisciplinary">Multidisciplinary Lead</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Stage Template</label>
                <select
                  value={stageTemplate}
                  onChange={(e) => setStageTemplate(e.target.value as "RIBA" | "ENGINEERING")}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                >
                  <option value="RIBA">RIBA Plan of Work (Stages 0–7)</option>
                  <option value="ENGINEERING">Engineering Consultancy (Phases 1–5)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Fee Basis</label>
                <select
                  value={contractType}
                  onChange={(e) => setContractType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                >
                  <option value="percentage">% of Construction Cost (ARCON/COREN)</option>
                  <option value="lump_sum">Lump Sum Fixed Fee</option>
                  <option value="time_materials">Time &amp; Materials</option>
                  <option value="retainer">Monthly Retainer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Construction Budget (NGN)</label>
                <input
                  type="number"
                  value={constructionBudget}
                  onChange={(e) => setConstructionBudget(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Fee % / Contract Fee (NGN)</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.1"
                    value={feePct}
                    onChange={(e) => setFeePct(e.target.value)}
                    placeholder="%"
                    className="w-24 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                  />
                  <input
                    type="number"
                    value={contractValue}
                    onChange={(e) => setContractValue(e.target.value)}
                    placeholder="Or direct lump sum"
                    className="flex-1 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                  />
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold mb-1">Site Location</label>
                <input
                  value={siteLocation}
                  onChange={(e) => setSiteLocation(e.target.value)}
                  placeholder="Plot / Street / City"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
                />
              </div>
              <div className="md:col-span-3 flex justify-end gap-2 pt-2">
                <NexaButton type="button" variant="ghost" size="sm" onClick={() => setShowCreate(false)}>
                  Cancel
                </NexaButton>
                <NexaButton type="submit" variant="primary" size="sm" disabled={saving}>
                  {saving ? "Creating..." : "Create Project & Seed Stages"}
                </NexaButton>
              </div>
            </form>
          </NexaCard>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-[var(--nexa-text-muted)] py-8">
            <Loader2 className="w-4 h-4 animate-spin text-[#0D9488]" /> Loading projects...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((p) => (
              <NexaCard key={p.id} className="p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-mono text-xs font-bold text-[#0D9488]">{p.code}</span>
                    <NexaBadge variant={p.status === "active" ? "success" : "neutral"}>{p.status}</NexaBadge>
                  </div>
                  <h3 className="text-base font-bold text-[var(--nexa-text-primary)]">{p.title}</h3>
                  <p className="text-xs text-[var(--nexa-text-muted)] mt-1">
                    {p.clientName || "Internal"} · <span className="capitalize">{p.discipline}</span>
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-[var(--nexa-bg-base)]">
                      <span className="text-[var(--nexa-text-muted)] block">Current Stage</span>
                      <span className="font-bold font-mono">{p.currentStage}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[var(--nexa-bg-base)]">
                      <span className="text-[var(--nexa-text-muted)] block">Contract Fee</span>
                      <span className="font-bold">{formatNgn(p.contractValue)}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-[var(--nexa-border)] flex justify-between items-center">
                  <span className="text-[11px] text-[var(--nexa-text-muted)] truncate max-w-[160px]">{p.siteLocation || "No site set"}</span>
                  <Link href={`/erp/admin/aec/projects/${p.id}`} className="text-xs font-bold text-[#0D9488] flex items-center gap-1 hover:underline">
                    Workspace <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </NexaCard>
            ))}
          </div>
        )}
      </div>
    </ErpAdminShell>
  );
}
