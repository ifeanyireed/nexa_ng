"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import {
  voiceFetch,
  type VoiceAgentRecord,
  type VoiceWorkflowRecord,
} from "@/lib/voice-client";
import { VOICE_TOOL_CATALOG } from "@/lib/voice-tools";
import {
  Zap,
  Plus,
  Trash2,
  Power,
  Play,
  AlertTriangle,
  Loader2,
  Terminal,
} from "lucide-react";

const TRIGGER_EVENTS = [
  { value: "inbound_call", label: "Inbound Call Received" },
  { value: "missed_call", label: "Missed Call / No Answer" },
  { value: "booking_requested", label: "Booking / Appointment Requested" },
  { value: "order_captured", label: "Shop Order Captured" },
  { value: "invoice_overdue", label: "Invoice Overdue Reminder" },
  { value: "negative_escalation", label: "Negative Sentiment / Complaint" },
];

const ACTION_TYPES = [
  { value: "create_crm_lead", label: "Create CRM Lead & Notify Closer" },
  { value: "create_shop_order", label: "Create Pending Shop Order" },
  { value: "create_booking", label: "Confirm Reservation / Appointment" },
  { value: "send_whatsapp", label: "Send WhatsApp Follow-Up" },
  { value: "escalate_dispatch", label: "Escalate to Dispatch / Mobility" },
  { value: "transfer_human", label: "Warm Transfer to Human Desk" },
];

export default function VoiceWorkflowsPage() {
  const [workflows, setWorkflows] = useState<VoiceWorkflowRecord[]>([]);
  const [agents, setAgents] = useState<VoiceAgentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  // Create workflow
  const [name, setName] = useState("");
  const [agentId, setAgentId] = useState("");
  const [triggerEvent, setTriggerEvent] = useState("order_captured");
  const [actionType, setActionType] = useState("send_whatsapp");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // Live ERP Tool Tester
  const [selectedTool, setSelectedTool] = useState(VOICE_TOOL_CATALOG[0].name);
  const [toolArgsJson, setToolArgsJson] = useState(
    JSON.stringify(VOICE_TOOL_CATALOG[0].sampleArgs, null, 2)
  );
  const [runningTool, setRunningTool] = useState(false);
  const [toolOutput, setToolOutput] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [wfRes, agRes] = await Promise.all([
        voiceFetch("/api/erp/voice/workflows"),
        voiceFetch("/api/erp/voice/agents"),
      ]);
      const wfJson = await wfRes.json();
      if (!wfRes.ok || !wfJson.success) throw new Error(wfJson?.error || "Failed to load workflows");
      setWorkflows(wfJson.workflows || []);

      if (agRes.ok) {
        const agJson = await agRes.json();
        setAgents(agJson.agents || []);
      }
    } catch (err: any) {
      setError(err?.message || "Could not load Voice Workflows.");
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
      const res = await voiceFetch("/api/erp/voice/workflows", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          agentId,
          triggerEvent,
          actionType,
          config: note.trim() ? { note: note.trim() } : {},
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to create workflow");
      setName("");
      setNote("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not save workflow");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (wf: VoiceWorkflowRecord) => {
    setActingId(wf.id);
    try {
      await voiceFetch(`/api/erp/voice/workflows/${wf.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !wf.isActive }),
      });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setActingId(id);
    try {
      await voiceFetch(`/api/erp/voice/workflows/${id}`, { method: "DELETE" });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const handleSelectTool = (toolName: string) => {
    setSelectedTool(toolName);
    const meta = VOICE_TOOL_CATALOG.find((t) => t.name === toolName);
    if (meta) {
      setToolArgsJson(JSON.stringify(meta.sampleArgs, null, 2));
    }
    setToolOutput(null);
  };

  const handleRunTool = async () => {
    setRunningTool(true);
    setToolOutput(null);
    setError(null);
    try {
      const parsedArgs = JSON.parse(toolArgsJson || "{}");
      const res = await voiceFetch(`/api/erp/voice/tools/${encodeURIComponent(selectedTool)}`, {
        method: "POST",
        body: JSON.stringify({ args: parsedArgs }),
      });
      const json = await res.json();
      setToolOutput(JSON.stringify(json, null, 2));
    } catch (err: any) {
      setToolOutput(JSON.stringify({ success: false, error: err?.message || "Invalid JSON or tool error" }, null, 2));
    } finally {
      setRunningTool(false);
    }
  };

  const activeToolMeta = VOICE_TOOL_CATALOG.find((t) => t.name === selectedTool);

  return (
    <ErpAdminShell activeModule="ai" title="Voice Workflows & Live ERP Tools">
      <div className="space-y-6">
        {error && (
          <NexaCard className="p-4 border-rose-500/30 bg-rose-500/5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-rose-600 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-xs font-bold text-rose-600 underline">
              Dismiss
            </button>
          </NexaCard>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* WORKFLOW BUILDER */}
          <div className="lg:col-span-6 space-y-4">
            <NexaCard className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#0069FF]" />
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Create Post-Call / Mid-Call Workflow
                </h3>
              </div>
              <form onSubmit={handleCreate} className="space-y-3">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Workflow Name (e.g. Order Captured -> WhatsApp Receipt)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={triggerEvent}
                    onChange={(e) => setTriggerEvent(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    {TRIGGER_EVENTS.map((t) => (
                      <option key={t.value} value={t.value}>
                        When: {t.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={actionType}
                    onChange={(e) => setActionType(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    {ACTION_TYPES.map((a) => (
                      <option key={a.value} value={a.value}>
                        Then: {a.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={agentId}
                    onChange={(e) => setAgentId(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    <option value="">All AI Employees</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional template / escalation note"
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  />
                </div>
                <NexaButton type="submit" size="sm" variant="primary" disabled={saving} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                  {saving ? "Saving..." : "Save Workflow"}
                </NexaButton>
              </form>
            </NexaCard>

            <NexaCard className="p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Configured Workflows ({workflows.length})
              </h3>
              {loading ? (
                <div className="py-8 flex items-center justify-center text-xs text-[var(--nexa-text-muted)] gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0069FF]" />
                  <span>Loading workflows...</span>
                </div>
              ) : workflows.length === 0 ? (
                <p className="text-xs text-[var(--nexa-text-muted)]">No workflows configured yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {workflows.map((wf) => (
                    <div
                      key={wf.id}
                      className="p-3.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-start justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-[var(--nexa-text-primary)]">{wf.name}</span>
                          <NexaBadge variant={wf.isActive ? "success" : "neutral"}>
                            {wf.isActive ? "Active" : "Paused"}
                          </NexaBadge>
                        </div>
                        <p className="text-[11px] font-mono text-[var(--nexa-text-muted)]">
                          {wf.triggerEvent} → {wf.actionType}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleToggle(wf)}
                          disabled={actingId === wf.id}
                          className="p-1.5 rounded-lg hover:bg-[var(--nexa-bg-surface)] text-[var(--nexa-text-muted)]"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(wf.id)}
                          disabled={actingId === wf.id}
                          className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </NexaCard>
          </div>

          {/* LIVE ERP TOOL TESTER */}
          <div className="lg:col-span-6">
            <NexaCard className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#0069FF]" />
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                    Live Mid-Call ERP Tool Sandbox (13 Tools)
                  </h3>
                  <p className="text-[11px] text-[var(--nexa-text-muted)]">
                    Execute any vertical ERP tool directly against your tenant&apos;s dedicated Neon database.
                  </p>
                </div>
              </div>

              <select
                value={selectedTool}
                onChange={(e) => handleSelectTool(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs font-mono"
              >
                {VOICE_TOOL_CATALOG.map((t) => (
                  <option key={t.name} value={t.name}>
                    [{t.vertical.toUpperCase()}] {t.name}
                  </option>
                ))}
              </select>

              {activeToolMeta && (
                <p className="text-xs text-[var(--nexa-text-secondary)]">
                  {activeToolMeta.description}
                </p>
              )}

              <textarea
                rows={7}
                value={toolArgsJson}
                onChange={(e) => setToolArgsJson(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs font-mono"
              />

              <NexaButton
                size="sm"
                variant="primary"
                disabled={runningTool}
                onClick={handleRunTool}
                leftIcon={runningTool ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              >
                {runningTool ? "Executing Tool..." : "Run Live Tool"}
              </NexaButton>

              {toolOutput && (
                <pre className="p-3.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-[11px] font-mono overflow-x-auto max-h-72 overflow-y-auto">
                  {toolOutput}
                </pre>
              )}
            </NexaCard>
          </div>
        </div>
      </div>
    </ErpAdminShell>
  );
}
