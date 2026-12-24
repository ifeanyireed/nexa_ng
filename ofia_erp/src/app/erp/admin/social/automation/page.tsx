"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaModal } from "@/components/nexa/NexaModal";
import {
  socialFetch,
  type SocialAutomationRule,
  type SocialCatalogProduct,
} from "@/lib/social-client";
import {
  Zap,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Play,
  Loader2,
} from "lucide-react";

export default function SocialAutomationPage() {
  const [rules, setRules] = useState<SocialAutomationRule[]>([]);
  const [products, setProducts] = useState<SocialCatalogProduct[]>([]);
  const [quota, setQuota] = useState({ used: 0, limit: 10 });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Simulator
  const [simSurface, setSimSurface] = useState<"comment" | "dm">("comment");
  const [simText, setSimText] = useState("");
  const [simResult, setSimResult] = useState<any>(null);
  const [simulating, setSimulating] = useState(false);

  // New Rule Modal
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [name, setName] = useState("");
  const [triggerSurface, setTriggerSurface] = useState<"both" | "comment" | "dm">("both");
  const [keywordsText, setKeywordsText] = useState("PRICE, ORDER");
  const [matchMode, setMatchMode] = useState<"contains" | "exact">("contains");
  const [linkedShopSku, setLinkedShopSku] = useState("");
  const [storefrontCheckoutUrl, setStorefrontCheckoutUrl] = useState("");
  const [publicReplyTemplate, setPublicReplyTemplate] = useState(
    "Hi {{name}}! We just sent you the price & direct order link in your DM."
  );
  const [dmReplyTemplate, setDmReplyTemplate] = useState(
    "Hi {{name}}, {{product}} is {{price}}. Complete your order here: {{checkout_url}}"
  );
  const [cooldownMinutes, setCooldownMinutes] = useState("60");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rulesRes, catRes] = await Promise.all([
        socialFetch("/api/erp/social/automation"),
        socialFetch("/api/erp/social/catalog"),
      ]);
      const rulesJson = await rulesRes.json();
      const catJson = await catRes.json().catch(() => ({}));
      if (!rulesRes.ok || !rulesJson.success) {
        throw new Error(rulesJson?.error || "Failed to load automation rules.");
      }
      setRules(rulesJson.rules || []);
      if (rulesJson.quota) setQuota(rulesJson.quota);
      if (catJson.success) setProducts(catJson.products || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load automation rules.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/automation", {
        method: "POST",
        body: JSON.stringify({
          name,
          triggerSurface,
          keywords: keywordsText.split(",").map((k) => k.trim()).filter(Boolean),
          matchMode,
          linkedShopSku,
          storefrontCheckoutUrl,
          publicReplyTemplate,
          dmReplyTemplate,
          cooldownMinutes: Number(cooldownMinutes) || 60,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to create rule.");
      }
      setToast(`Created automation rule "${name}".`);
      setIsNewOpen(false);
      setName("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to create rule.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRule = async (rule: SocialAutomationRule) => {
    try {
      const res = await socialFetch(`/api/erp/social/automation/${encodeURIComponent(rule.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !rule.isActive }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to toggle rule.");
      }
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to update rule.");
    }
  };

  const handleDeleteRule = async (id: string) => {
    try {
      const res = await socialFetch(`/api/erp/social/automation/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Delete failed.");
      }
      setToast("Automation rule deleted.");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Delete failed.");
    }
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simText.trim()) return;
    setSimulating(true);
    setSimResult(null);
    try {
      const res = await socialFetch("/api/erp/social/automation", {
        method: "POST",
        body: JSON.stringify({
          action: "simulate",
          surface: simSurface,
          text: simText,
        }),
      });
      const json = await res.json();
      if (json.success) setSimResult(json.simulation);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <ErpAdminShell
      activeModule="social"
      title="DM-to-Order & Comment Automation"
      action={
        <NexaButton
          size="sm"
          variant="primary"
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          onClick={() => setIsNewOpen(true)}
        >
          New Automation Rule
        </NexaButton>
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
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* QUOTA + SIMULATOR */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <NexaCard className="p-5 space-y-2">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-rose-500" />
              <span className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Active Rules Quota
              </span>
            </div>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
              {quota.used} / {quota.limit}
            </div>
            <p className="text-xs text-[var(--nexa-text-muted)]">
              Webhook triggers enforce Redis per-user cooldowns to prevent spam replies.
            </p>
          </NexaCard>

          <NexaCard className="p-5 space-y-3 lg:col-span-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--nexa-text-primary)]">
              Live Keyword Simulator
            </h3>
            <form onSubmit={handleSimulate} className="flex flex-col sm:flex-row gap-2">
              <select
                value={simSurface}
                onChange={(e) => setSimSurface(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-bold outline-none"
              >
                <option value="comment">Comment</option>
                <option value="dm">Direct Message</option>
              </select>
              <input
                type="text"
                placeholder='Test comment/DM e.g. "How much is the price?"'
                value={simText}
                onChange={(e) => setSimText(e.target.value)}
                className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
              />
              <NexaButton
                type="submit"
                size="sm"
                variant="primary"
                disabled={simulating}
                leftIcon={<Play className="w-3.5 h-3.5" />}
              >
                Test Rule
              </NexaButton>
            </form>
            {simResult && (
              <div className="p-3 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs space-y-1">
                {!simResult.matched ? (
                  <span className="text-[var(--nexa-text-muted)]">No active rule matched this text.</span>
                ) : (
                  <>
                    <div className="font-bold text-emerald-600">
                      Matched Rule: {simResult.ruleName}
                    </div>
                    {simResult.publicReply && (
                      <div><strong>Public Reply:</strong> {simResult.publicReply}</div>
                    )}
                    {simResult.dmReply && (
                      <div><strong>DM Reply:</strong> {simResult.dmReply}</div>
                    )}
                  </>
                )}
              </div>
            )}
          </NexaCard>
        </div>

        {/* RULES LIST */}
        <NexaCard className="p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
            Configured Automation Rules ({rules.length})
          </h3>
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading rules...</span>
            </div>
          ) : rules.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--nexa-text-muted)]">
              No automation rules yet. Create one to auto-reply with Storefront checkout links.
            </div>
          ) : (
            <div className="space-y-3">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                        {r.name}
                      </span>
                      <NexaBadge variant={r.isActive ? "success" : "neutral"}>
                        {r.isActive ? "Active" : "Paused"}
                      </NexaBadge>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600">
                        {r.triggerSurface.toUpperCase()} · {r.matchMode}
                      </span>
                      {r.linkedShopSku && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                          SKU: {r.linkedShopSku}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {r.keywords.map((kw) => (
                        <span
                          key={kw}
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)]"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                    <p className="text-[11px] text-[var(--nexa-text-muted)]">
                      Triggered {r.triggerCount} times · Cooldown: {r.cooldownMinutes}m
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <NexaButton
                      size="sm"
                      variant="outline"
                      onClick={() => handleToggleRule(r)}
                    >
                      {r.isActive ? "Pause" : "Activate"}
                    </NexaButton>
                    <button
                      type="button"
                      onClick={() => handleDeleteRule(r.id)}
                      className="p-2 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </NexaCard>
      </div>

      {/* NEW RULE MODAL */}
      <NexaModal
        isOpen={isNewOpen}
        onClose={() => setIsNewOpen(false)}
        title="Create DM-to-Order Automation Rule"
        subtitle="Automatically reply to comments or DMs with Storefront checkout links"
      >
        <form onSubmit={handleCreateRule} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs font-bold">Rule Name *</label>
            <input
              type="text"
              required
              placeholder="Solar Inverter Price Auto-DM"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold">Trigger Surface</label>
              <select
                value={triggerSurface}
                onChange={(e) => setTriggerSurface(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-bold outline-none"
              >
                <option value="both">Comments &amp; DMs</option>
                <option value="comment">Comments Only</option>
                <option value="dm">DMs Only</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold">Match Mode</label>
              <select
                value={matchMode}
                onChange={(e) => setMatchMode(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-bold outline-none"
              >
                <option value="contains">Contains Keyword</option>
                <option value="exact">Exact Match</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold">Keywords (comma-separated) *</label>
            <input
              type="text"
              required
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold">Linked Shop Product</label>
              <select
                value={linkedShopSku}
                onChange={(e) => {
                  const sku = e.target.value;
                  setLinkedShopSku(sku);
                  const found = products.find((p) => p.sku === sku);
                  if (found) setStorefrontCheckoutUrl(found.checkoutUrl);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
              >
                <option value="">-- Optional SKU --</option>
                {products.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.productName} ({p.sku})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold">Cooldown (Minutes)</label>
              <input
                type="number"
                value={cooldownMinutes}
                onChange={(e) => setCooldownMinutes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold">Public Comment Reply Template</label>
            <textarea
              rows={2}
              value={publicReplyTemplate}
              onChange={(e) => setPublicReplyTemplate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold">DM Checkout Reply Template</label>
            <textarea
              rows={2}
              value={dmReplyTemplate}
              onChange={(e) => setDmReplyTemplate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
            />
            <p className="text-[10px] text-[var(--nexa-text-muted)]">
              Variables: <code>{"{{name}}"}</code>, <code>{"{{product}}"}</code>, <code>{"{{price}}"}</code>, <code>{"{{checkout_url}}"}</code>
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--nexa-border)] flex justify-end gap-2">
            <NexaButton type="button" size="sm" variant="outline" onClick={() => setIsNewOpen(false)}>
              Cancel
            </NexaButton>
            <NexaButton type="submit" size="sm" variant="primary" disabled={saving}>
              {saving ? "Saving..." : "Save Rule"}
            </NexaButton>
          </div>
        </form>
      </NexaModal>
    </ErpAdminShell>
  );
}
