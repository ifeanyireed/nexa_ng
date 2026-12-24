"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import {
  socialFetch,
  type SocialBioLinkRecord,
  type SocialBioPageConfig,
} from "@/lib/social-client";
import {
  Link2,
  Plus,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Loader2,
  Save,
} from "lucide-react";

export default function SocialLinkInBioPage() {
  const [tenantSlug, setTenantSlug] = useState("");
  const [page, setPage] = useState<SocialBioPageConfig>({
    slug: "",
    headline: "",
    bioText: "",
    themeConfig: { primaryColor: "#E11D48", backgroundColor: "#0F172A" },
    autoSyncShop: true,
    autoSyncDeals: true,
    autoSyncCareers: false,
    crmLeadFormEnabled: true,
    isPublished: true,
  });
  const [links, setLinks] = useState<SocialBioLinkRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBio = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/bio");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to load Link-in-Bio settings.");
      }
      setTenantSlug(json.tenantSlug || "");
      if (json.page) setPage(json.page);
      setLinks(json.links || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load Link-in-Bio.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBio();
  }, [loadBio]);

  const handleAddLink = () => {
    setLinks((prev) => [
      ...prev,
      {
        id: `bio_lnk_${Date.now()}`,
        blockType: "custom_link",
        title: "New Storefront Link",
        targetUrl: "https://",
        utmSource: "social",
        utmMedium: "bio",
        utmCampaign: "link_in_bio",
        clickCount: 0,
        isActive: true,
      },
    ]);
  };

  const handleUpdateLink = (idx: number, patch: Partial<SocialBioLinkRecord>) => {
    setLinks((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const handleRemoveLink = (idx: number) => {
    setLinks((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/bio", {
        method: "PUT",
        body: JSON.stringify({ page, links }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to save Link-in-Bio.");
      }
      setToast("Link-in-Bio micro-storefront saved & published!");
      await loadBio();
    } catch (err: any) {
      setError(err?.message || "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  const publicUrl =
    typeof window !== "undefined" && tenantSlug
      ? `${window.location.origin}/bio/${tenantSlug}`
      : `/bio/${tenantSlug}`;

  return (
    <ErpAdminShell
      activeModule="social"
      title="Dynamic Link-in-Bio & Smart UTM Builder"
      action={
        <div className="flex items-center gap-2">
          {tenantSlug && (
            <a href={`/bio/${tenantSlug}`} target="_blank" rel="noreferrer">
              <NexaButton size="sm" variant="outline" leftIcon={<ExternalLink className="w-3.5 h-3.5" />}>
                Open Live Bio
              </NexaButton>
            </a>
          )}
          <NexaButton
            size="sm"
            variant="primary"
            disabled={saving}
            leftIcon={<Save className="w-3.5 h-3.5" />}
            onClick={handleSave}
          >
            {saving ? "Saving..." : "Save & Publish"}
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
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading Link-in-Bio builder...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* LEFT 2 COLS: BUILDER */}
            <div className="space-y-5 lg:col-span-2">
              <NexaCard className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-rose-500" />
                    <span className="text-sm font-extrabold">Public Bio URL</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="text-xs font-mono px-2.5 py-1 rounded-lg bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)]">
                      {publicUrl}
                    </code>
                    <NexaButton
                      size="sm"
                      variant="outline"
                      leftIcon={<Copy className="w-3 h-3" />}
                      onClick={() => {
                        navigator.clipboard.writeText(publicUrl);
                        setToast("Bio link copied to clipboard!");
                      }}
                    >
                      Copy
                    </NexaButton>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold">Headline</label>
                    <input
                      type="text"
                      value={page.headline}
                      onChange={(e) => setPage({ ...page, headline: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-xs font-bold">Accent</label>
                      <input
                        type="color"
                        value={page.themeConfig.primaryColor}
                        onChange={(e) =>
                          setPage({
                            ...page,
                            themeConfig: { ...page.themeConfig, primaryColor: e.target.value },
                          })
                        }
                        className="w-full h-9 rounded-xl border border-[var(--nexa-border)] cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold">Background</label>
                      <input
                        type="color"
                        value={page.themeConfig.backgroundColor}
                        onChange={(e) =>
                          setPage({
                            ...page,
                            themeConfig: { ...page.themeConfig, backgroundColor: e.target.value },
                          })
                        }
                        className="w-full h-9 rounded-xl border border-[var(--nexa-border)] cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold">Bio Description</label>
                  <textarea
                    rows={2}
                    value={page.bioText}
                    onChange={(e) => setPage({ ...page, bioText: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                  {[
                    { key: "autoSyncShop", label: "Auto-sync Shop" },
                    { key: "autoSyncCareers", label: "Show Careers" },
                    { key: "crmLeadFormEnabled", label: "CRM Lead Form" },
                    { key: "isPublished", label: "Published" },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2 p-2.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-bold cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean((page as any)[item.key])}
                        onChange={(e) => setPage({ ...page, [item.key]: e.target.checked })}
                        className="accent-rose-600"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </NexaCard>

              {/* CUSTOM LINKS + UTM BUILDER */}
              <NexaCard className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold">Custom Links &amp; Smart UTM Builder</h3>
                  <NexaButton
                    size="sm"
                    variant="outline"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    onClick={handleAddLink}
                  >
                    Add Link
                  </NexaButton>
                </div>

                <div className="space-y-3">
                  {links.map((lnk, idx) => (
                    <div
                      key={lnk.id}
                      className="p-3.5 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Button Title"
                          value={lnk.title}
                          onChange={(e) => handleUpdateLink(idx, { title: e.target.value })}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-xs font-bold outline-none"
                        />
                        <span className="text-[11px] font-mono text-[var(--nexa-text-muted)]">
                          {lnk.clickCount} clicks
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveLink(idx)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <input
                        type="url"
                        placeholder="https://..."
                        value={lnk.targetUrl}
                        onChange={(e) => handleUpdateLink(idx, { targetUrl: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-xs font-mono outline-none"
                      />

                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          placeholder="utm_source"
                          value={lnk.utmSource}
                          onChange={(e) => handleUpdateLink(idx, { utmSource: e.target.value })}
                          className="px-2.5 py-1 rounded-lg bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-[11px] font-mono outline-none"
                        />
                        <input
                          type="text"
                          placeholder="utm_medium"
                          value={lnk.utmMedium}
                          onChange={(e) => handleUpdateLink(idx, { utmMedium: e.target.value })}
                          className="px-2.5 py-1 rounded-lg bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-[11px] font-mono outline-none"
                        />
                        <input
                          type="text"
                          placeholder="utm_campaign"
                          value={lnk.utmCampaign}
                          onChange={(e) => handleUpdateLink(idx, { utmCampaign: e.target.value })}
                          className="px-2.5 py-1 rounded-lg bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-[11px] font-mono outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </NexaCard>
            </div>

            {/* RIGHT COL: MOBILE PREVIEW */}
            <NexaCard className="p-5 flex flex-col items-center">
              <span className="text-xs font-bold text-[var(--nexa-text-muted)] mb-3">
                Mobile Preview
              </span>
              <div
                className="w-full max-w-[300px] rounded-[2rem] border-4 border-slate-800 p-5 text-white space-y-4 min-h-[480px] shadow-xl"
                style={{ backgroundColor: page.themeConfig.backgroundColor || "#0F172A" }}
              >
                <div className="text-center space-y-1.5 pt-2">
                  <div
                    className="w-14 h-14 rounded-full mx-auto flex items-center justify-center font-black text-lg"
                    style={{ backgroundColor: page.themeConfig.primaryColor || "#E11D48" }}
                  >
                    {(page.headline || tenantSlug || "OF").slice(0, 2).toUpperCase()}
                  </div>
                  <h4 className="text-sm font-black">{page.headline || tenantSlug}</h4>
                  <p className="text-[11px] opacity-80">{page.bioText}</p>
                </div>

                <div className="space-y-2">
                  {links
                    .filter((l) => l.isActive)
                    .map((l) => (
                      <div
                        key={l.id}
                        className="w-full py-2.5 px-3 rounded-xl text-center text-xs font-bold bg-white/10 border border-white/15 truncate"
                      >
                        {l.title}
                      </div>
                    ))}
                  {page.autoSyncShop && (
                    <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-center opacity-80">
                      + Auto-synced Ofia Shop Products
                    </div>
                  )}
                  {page.crmLeadFormEnabled && (
                    <div
                      className="py-2 px-3 rounded-xl text-center text-xs font-bold"
                      style={{ backgroundColor: page.themeConfig.primaryColor || "#E11D48" }}
                    >
                      Contact / Request Quote
                    </div>
                  )}
                </div>
              </div>
            </NexaCard>
          </div>
        )}
      </div>
    </ErpAdminShell>
  );
}
