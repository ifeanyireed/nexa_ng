"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import {
  socialFetch,
  type SocialAssetRecord,
  type SocialBrandKit,
  type SocialShopPhoto,
} from "@/lib/social-client";
import { getClientTenantSlug } from "@/lib/accounting-client";
import {
  Image as ImageIcon,
  UploadCloud,
  Palette,
  ShoppingBag,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Search,
  Loader2,
  Plus,
} from "lucide-react";

export default function SocialMediaLibraryPage() {
  const [tab, setTab] = useState<"library" | "shop" | "brand_kit">("library");
  const [assets, setAssets] = useState<SocialAssetRecord[]>([]);
  const [shopPhotos, setShopPhotos] = useState<SocialShopPhoto[]>([]);
  const [brandKit, setBrandKit] = useState<SocialBrandKit>({
    primaryColor: "#E11D48",
    secondaryColor: "#111827",
    accentColor: "#F59E0B",
    fontHeading: "Inter",
    watermarkText: "",
    defaultHashtags: "",
  });
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [savingKit, setSavingKit] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/assets?includeShop=true");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to load media library.");
      }
      setAssets(json.assets || []);
      setShopPhotos(json.shopPhotos || []);
      if (json.brandKit) setBrandKit(json.brandKit);
    } catch (err: any) {
      setError(err?.message || "Failed to load media library.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const handleUploadFile = async (file: File) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const tenantSlug = getClientTenantSlug();
      const formData = new FormData();
      formData.append("file", file);
      if (tenantSlug) formData.append("tenantSlug", tenantSlug);
      formData.append("folder", `${tenantSlug || "tenant"}/social`);

      const uploadRes = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok || !uploadJson.url) {
        throw new Error(uploadJson?.error || "Upload failed.");
      }

      const saveRes = await socialFetch("/api/erp/social/assets", {
        method: "POST",
        body: JSON.stringify({
          title: file.name.replace(/\.[^.]+$/, ""),
          mediaUrl: uploadJson.url,
          mediaType: file.type.startsWith("video/") ? "video" : "image",
          cloudinaryPublicId: uploadJson.public_id || "",
        }),
      });
      const saveJson = await saveRes.json();
      if (!saveRes.ok || !saveJson.success) {
        throw new Error(saveJson?.error || "Failed to register asset.");
      }
      setToast("Media asset uploaded to tenant Cloudinary library.");
      await loadAssets();
    } catch (err: any) {
      setError(err?.message || "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleImportShopPhoto = async (photo: SocialShopPhoto) => {
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/assets", {
        method: "POST",
        body: JSON.stringify({
          title: photo.productName,
          mediaUrl: photo.imageUrl,
          mediaType: "image",
          linkedShopSku: photo.sku,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to import Shop photo.");
      }
      setToast(`Imported "${photo.productName}" into Social Media Library.`);
      await loadAssets();
    } catch (err: any) {
      setError(err?.message || "Import failed.");
    }
  };

  const handleDeleteAsset = async (id: string) => {
    try {
      const res = await socialFetch(`/api/erp/social/assets/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Delete failed.");
      }
      setToast("Asset removed.");
      await loadAssets();
    } catch (err: any) {
      setError(err?.message || "Delete failed.");
    }
  };

  const handleSaveBrandKit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingKit(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/assets", {
        method: "POST",
        body: JSON.stringify({
          action: "save_brand_kit",
          ...brandKit,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to save Brand Kit.");
      }
      setToast("Tenant Brand Kit saved.");
    } catch (err: any) {
      setError(err?.message || "Failed to save Brand Kit.");
    } finally {
      setSavingKit(false);
    }
  };

  const filteredAssets = assets.filter((a) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      a.title.toLowerCase().includes(q) ||
      a.linkedShopSku.toLowerCase().includes(q)
    );
  });

  return (
    <ErpAdminShell
      activeModule="social"
      title="Social Media Library & Brand Kit"
      action={
        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shadow-xs">
          {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
          <span>{uploading ? "Uploading..." : "Upload Media"}</span>
          <input
            type="file"
            accept="image/*,video/*"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUploadFile(f);
              e.target.value = "";
            }}
          />
        </label>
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

        {/* TAB BAR */}
        <div className="flex items-center gap-2 flex-wrap">
          <NexaButton
            size="sm"
            variant={tab === "library" ? "primary" : "outline"}
            leftIcon={<ImageIcon className="w-3.5 h-3.5" />}
            onClick={() => setTab("library")}
          >
            Media Library ({assets.length})
          </NexaButton>
          <NexaButton
            size="sm"
            variant={tab === "shop" ? "primary" : "outline"}
            leftIcon={<ShoppingBag className="w-3.5 h-3.5" />}
            onClick={() => setTab("shop")}
          >
            Shop Product Photos ({shopPhotos.length})
          </NexaButton>
          <NexaButton
            size="sm"
            variant={tab === "brand_kit" ? "primary" : "outline"}
            leftIcon={<Palette className="w-3.5 h-3.5" />}
            onClick={() => setTab("brand_kit")}
          >
            Brand Kit
          </NexaButton>
        </div>

        {tab === "library" && (
          <NexaCard className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-[var(--nexa-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search media title or SKU..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none focus:border-rose-500"
                />
              </div>
              <span className="text-xs text-[var(--nexa-text-muted)]">
                Auto-generates 1:1, 4:5, 9:16 &amp; 16:9 Cloudinary variants
              </span>
            </div>

            {loading ? (
              <div className="py-16 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading media library...</span>
              </div>
            ) : filteredAssets.length === 0 ? (
              <div className="py-16 text-center text-xs text-[var(--nexa-text-muted)]">
                No media assets found. Upload an image/video or import product photos from Ofia Shop.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {filteredAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] overflow-hidden flex flex-col justify-between"
                  >
                    <div className="aspect-square bg-slate-100 dark:bg-slate-900 overflow-hidden relative">
                      <img
                        src={asset.mediaUrl}
                        alt={asset.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--nexa-text-primary)] truncate">
                          {asset.title || "Untitled"}
                        </span>
                        {asset.linkedShopSku && (
                          <NexaBadge variant="neutral">{asset.linkedShopSku}</NexaBadge>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--nexa-border)]">
                        <div className="flex items-center gap-1.5 text-[10px] font-mono">
                          {["square_1_1", "portrait_4_5", "vertical_9_16"].map((k) =>
                            asset.aspectVariants?.[k] ? (
                              <a
                                key={k}
                                href={asset.aspectVariants[k]}
                                target="_blank"
                                rel="noreferrer"
                                className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 hover:underline flex items-center gap-0.5"
                              >
                                {k.replace("square_", "").replace("portrait_", "").replace("vertical_", "").replace("_", ":")}
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            ) : null
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteAsset(asset.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          title="Delete asset"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </NexaCard>
        )}

        {tab === "shop" && (
          <NexaCard className="p-5 space-y-4">
            <p className="text-xs text-[var(--nexa-text-muted)]">
              Synced directly from your tenant&apos;s <code className="font-mono">shop_inventory</code>. Import product photos into your Social Media Library with automatic SKU linking.
            </p>
            {shopPhotos.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--nexa-text-muted)]">
                No Shop inventory items with product images found.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {shopPhotos.map((p) => (
                  <div
                    key={p.sku}
                    className="rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] overflow-hidden flex flex-col justify-between"
                  >
                    <div className="aspect-square bg-slate-100 dark:bg-slate-900 overflow-hidden">
                      <img src={p.imageUrl} alt={p.productName} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-3 space-y-2">
                      <div className="text-xs font-bold text-[var(--nexa-text-primary)] truncate">
                        {p.productName}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--nexa-text-muted)]">
                        <span className="font-mono">{p.sku}</span>
                        <span>Stock: {p.currentStock}</span>
                      </div>
                      <NexaButton
                        size="sm"
                        variant="outline"
                        className="w-full text-xs"
                        leftIcon={<Plus className="w-3.5 h-3.5" />}
                        onClick={() => handleImportShopPhoto(p)}
                      >
                        Import to Social Library
                      </NexaButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </NexaCard>
        )}

        {tab === "brand_kit" && (
          <NexaCard className="p-5 max-w-2xl">
            <form onSubmit={handleSaveBrandKit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Primary Color</label>
                  <input
                    type="color"
                    value={brandKit.primaryColor}
                    onChange={(e) => setBrandKit({ ...brandKit, primaryColor: e.target.value })}
                    className="w-full h-10 rounded-xl border border-[var(--nexa-border)] cursor-pointer"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Secondary Color</label>
                  <input
                    type="color"
                    value={brandKit.secondaryColor}
                    onChange={(e) => setBrandKit({ ...brandKit, secondaryColor: e.target.value })}
                    className="w-full h-10 rounded-xl border border-[var(--nexa-border)] cursor-pointer"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Accent Color</label>
                  <input
                    type="color"
                    value={brandKit.accentColor}
                    onChange={(e) => setBrandKit({ ...brandKit, accentColor: e.target.value })}
                    className="w-full h-10 rounded-xl border border-[var(--nexa-border)] cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Heading Font</label>
                  <input
                    type="text"
                    value={brandKit.fontHeading}
                    onChange={(e) => setBrandKit({ ...brandKit, fontHeading: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Watermark Text</label>
                  <input
                    type="text"
                    placeholder="@yourbrand"
                    value={brandKit.watermarkText}
                    onChange={(e) => setBrandKit({ ...brandKit, watermarkText: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Default Hashtags</label>
                <textarea
                  rows={3}
                  placeholder="#OfiaShop #LagosBusiness #MadeInNigeria"
                  value={brandKit.defaultHashtags}
                  onChange={(e) => setBrandKit({ ...brandKit, defaultHashtags: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none"
                />
              </div>

              <NexaButton type="submit" size="sm" variant="primary" disabled={savingKit}>
                {savingKit ? "Saving..." : "Save Brand Kit"}
              </NexaButton>
            </form>
          </NexaCard>
        )}
      </div>
    </ErpAdminShell>
  );
}
