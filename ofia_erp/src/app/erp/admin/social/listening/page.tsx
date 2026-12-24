"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import {
  socialFetch,
  type SocialListeningMonitor,
  type SocialMentionRecord,
} from "@/lib/social-client";
import {
  Radio,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Truck,
  ShoppingBag,
  UserCheck,
  Power,
  Send,
} from "lucide-react";

const PLATFORM_OPTIONS = ["instagram", "facebook", "x", "linkedin"];

export default function SocialListeningPage() {
  const [monitors, setMonitors] = useState<SocialListeningMonitor[]>([]);
  const [mentions, setMentions] = useState<SocialMentionRecord[]>([]);
  const [summary, setSummary] = useState({ total: 0, negative: 0, escalated: 0, open: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sentimentFilter, setSentimentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // New Monitor form
  const [name, setName] = useState("");
  const [monitorType, setMonitorType] = useState<"keyword" | "hashtag" | "competitor">("keyword");
  const [queryTerms, setQueryTerms] = useState("");
  const [platforms, setPlatforms] = useState<string[]>(["instagram", "x", "facebook"]);
  const [autoEscalate, setAutoEscalate] = useState(true);
  const [escalationRole, setEscalationRole] = useState("dispatcher");
  const [savingMonitor, setSavingMonitor] = useState(false);

  // Capture Mention form
  const [showCapture, setShowCapture] = useState(false);
  const [capMonitorId, setCapMonitorId] = useState("manual");
  const [capPlatform, setCapPlatform] = useState("x");
  const [capAuthor, setCapAuthor] = useState("@");
  const [capContent, setCapContent] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (sentimentFilter) qs.set("sentiment", sentimentFilter);
      if (statusFilter) qs.set("status", statusFilter);
      const res = await socialFetch(`/api/erp/social/listening?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setMonitors(json.monitors || []);
      setMentions(json.mentions || []);
      setSummary(json.summary || { total: 0, negative: 0, escalated: 0, open: 0 });
    } catch (err: any) {
      setError(err?.message || "Failed to load Social Listening workspace.");
    } finally {
      setLoading(false);
    }
  }, [sentimentFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateMonitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingMonitor(true);
    try {
      const res = await socialFetch("/api/erp/social/listening", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          monitorType,
          queryTerms: queryTerms
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          platforms,
          autoEscalateNegative: autoEscalate,
          escalationTargetRole: escalationRole,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to create monitor");
      setName("");
      setQueryTerms("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not create monitor");
    } finally {
      setSavingMonitor(false);
    }
  };

  const handleToggleMonitor = async (m: SocialListeningMonitor) => {
    setActingId(m.id);
    try {
      await socialFetch(`/api/erp/social/listening/${m.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !m.isActive }),
      });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const handleDeleteMonitor = async (id: string) => {
    setActingId(id);
    try {
      await socialFetch(`/api/erp/social/listening/${id}`, { method: "DELETE" });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const handleCaptureMention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capContent.trim()) return;
    setCapturing(true);
    try {
      const res = await socialFetch("/api/erp/social/listening", {
        method: "POST",
        body: JSON.stringify({
          action: "capture_mention",
          monitorId: capMonitorId,
          platform: capPlatform,
          authorHandle: capAuthor.trim() || "@customer",
          content: capContent.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to capture mention");
      setCapContent("");
      setShowCapture(false);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not capture mention");
    } finally {
      setCapturing(false);
    }
  };

  const handleEscalate = async (mentionId: string, targetRole: "dispatcher" | "shop" | "manager") => {
    setActingId(mentionId);
    try {
      const res = await socialFetch(`/api/erp/social/listening/${mentionId}/escalate`, {
        method: "POST",
        body: JSON.stringify({ targetRole }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Escalation failed");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Escalation failed");
    } finally {
      setActingId(null);
    }
  };

  const handleResolveMention = async (mentionId: string) => {
    setActingId(mentionId);
    try {
      await socialFetch(`/api/erp/social/listening/${mentionId}`, {
        method: "PATCH",
        body: JSON.stringify({ entity: "mention", status: "resolved" }),
      });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const togglePlatform = (p: string) => {
    setPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  return (
    <ErpAdminShell
      activeModule="social"
      title="Social Listening & Escalations"
      action={
        <NexaButton
          size="sm"
          variant="primary"
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          onClick={() => setShowCapture((v) => !v)}
        >
          {showCapture ? "Close Mention Form" : "Capture Mention"}
        </NexaButton>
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
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Active Monitors</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
              {monitors.filter((m) => m.isActive).length}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">{monitors.length} total configured</p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Captured Mentions</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">{summary.total}</div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">{summary.open} open for review</p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Negative Sentiment</span>
            <div className="text-2xl font-black text-rose-600">{summary.negative}</div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">Crisis / support watch</p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Escalated Tickets</span>
            <div className="text-2xl font-black text-amber-600">{summary.escalated}</div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">Routed to Dispatch / Shop / Mgr</p>
          </NexaCard>
        </div>

        {/* QUICK CAPTURE / SIMULATE MENTION */}
        {showCapture && (
          <NexaCard className="p-5 border-rose-500/30 space-y-4">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Log or Simulate Social Mention (Auto-Sentiment & Auto-Escalation)
              </h3>
            </div>
            <form onSubmit={handleCaptureMention} className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                value={capMonitorId}
                onChange={(e) => setCapMonitorId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              >
                <option value="manual">Manual / Unlinked Monitor</option>
                {monitors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.autoEscalateNegative ? `Auto → ${m.escalationTargetRole}` : "Manual"})
                  </option>
                ))}
              </select>
              <select
                value={capPlatform}
                onChange={(e) => setCapPlatform(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              >
                {PLATFORM_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p.toUpperCase()}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={capAuthor}
                onChange={(e) => setCapAuthor(e.target.value)}
                placeholder="@customer_handle"
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              />
              <div className="md:col-span-4 flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  value={capContent}
                  onChange={(e) => setCapContent(e.target.value)}
                  placeholder="Paste customer post or mention (e.g. 'My order delivery is delayed 3 days, need refund!')"
                  className="flex-1 px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <NexaButton type="submit" size="sm" variant="primary" disabled={capturing} leftIcon={<Send className="w-3.5 h-3.5" />}>
                  {capturing ? "Scoring..." : "Capture & Score"}
                </NexaButton>
              </div>
            </form>
          </NexaCard>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: MONITORS */}
          <div className="lg:col-span-5 space-y-4">
            <NexaCard className="p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Create Keyword / Brand Monitor
              </h3>
              <form onSubmit={handleCreateMonitor} className="space-y-3">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Monitor Name (e.g. Delivery Complaints)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={monitorType}
                    onChange={(e) => setMonitorType(e.target.value as any)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    <option value="keyword">Keyword</option>
                    <option value="hashtag">Hashtag</option>
                    <option value="competitor">Competitor</option>
                  </select>
                  <select
                    value={escalationRole}
                    onChange={(e) => setEscalationRole(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    <option value="dispatcher">Auto-Escalate → Dispatcher</option>
                    <option value="shop">Auto-Escalate → Shop</option>
                    <option value="manager">Auto-Escalate → Manager</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={queryTerms}
                  onChange={(e) => setQueryTerms(e.target.value)}
                  placeholder="Terms (comma-separated: delay, refund, late)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <div className="flex flex-wrap gap-1.5">
                  {PLATFORM_OPTIONS.map((p) => {
                    const active = platforms.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => togglePlatform(p)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                          active
                            ? "bg-rose-500/10 border-rose-500/40 text-rose-600"
                            : "bg-[var(--nexa-bg-base)] border-[var(--nexa-border)] text-[var(--nexa-text-muted)]"
                        }`}
                      >
                        {p.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center gap-2 text-xs text-[var(--nexa-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={autoEscalate}
                    onChange={(e) => setAutoEscalate(e.target.checked)}
                    className="rounded border-[var(--nexa-border)]"
                  />
                  <span>Auto-escalate negative sentiment mentions</span>
                </label>
                <NexaButton type="submit" size="sm" variant="primary" disabled={savingMonitor} className="w-full">
                  {savingMonitor ? "Creating..." : "Save Monitor"}
                </NexaButton>
              </form>
            </NexaCard>

            <NexaCard className="p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Configured Monitors ({monitors.length})
              </h3>
              {monitors.length === 0 ? (
                <p className="text-xs text-[var(--nexa-text-muted)]">No monitors configured yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {monitors.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-start justify-between gap-2"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-[var(--nexa-text-primary)] truncate">
                            {m.name}
                          </span>
                          <NexaBadge variant={m.isActive ? "success" : "neutral"}>
                            {m.isActive ? "Active" : "Paused"}
                          </NexaBadge>
                        </div>
                        <p className="text-[11px] text-[var(--nexa-text-muted)]">
                          {m.monitorType} · Terms: {m.queryTerms.join(", ") || "All"}
                        </p>
                        <p className="text-[10px] font-mono text-[var(--nexa-text-muted)]">
                          {m.autoEscalateNegative ? `Auto-escalate → ${m.escalationTargetRole}` : "Manual triage"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleToggleMonitor(m)}
                          disabled={actingId === m.id}
                          title={m.isActive ? "Pause monitor" : "Activate monitor"}
                          className="p-1.5 rounded-lg hover:bg-[var(--nexa-bg-surface)] text-[var(--nexa-text-muted)]"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteMonitor(m.id)}
                          disabled={actingId === m.id}
                          title="Delete monitor"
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

          {/* RIGHT: MENTIONS STREAM & ESCALATION */}
          <div className="lg:col-span-7 space-y-4">
            <NexaCard className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Mentions & Escalation Feed
                </h3>
                <div className="flex items-center gap-2">
                  <select
                    value={sentimentFilter}
                    onChange={(e) => setSentimentFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    <option value="">All Sentiments</option>
                    <option value="negative">Negative</option>
                    <option value="neutral">Neutral</option>
                    <option value="positive">Positive</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    <option value="">All Statuses</option>
                    <option value="new">New</option>
                    <option value="escalated">Escalated</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-12 text-xs text-[var(--nexa-text-muted)] gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                  <span>Loading mentions...</span>
                </div>
              ) : mentions.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--nexa-text-muted)]">
                  No mentions match the current filter. Use &ldquo;Capture Mention&rdquo; to log or test sentiment escalation.
                </div>
              ) : (
                <div className="space-y-3">
                  {mentions.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)]">
                            {item.platform}
                          </span>
                          <span className="text-xs font-bold text-[var(--nexa-text-primary)]">
                            {item.authorHandle || "@unknown"}
                          </span>
                          <NexaBadge
                            variant={
                              item.sentiment === "negative"
                                ? "danger"
                                : item.sentiment === "positive"
                                ? "success"
                                : "neutral"
                            }
                          >
                            {item.sentiment} ({item.sentimentScore})
                          </NexaBadge>
                        </div>
                        <NexaBadge
                          variant={
                            item.status === "escalated"
                              ? "warning"
                              : item.status === "resolved"
                              ? "success"
                              : "neutral"
                          }
                        >
                          {item.status}
                          {item.escalationTicketId ? ` · ${item.escalationTicketId}` : ""}
                        </NexaBadge>
                      </div>

                      <p className="text-xs text-[var(--nexa-text-secondary)] leading-relaxed">
                        {item.content}
                      </p>

                      {item.escalatedToRole && (
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-600">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Escalated to {item.escalatedToRole.toUpperCase()}</span>
                        </div>
                      )}

                      <div className="flex items-center flex-wrap gap-2 pt-1">
                        <button
                          onClick={() => handleEscalate(item.id, "dispatcher")}
                          disabled={actingId === item.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20"
                        >
                          <Truck className="w-3 h-3" /> Escalate to Dispatcher
                        </button>
                        <button
                          onClick={() => handleEscalate(item.id, "shop")}
                          disabled={actingId === item.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-500/10 text-rose-600 hover:bg-rose-500/20"
                        >
                          <ShoppingBag className="w-3 h-3" /> Escalate to Shop
                        </button>
                        <button
                          onClick={() => handleEscalate(item.id, "manager")}
                          disabled={actingId === item.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/10 text-indigo-600 hover:bg-indigo-500/20"
                        >
                          <UserCheck className="w-3 h-3" /> Escalate to Manager
                        </button>
                        {item.status !== "resolved" && (
                          <button
                            onClick={() => handleResolveMention(item.id)}
                            disabled={actingId === item.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 ml-auto"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Resolve
                          </button>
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
