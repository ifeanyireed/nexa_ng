"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import {
  voiceFetch,
  type VoiceAgentRecord,
  type VoiceOverviewPayload,
} from "@/lib/voice-client";
import {
  Bot,
  Plus,
  Trash2,
  Power,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  PhoneCall,
  Sparkles,
} from "lucide-react";

const ROLE_OPTIONS = [
  { value: "receptionist", label: "AI Receptionist" },
  { value: "sales", label: "AI Sales Agent" },
  { value: "customer_success", label: "AI Customer Success Agent" },
  { value: "operations", label: "AI Operations Agent" },
];

const VERTICAL_OPTIONS = [
  { value: "retail", label: "Retail, Supermarkets & Wholesalers" },
  { value: "hospitality", label: "Hotels, Hospitality & Short-Lets" },
  { value: "healthcare", label: "Hospitals, Clinics & Diagnostics" },
  { value: "real_estate", label: "Real Estate & Property Management" },
  { value: "professional", label: "Professional Services (Law, Accounting, Consulting)" },
  { value: "logistics", label: "Logistics, Transport & Dispatch" },
];

export default function VoiceAgentsPage() {
  const [agents, setAgents] = useState<VoiceAgentRecord[]>([]);
  const [overview, setOverview] = useState<VoiceOverviewPayload | null>(null);
  const [quota, setQuota] = useState({ used: 0, limit: 2 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  // Create AI Employee form
  const [name, setName] = useState("");
  const [roleType, setRoleType] = useState("receptionist");
  const [vertical, setVertical] = useState("retail");
  const [voiceId, setVoiceId] = useState("en-NG-Standard-A");
  const [greetingText, setGreetingText] = useState("");
  const [disclosureText, setDisclosureText] = useState(
    "Hello, I am an automated AI assistant calling on behalf of this business."
  );
  const [escalationPhone, setEscalationPhone] = useState("");
  const [providerAgentId, setProviderAgentId] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [agRes, ovRes] = await Promise.all([
        voiceFetch("/api/erp/voice/agents"),
        voiceFetch("/api/erp/voice/overview"),
      ]);
      const agJson = await agRes.json();
      if (!agRes.ok || !agJson.success) {
        throw new Error(agJson?.error || `HTTP ${agRes.status}`);
      }
      setAgents(agJson.agents || []);
      setQuota(agJson.quota || { used: 0, limit: 2 });

      if (ovRes.ok) {
        const ovJson = await ovRes.json();
        if (ovJson?.success) setOverview(ovJson);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load AI Employees roster.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await voiceFetch("/api/erp/voice/agents", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          roleType,
          vertical,
          voiceId: voiceId.trim(),
          greetingText: greetingText.trim(),
          disclosureText: disclosureText.trim(),
          escalationPhone: escalationPhone.trim(),
          providerAgentId: providerAgentId.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to create AI Employee");
      setName("");
      setGreetingText("");
      setEscalationPhone("");
      setProviderAgentId("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not create AI Employee");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (agent: VoiceAgentRecord) => {
    setActingId(agent.id);
    try {
      await voiceFetch(`/api/erp/voice/agents/${agent.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: agent.status === "active" ? "paused" : "active" }),
      });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setActingId(id);
    try {
      await voiceFetch(`/api/erp/voice/agents/${id}`, { method: "DELETE" });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  return (
    <ErpAdminShell
      activeModule="ai"
      title="AI Employees Roster"
      action={
        <Link href="/erp/admin/ai/wizard">
          <NexaButton size="sm" variant="primary" leftIcon={<Sparkles className="w-3.5 h-3.5" />}>
            Launch Setup Wizard
          </NexaButton>
        </Link>
      }
    >
      <div className="space-y-6">
        {error && (
          <NexaCard className="p-4 border-rose-500/30 bg-rose-500/5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-rose-600 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-xs font-bold text-rose-600 hover:underline">
              Dismiss
            </button>
          </NexaCard>
        )}

        {/* KPI STRIP */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">AI Employees</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
              {quota.used} / {quota.limit}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">
              {overview?.planName || "Growth"} plan allowance
            </p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Monthly Minutes</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
              {overview?.usage.usedMinutes ?? 0} / {overview?.usage.includedMinutes ?? 400}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">
              {overview?.usage.remainingMinutes ?? 400} mins remaining
            </p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Total Call Sessions</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
              {overview?.metrics.totalCalls ?? 0}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">
              {overview?.metrics.inboundCalls ?? 0} inbound · {overview?.metrics.outboundCalls ?? 0} outbound
            </p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">DNC Opt-Outs</span>
            <div className="text-2xl font-black text-emerald-600">
              {overview?.metrics.dncCount ?? 0}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">Auto-protected numbers</p>
          </NexaCard>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* CREATE AI EMPLOYEE */}
          <div className="lg:col-span-5">
            <NexaCard className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#0069FF]" />
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Deploy New AI Employee
                </h3>
              </div>
              <form onSubmit={handleCreate} className="space-y-3">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="AI Employee Name (e.g. Storefront Sales Assistant)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={roleType}
                    onChange={(e) => setRoleType(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={vertical}
                    onChange={(e) => setVertical(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    {VERTICAL_OPTIONS.map((v) => (
                      <option key={v.value} value={v.value}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={voiceId}
                    onChange={(e) => setVoiceId(e.target.value)}
                    placeholder="Voice ID (en-NG-Standard-A)"
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  />
                  <input
                    type="text"
                    value={escalationPhone}
                    onChange={(e) => setEscalationPhone(e.target.value)}
                    placeholder="Human Transfer Phone (+234...)"
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={providerAgentId}
                  onChange={(e) => setProviderAgentId(e.target.value)}
                  placeholder="Voicebip Agent ID (optional)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs font-mono"
                />
                <textarea
                  rows={2}
                  value={greetingText}
                  onChange={(e) => setGreetingText(e.target.value)}
                  placeholder="Opening greeting script..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <textarea
                  rows={2}
                  value={disclosureText}
                  onChange={(e) => setDisclosureText(e.target.value)}
                  placeholder="Mandatory AI call disclosure..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <NexaButton
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={saving || quota.used >= quota.limit}
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  className="w-full"
                >
                  {saving ? "Deploying..." : "Deploy AI Employee"}
                </NexaButton>
              </form>
            </NexaCard>
          </div>

          {/* ROSTER */}
          <div className="lg:col-span-7">
            <NexaCard className="p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Active &amp; Draft AI Employees ({agents.length})
              </h3>
              {loading ? (
                <div className="flex items-center justify-center py-12 text-xs text-[var(--nexa-text-muted)] gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0069FF]" />
                  <span>Loading AI Employees...</span>
                </div>
              ) : agents.length === 0 ? (
                <p className="text-xs text-[var(--nexa-text-muted)] py-8 text-center">
                  No AI Employees deployed yet. Create your first AI Receptionist, Sales, Customer Success, or Operations Agent on the left.
                </p>
              ) : (
                <div className="space-y-3">
                  {agents.map((ag) => (
                    <div
                      key={ag.id}
                      className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold text-[var(--nexa-text-primary)]">
                              {ag.name}
                            </span>
                            <NexaBadge variant="brand">{ag.roleType}</NexaBadge>
                            <NexaBadge variant="neutral">{ag.vertical}</NexaBadge>
                            <NexaBadge variant={ag.status === "active" ? "success" : "warning"}>
                              {ag.status}
                            </NexaBadge>
                          </div>
                          <p className="text-[11px] text-[var(--nexa-text-muted)]">
                            Voice: {ag.voiceId}
                            {ag.assignedDidNumber ? ` · DID: ${ag.assignedDidNumber}` : ""}
                            {ag.escalationPhone ? ` · Transfer: ${ag.escalationPhone}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleToggleStatus(ag)}
                            disabled={actingId === ag.id}
                            title={ag.status === "active" ? "Pause agent" : "Activate agent"}
                            className="p-1.5 rounded-lg hover:bg-[var(--nexa-bg-surface)] text-[var(--nexa-text-muted)]"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(ag.id)}
                            disabled={actingId === ag.id}
                            title="Delete agent"
                            className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {ag.greetingText && (
                        <p className="text-xs text-[var(--nexa-text-secondary)] italic">
                          &ldquo;{ag.greetingText}&rdquo;
                        </p>
                      )}

                      <div className="flex items-center gap-2 flex-wrap text-[10px]">
                        {ag.vertical === "healthcare" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 font-bold">
                            <ShieldCheck className="w-3 h-3" /> Non-Clinical Guardrail Locked
                          </span>
                        )}
                        {ag.vertical === "hospitality" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 font-bold">
                            <PhoneCall className="w-3 h-3" /> Live Availability Verification Required
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </NexaCard>
          </div>
        </div>
      </div>
    </ErpAdminShell>
  );
}
