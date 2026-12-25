"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import {
  voiceFetch,
  type VoiceAgentRecord,
  type VoiceKnowledgeSourceRecord,
} from "@/lib/voice-client";
import {
  FileText,
  Plus,
  RefreshCw,
  Trash2,
  Power,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShoppingBag,
  Calendar,
} from "lucide-react";

export default function VoiceKnowledgePage() {
  const [sources, setSources] = useState<VoiceKnowledgeSourceRecord[]>([]);
  const [agents, setAgents] = useState<VoiceAgentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [syncingAction, setSyncingAction] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  // Add KB form
  const [title, setTitle] = useState("");
  const [sourceType, setSourceType] = useState("faq");
  const [agentId, setAgentId] = useState("");
  const [documentUrl, setDocumentUrl] = useState("");
  const [contentText, setContentText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [kbRes, agRes] = await Promise.all([
        voiceFetch("/api/erp/voice/knowledge"),
        voiceFetch("/api/erp/voice/agents"),
      ]);
      const kbJson = await kbRes.json();
      if (!kbRes.ok || !kbJson.success) throw new Error(kbJson?.error || "Failed to load Knowledge Base");
      setSources(kbJson.sources || []);

      if (agRes.ok) {
        const agJson = await agRes.json();
        setAgents(agJson.agents || []);
      }
    } catch (err: any) {
      setError(err?.message || "Could not load Voice Knowledge Base.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSync = async (action: "sync_shop_catalog" | "sync_service_menu") => {
    setSyncingAction(action);
    setError(null);
    setToast(null);
    try {
      const res = await voiceFetch("/api/erp/voice/knowledge", {
        method: "POST",
        body: JSON.stringify({ action, agentId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Sync failed");
      setToast(
        action === "sync_shop_catalog"
          ? `Synced ${json.itemCount ?? 0} in-stock Shop inventory items into Voice Knowledge Base.`
          : `Synced ${json.itemCount ?? 0} Shop services into Voice Knowledge Base.`
      );
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Sync failed");
    } finally {
      setSyncingAction(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !contentText.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await voiceFetch("/api/erp/voice/knowledge", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          sourceType,
          agentId,
          documentUrl: documentUrl.trim(),
          contentText: contentText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to save knowledge source");
      setTitle("");
      setDocumentUrl("");
      setContentText("");
      setToast("Knowledge source approved and added.");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not save knowledge source");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (s: VoiceKnowledgeSourceRecord) => {
    setActingId(s.id);
    try {
      await voiceFetch(`/api/erp/voice/knowledge/${s.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !s.isActive }),
      });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setActingId(id);
    try {
      await voiceFetch(`/api/erp/voice/knowledge/${id}`, { method: "DELETE" });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  return (
    <ErpAdminShell
      activeModule="ai"
      title="Voice Knowledge Base & Guardrails"
      action={
        <div className="flex items-center gap-2 flex-wrap">
          <NexaButton
            size="sm"
            variant="outline"
            disabled={syncingAction === "sync_shop_catalog"}
            leftIcon={<ShoppingBag className="w-3.5 h-3.5" />}
            onClick={() => handleSync("sync_shop_catalog")}
          >
            {syncingAction === "sync_shop_catalog" ? "Syncing..." : "Sync Shop Catalog"}
          </NexaButton>
          <NexaButton
            size="sm"
            variant="primary"
            disabled={syncingAction === "sync_service_menu"}
            leftIcon={<Calendar className="w-3.5 h-3.5" />}
            onClick={() => handleSync("sync_service_menu")}
          >
            {syncingAction === "sync_service_menu" ? "Syncing..." : "Sync Service Menu"}
          </NexaButton>
        </div>
      }
    >
      <div className="space-y-6">
        {toast && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="underline">
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5">
            <NexaCard className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0069FF]" />
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Add Approved Knowledge Source
                </h3>
              </div>
              <form onSubmit={handleCreate} className="space-y-3">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title (e.g. Delivery SLA & Return Policy)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={sourceType}
                    onChange={(e) => setSourceType(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    <option value="faq">Approved FAQ</option>
                    <option value="document">Policy / Document</option>
                    <option value="listing_feed">Property / Service Feed</option>
                  </select>
                  <select
                    value={agentId}
                    onChange={(e) => setAgentId(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    <option value="">Shared (All AI Employees)</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="url"
                  value={documentUrl}
                  onChange={(e) => setDocumentUrl(e.target.value)}
                  placeholder="Reference Document URL (optional)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <textarea
                  rows={5}
                  required
                  value={contentText}
                  onChange={(e) => setContentText(e.target.value)}
                  placeholder="Paste approved facts, prices, opening hours, or Q&A pairs your AI Employees may quote..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <NexaButton type="submit" size="sm" variant="primary" disabled={saving} leftIcon={<Plus className="w-3.5 h-3.5" />} className="w-full">
                  {saving ? "Saving..." : "Approve & Save Knowledge"}
                </NexaButton>
              </form>
            </NexaCard>
          </div>

          <div className="lg:col-span-7">
            <NexaCard className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Active Knowledge Sources ({sources.length})
                </h3>
                <button
                  onClick={loadData}
                  className="text-xs font-bold text-[#0069FF] flex items-center gap-1 hover:underline"
                >
                  <RefreshCw className="w-3 h-3" /> Refresh
                </button>
              </div>

              {loading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0069FF]" />
                  <span>Loading knowledge base...</span>
                </div>
              ) : sources.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--nexa-text-muted)]">
                  No knowledge sources added yet. Use &ldquo;Sync Shop Catalog&rdquo; above or add an approved FAQ on the left.
                </p>
              ) : (
                <div className="space-y-3">
                  {sources.map((src) => (
                    <div
                      key={src.id}
                      className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold text-[var(--nexa-text-primary)]">
                              {src.title}
                            </span>
                            <NexaBadge variant="brand">{src.sourceType}</NexaBadge>
                            <NexaBadge variant={src.isActive ? "success" : "neutral"}>
                              {src.isActive ? "Active" : "Paused"}
                            </NexaBadge>
                          </div>
                          <p className="text-[11px] text-[var(--nexa-text-muted)]">
                            Scope: {src.agentId ? agents.find((a) => a.id === src.agentId)?.name || "Specific Agent" : "All AI Employees"}
                            {src.approvedBy ? ` · Approved by ${src.approvedBy}` : ""}
                            {src.lastSyncedAt ? ` · Synced ${new Date(src.lastSyncedAt).toLocaleString()}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleToggle(src)}
                            disabled={actingId === src.id}
                            className="p-1.5 rounded-lg hover:bg-[var(--nexa-bg-surface)] text-[var(--nexa-text-muted)]"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(src.id)}
                            disabled={actingId === src.id}
                            className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <pre className="text-[11px] text-[var(--nexa-text-secondary)] whitespace-pre-wrap font-sans bg-[var(--nexa-bg-surface)] p-3 rounded-xl border border-[var(--nexa-border)] max-h-36 overflow-y-auto">
                        {src.contentText}
                      </pre>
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
