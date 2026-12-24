"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import {
  socialFetch,
  type SocialAccountRecord,
  type SocialAssetRecord,
  type SocialCatalogProduct,
  type SocialStrategyCampaign,
  type SocialStrategyDeliverable,
} from "@/lib/social-client";
import {
  Send,
  Calendar,
  Image as ImageIcon,
  ShoppingBag,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Loader2,
  Save,
} from "lucide-react";

function ComposerContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dateParam = searchParams.get("date");
  const editId = searchParams.get("edit");

  const [accounts, setAccounts] = useState<SocialAccountRecord[]>([]);
  const [assets, setAssets] = useState<SocialAssetRecord[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<SocialCatalogProduct[]>([]);
  const [showShopPicker, setShowShopPicker] = useState(false);
  const [showAiStudio, setShowAiStudio] = useState(false);
  const [aiMode, setAiMode] = useState<"generate" | "rewrite" | "repurpose">("generate");
  const [aiTopic, setAiTopic] = useState("");
  const [aiTone, setAiTone] = useState("Warm & Credible");
  const [aiSku, setAiSku] = useState("");
  const [aiResult, setAiResult] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [postType, setPostType] = useState<"feed" | "reel" | "story" | "carousel" | "thread">("feed");
  const [scheduledAt, setScheduledAt] = useState(
    dateParam ? `${dateParam}T10:00` : ""
  );
  const [utmCampaign, setUtmCampaign] = useState("");
  const [linkedSkusText, setLinkedSkusText] = useState("");
  const [strategyCampaignId, setStrategyCampaignId] = useState("");
  const [strategyDeliverableId, setStrategyDeliverableId] = useState("");
  const [strategyCampaigns, setStrategyCampaigns] = useState<SocialStrategyCampaign[]>([]);
  const [strategyDeliverables, setStrategyDeliverables] = useState<SocialStrategyDeliverable[]>([]);
  const [previewPlatform, setPreviewPlatform] = useState<"instagram" | "facebook" | "linkedin" | "x">("instagram");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadComposerData = useCallback(async () => {
    setLoading(true);
    try {
      const [accRes, assetRes, catRes, stratRes] = await Promise.all([
        socialFetch("/api/erp/social/accounts"),
        socialFetch("/api/erp/social/assets"),
        socialFetch("/api/erp/social/catalog"),
        socialFetch("/api/erp/social/strategy"),
      ]);
      const accJson = await accRes.json();
      const assetJson = await assetRes.json();
      const catJson = await catRes.json().catch(() => ({}));
      const stratJson = await stratRes.json().catch(() => ({}));
      if (accJson.success) setAccounts(accJson.accounts || []);
      if (assetJson.success) setAssets(assetJson.assets || []);
      if (catJson.success) setCatalogProducts(catJson.products || []);
      if (stratJson.success) {
        setStrategyCampaigns(stratJson.campaigns || []);
        setStrategyDeliverables(stratJson.deliverables || []);
      }

      if (editId) {
        const postRes = await socialFetch(`/api/erp/social/posts/${encodeURIComponent(editId)}`);
        const postJson = await postRes.json();
        if (postJson.success && postJson.post) {
          const p = postJson.post;
          setTitle(p.title || "");
          setCaption(p.caption || "");
          setPostType(p.post_type || "feed");
          setSelectedAccountIds(Array.isArray(p.target_account_ids) ? p.target_account_ids : []);
          setSelectedAssetIds(Array.isArray(p.media_asset_ids) ? p.media_asset_ids : []);
          setUtmCampaign(p.utm_campaign || "");
          setStrategyCampaignId(p.strategy_campaign_id || "");
          setStrategyDeliverableId(p.strategy_deliverable_id || "");
          setLinkedSkusText(
            Array.isArray(p.linked_shop_skus) ? p.linked_shop_skus.join(", ") : ""
          );
          if (p.scheduled_at) {
            setScheduledAt(new Date(p.scheduled_at).toISOString().slice(0, 16));
          }
        }
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load composer data.");
    } finally {
      setLoading(false);
    }
  }, [editId]);

  useEffect(() => {
    loadComposerData();
  }, [loadComposerData]);

  const toggleAccount = (id: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAsset = (id: string) => {
    setSelectedAssetIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleInsertShopProduct = (prod: SocialCatalogProduct) => {
    const pricePart = prod.unitPrice > 0 ? ` — ₦${prod.unitPrice.toLocaleString("en-NG")}` : "";
    const snippet = `\n\n🛍️ ${prod.productName}${pricePart}\nOrder now: ${prod.checkoutUrl}`;
    setCaption((prev) => (prev.trim() ? `${prev.trim()}${snippet}` : snippet.trim()));
    setLinkedSkusText((prev) => {
      const existing = prev
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (!existing.includes(prod.sku)) existing.push(prod.sku);
      return existing.join(", ");
    });
    setShowShopPicker(false);
    setToast(`Inserted "${prod.productName}" (${prod.sku}) with stock-zero auto-pause.`);
  };

  const handleRunAiStudio = async () => {
    setAiLoading(true);
    setError(null);
    setAiResult(null);
    try {
      const res = await socialFetch("/api/erp/social/ai/generate", {
        method: "POST",
        body: JSON.stringify({
          mode: aiMode,
          topic: aiTopic,
          tone: aiTone,
          sourceCaption: caption,
          sourceType: aiSku ? "shop_product" : "custom",
          sourceId: aiSku,
          sourceText: aiTopic,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "AI generation failed.");
      }
      setAiResult(json.result);
    } catch (err: any) {
      setError(err?.message || "AI Studio error.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (targetStatus: "draft" | "pending_approval" | "scheduled") => {
    if (!caption.trim()) {
      setError("Caption is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        caption: caption.trim(),
        postType,
        targetAccountIds: selectedAccountIds,
        mediaAssetIds: selectedAssetIds,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        utmCampaign: utmCampaign.trim(),
        strategyCampaignId,
        strategyDeliverableId,
        linkedShopSkus: linkedSkusText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        status: targetStatus,
      };

      const res = editId
        ? await socialFetch(`/api/erp/social/posts/${encodeURIComponent(editId)}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await socialFetch("/api/erp/social/posts", {
            method: "POST",
            body: JSON.stringify(payload),
          });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to save post.");
      }

      if (json.downgradedToApproval) {
        setToast("Post submitted to Manager/GM Approvals Queue before scheduling.");
      } else {
        setToast("Post saved successfully!");
      }
      setTimeout(() => router.push("/erp/admin/social/calendar"), 900);
    } catch (err: any) {
      setError(err?.message || "Failed to save post.");
    } finally {
      setSaving(false);
    }
  };

  const selectedMediaPreview = assets.find((a) => selectedAssetIds.includes(a.id));

  return (
    <ErpAdminShell
      activeModule="social"
      title={editId ? "Edit Social Post" : "Multi-Channel Post Composer"}
    >
      <div className="space-y-5">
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

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading composer...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* LEFT 2 COLS: COMPOSER FORM */}
            <NexaCard className="p-5 space-y-5 lg:col-span-2">
              {/* Target Accounts */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
                  Target Channels ({selectedAccountIds.length} selected)
                </label>
                {accounts.length === 0 ? (
                  <p className="text-xs text-[var(--nexa-text-muted)]">
                    No connected accounts yet. Connect a channel under Accounts first.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {accounts.map((acc) => {
                      const active = selectedAccountIds.includes(acc.id);
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => toggleAccount(acc.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? "bg-rose-600 text-white border-rose-600"
                              : "bg-[var(--nexa-bg-base)] text-[var(--nexa-text-primary)] border-[var(--nexa-border)]"
                          }`}
                        >
                          {acc.platform.toUpperCase()} · {acc.displayName}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Title & Post Type */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
                    Campaign / Post Title
                  </label>
                  <input
                    type="text"
                    placeholder="Weekend Flash Promo"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none focus:border-rose-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Format</label>
                  <select
                    value={postType}
                    onChange={(e) => setPostType(e.target.value as any)}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-bold outline-none"
                  >
                    <option value="feed">Feed Post</option>
                    <option value="carousel">Carousel</option>
                    <option value="reel">Reel / Short</option>
                    <option value="story">Story</option>
                    <option value="thread">Thread</option>
                  </select>
                </div>
              </div>

              {/* Caption */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
                    Post Caption *
                  </label>
                  <div className="flex items-center gap-2">
                    <NexaButton
                      type="button"
                      size="sm"
                      variant="outline"
                      leftIcon={<Sparkles className="w-3.5 h-3.5 text-rose-500" />}
                      onClick={() => setShowAiStudio((v) => !v)}
                    >
                      {showAiStudio ? "Hide AI Studio" : "AI Content Studio"}
                    </NexaButton>
                    <span
                      className={`text-[11px] font-mono ${
                        caption.length > 280 ? "text-amber-500" : "text-[var(--nexa-text-muted)]"
                      }`}
                    >
                      {caption.length} chars {caption.length > 280 ? "(exceeds X 280-char limit)" : ""}
                    </span>
                  </div>
                </div>
                {showAiStudio && (
                  <div className="p-3.5 rounded-2xl border border-rose-500/30 bg-rose-500/5 space-y-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      {(["generate", "rewrite", "repurpose"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setAiMode(m);
                            setAiResult(null);
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                            aiMode === m
                              ? "bg-rose-600 text-white"
                              : "bg-[var(--nexa-bg-surface)] text-[var(--nexa-text-muted)]"
                          }`}
                        >
                          {m === "generate" ? "Generate" : m === "rewrite" ? "Multi-Platform Rewrite" : "Repurpose Shop/ERP"}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      {aiMode === "repurpose" && (
                        <select
                          value={aiSku}
                          onChange={(e) => setAiSku(e.target.value)}
                          className="px-3 py-1.5 rounded-xl bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-xs outline-none"
                        >
                          <option value="">Custom Text</option>
                          {catalogProducts.map((p) => (
                            <option key={p.sku} value={p.sku}>
                              {p.productName} ({p.sku})
                            </option>
                          ))}
                        </select>
                      )}
                      {aiMode !== "rewrite" && (
                        <input
                          type="text"
                          placeholder={aiMode === "generate" ? "Topic or product pitch..." : "Optional source text..."}
                          value={aiTopic}
                          onChange={(e) => setAiTopic(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-xs outline-none"
                        />
                      )}
                      <select
                        value={aiTone}
                        onChange={(e) => setAiTone(e.target.value)}
                        className="px-3 py-1.5 rounded-xl bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-xs outline-none"
                      >
                        <option>Warm &amp; Credible</option>
                        <option>Executive B2B</option>
                        <option>Urgent Promo</option>
                      </select>
                      <NexaButton
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={aiLoading}
                        onClick={handleRunAiStudio}
                      >
                        {aiLoading ? "Generating..." : "Run AI"}
                      </NexaButton>
                    </div>
                    {aiResult && (
                      <div className="space-y-2 text-xs">
                        {aiResult.caption && (
                          <div className="p-2.5 rounded-xl bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] space-y-1.5">
                            <p className="whitespace-pre-wrap">{aiResult.caption}</p>
                            <NexaButton
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setCaption(aiResult.caption)}
                            >
                              Apply to Caption
                            </NexaButton>
                          </div>
                        )}
                        {aiResult.instagram && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(["instagram", "linkedin", "x", "whatsapp"] as const).map((plat) =>
                              aiResult[plat] ? (
                                <div
                                  key={plat}
                                  className="p-2 rounded-xl bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] space-y-1"
                                >
                                  <div className="font-bold uppercase text-[10px] text-rose-600">
                                    {plat}
                                  </div>
                                  <p className="text-[11px] line-clamp-3">{aiResult[plat]}</p>
                                  <button
                                    type="button"
                                    onClick={() => setCaption(aiResult[plat])}
                                    className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                                  >
                                    Use this
                                  </button>
                                </div>
                              ) : null
                            )}
                          </div>
                        )}
                        {Array.isArray(aiResult.posts) && (
                          <div className="space-y-1.5">
                            {aiResult.posts.map((p: any, i: number) => (
                              <div
                                key={i}
                                className="p-2 rounded-xl bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-[10px] text-rose-600">{p.angle}</div>
                                  <div className="text-[11px] truncate">{p.caption}</div>
                                </div>
                                <NexaButton
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setCaption(p.caption)}
                                >
                                  Apply
                                </NexaButton>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
                <textarea
                  rows={5}
                  placeholder="Write your announcement, product pitch, and call-to-action..."
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none focus:border-rose-500"
                />
              </div>

              {/* Media Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)] flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-rose-500" />
                    Attach Media from Cloudinary Library ({selectedAssetIds.length} selected)
                  </label>
                  <NexaButton
                    type="button"
                    size="sm"
                    variant="outline"
                    leftIcon={<ShoppingBag className="w-3.5 h-3.5" />}
                    onClick={() => setShowShopPicker((v) => !v)}
                  >
                    {showShopPicker ? "Hide Shop Catalog" : `Insert Shop Product (${catalogProducts.length})`}
                  </NexaButton>
                </div>
                {showShopPicker && (
                  <div className="p-3 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-2 max-h-52 overflow-y-auto">
                    {catalogProducts.length === 0 ? (
                      <p className="text-xs text-[var(--nexa-text-muted)]">
                        No Shop inventory items found for this tenant.
                      </p>
                    ) : (
                      catalogProducts.map((prod) => (
                        <div
                          key={prod.sku}
                          className="flex items-center justify-between gap-2 p-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)]"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[var(--nexa-text-primary)] truncate">
                              {prod.productName}
                            </div>
                            <div className="text-[10px] font-mono text-[var(--nexa-text-muted)]">
                              {prod.sku} · ₦{prod.unitPrice.toLocaleString("en-NG")} · Stock: {prod.currentStock}
                            </div>
                          </div>
                          <NexaButton
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={prod.currentStock <= 0}
                            onClick={() => handleInsertShopProduct(prod)}
                          >
                            {prod.currentStock <= 0 ? "Out of Stock" : "Insert"}
                          </NexaButton>
                        </div>
                      ))
                    )}
                  </div>
                )}
                {assets.length === 0 ? (
                  <p className="text-xs text-[var(--nexa-text-muted)]">
                    No media uploaded yet. Visit Media &amp; Kit to upload or import Shop photos.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-40 overflow-y-auto p-1">
                    {assets.map((a) => {
                      const active = selectedAssetIds.includes(a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => toggleAsset(a.id)}
                          className={`aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                            active ? "border-rose-600 ring-2 ring-rose-500/30" : "border-[var(--nexa-border)]"
                          }`}
                        >
                          <img src={a.mediaUrl} alt={a.title} className="w-full h-full object-cover" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Schedule, UTM & Shop SKUs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)] flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> Schedule Time
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
                    UTM Campaign Tag
                  </label>
                  <input
                    type="text"
                    placeholder="dec_flash_sale"
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
                    Linked Shop SKUs (Stock Guard)
                  </label>
                  <input
                    type="text"
                    placeholder="SKU-101, SKU-204"
                    value={linkedSkusText}
                    onChange={(e) => setLinkedSkusText(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono outline-none"
                  />
                </div>
              </div>

              {/* Strategy & Operations Alignment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
                    Strategy Campaign Alignment (Optional)
                  </label>
                  <select
                    value={strategyCampaignId}
                    onChange={(e) => setStrategyCampaignId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                  >
                    <option value="">-- Link to Strategy Campaign --</option>
                    {strategyCampaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
                    Strategy Deliverable (Optional)
                  </label>
                  <select
                    value={strategyDeliverableId}
                    onChange={(e) => setStrategyDeliverableId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                  >
                    <option value="">-- Link to Deliverable --</option>
                    {strategyDeliverables.map((d) => (
                      <option key={d.id} value={d.id}>
                        [{d.departmentCode}] {d.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-[var(--nexa-border)] flex items-center justify-end gap-2 flex-wrap">
                <NexaButton
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  leftIcon={<Save className="w-3.5 h-3.5" />}
                  onClick={() => handleSubmit("draft")}
                >
                  Save Draft
                </NexaButton>
                <NexaButton
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}
                  onClick={() => handleSubmit("pending_approval")}
                >
                  Submit for Approval
                </NexaButton>
                <NexaButton
                  size="sm"
                  variant="primary"
                  disabled={saving}
                  leftIcon={saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  onClick={() => handleSubmit("scheduled")}
                >
                  Schedule Post
                </NexaButton>
              </div>
            </NexaCard>

            {/* RIGHT COL: LIVE PLATFORM PREVIEW */}
            <NexaCard className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Live Preview
                </h3>
                <NexaBadge variant="brand">{previewPlatform.toUpperCase()}</NexaBadge>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(["instagram", "facebook", "linkedin", "x"] as const).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() => setPreviewPlatform(plat)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                      previewPlatform === plat
                        ? "bg-rose-600 text-white"
                        : "bg-[var(--nexa-bg-base)] text-[var(--nexa-text-muted)]"
                    }`}
                  >
                    {plat}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-rose-600 text-white flex items-center justify-center text-xs font-black">
                    OF
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[var(--nexa-text-primary)]">
                      Your Brand Page
                    </div>
                    <div className="text-[10px] text-[var(--nexa-text-muted)]">
                      {scheduledAt ? new Date(scheduledAt).toLocaleString() : "Just now"}
                    </div>
                  </div>
                </div>

                {selectedMediaPreview && (
                  <div className="aspect-square rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900">
                    <img
                      src={selectedMediaPreview.mediaUrl}
                      alt="Preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <p className="text-xs text-[var(--nexa-text-primary)] whitespace-pre-wrap break-words">
                  {caption || "Your post caption preview will appear here..."}
                </p>
              </div>
            </NexaCard>
          </div>
        )}
      </div>
    </ErpAdminShell>
  );
}

export default function SocialComposerPage() {
  return (
    <Suspense
      fallback={
        <ErpAdminShell activeModule="social" title="Multi-Channel Post Composer">
          <div className="py-20 flex items-center justify-center text-xs text-[var(--nexa-text-muted)]">
            Loading Composer...
          </div>
        </ErpAdminShell>
      }
    >
      <ComposerContent />
    </Suspense>
  );
}
