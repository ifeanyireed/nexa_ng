"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaModal } from "@/components/nexa/NexaModal";
import {
  socialFetch,
  type SocialAccountRecord,
  type SocialBrandRecord,
  type SocialProviderStatus,
} from "@/lib/social-client";
import { getClientTenantSlug } from "@/lib/accounting-client";
import {
  Sparkles,
  Building2,
  Globe,
  Zap,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Plus,
  ExternalLink,
  Key,
  AlertTriangle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Lock,
  Calendar,
  PenSquare,
  Link2,
} from "lucide-react";

const PROVIDER_GUIDES: Record<string, string[]> = {
  instagram: [
    "Convert your Instagram profile to a Business or Creator account.",
    "Link it to a Facebook Page inside Meta Business Suite.",
    "Click Connect OAuth (or paste a Page/IG Graph token for manual setup).",
  ],
  facebook: [
    "Ensure you are an Admin of the Facebook Page in Meta Business Suite.",
    "Click Connect OAuth and grant pages_manage_posts & pages_messaging scopes.",
  ],
  linkedin: [
    "Confirm you have Super Admin access on your LinkedIn Company Page.",
    "Click Connect OAuth to authorize w_member_social and r_organization_social.",
  ],
  x: [
    "Ensure your X (Twitter) handle is active and not suspended.",
    "Click Connect OAuth (PKCE) or paste your OAuth 2.0 Bearer/User token.",
  ],
  whatsapp: [
    "Open Meta Developer Portal → WhatsApp → API Setup.",
    "Copy your Phone Number ID (External Platform ID) and System User Access Token.",
    "Click Connect Token below and paste both values into your encrypted vault.",
  ],
  tiktok: [
    "Switch your TikTok account to a Business Account.",
    "Paste your TikTok Open API handle and access token via Connect Token.",
  ],
  youtube: [
    "Verify your YouTube Brand Channel is active in Google Studio.",
    "Connect using your YouTube Data API channel ID and OAuth token.",
  ],
};

const STEPS = [
  { num: 1, label: "Brand Workspace", icon: Building2 },
  { num: 2, label: "Connect Handles", icon: Globe },
  { num: 3, label: "Bio & Automation", icon: Zap },
  { num: 4, label: "Review & Launch", icon: CheckCircle2 },
];

function SocialWizardContent() {
  const searchParams = useSearchParams();
  const stepParam = Number(searchParams.get("step") || "1");
  const connectedParam = searchParams.get("connected");
  const brandIdParam = searchParams.get("brandId") || "";
  const errorParam = searchParams.get("error");

  const [step, setStep] = useState<number>(
    stepParam >= 1 && stepParam <= 4 ? stepParam : 1
  );
  const [brands, setBrands] = useState<SocialBrandRecord[]>([]);
  const [accounts, setAccounts] = useState<SocialAccountRecord[]>([]);
  const [providers, setProviders] = useState<SocialProviderStatus[]>([]);
  const [planName, setPlanName] = useState("Growth");
  const [brandQuota, setBrandQuota] = useState({ used: 0, limit: 2 });
  const [accountQuota, setAccountQuota] = useState({ used: 0, limit: 5 });
  const [vaultConfigured, setVaultConfigured] = useState(true);
  const [selectedBrandId, setSelectedBrandId] = useState<string>(brandIdParam);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Step 1: Create Brand form
  const [showNewBrandForm, setShowNewBrandForm] = useState(false);
  const [brandName, setBrandName] = useState("");
  const [brandIndustry, setBrandIndustry] = useState("");
  const [brandWebsite, setBrandWebsite] = useState("");
  const [brandColor, setBrandColor] = useState("#E11D48");
  const [brandTone, setBrandTone] = useState("professional");
  const [brandHashtags, setBrandHashtags] = useState("");
  const [savingBrand, setSavingBrand] = useState(false);

  // Step 2: Provider guide & Manual connect modal
  const [expandedGuide, setExpandedGuide] = useState<string | null>("instagram");
  const [manualProvider, setManualProvider] = useState<SocialProviderStatus | null>(null);
  const [manualHandle, setManualHandle] = useState("");
  const [manualDisplayName, setManualDisplayName] = useState("");
  const [manualExternalId, setManualExternalId] = useState("");
  const [manualAccessToken, setManualAccessToken] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);

  // Step 3: Bio & Starter Automation
  const [enableBio, setEnableBio] = useState(true);
  const [enableAutoRule, setEnableAutoRule] = useState(true);
  const [autoKeywords, setAutoKeywords] = useState("PRICE, ORDER, BUY, HOW MUCH");
  const [autoDmReply, setAutoDmReply] = useState(
    "Thanks for reaching out! Tap our storefront link to check live stock and place your order instantly."
  );
  const [applyingStep3, setApplyingStep3] = useState(false);
  const [step3Applied, setStep3Applied] = useState<{ bio: boolean; rule: boolean }>({
    bio: false,
    rule: false,
  });

  const loadWizardData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [brandsRes, accountsRes] = await Promise.all([
        socialFetch("/api/erp/social/brands"),
        socialFetch("/api/erp/social/accounts"),
      ]);

      const brandsJson = await brandsRes.json();
      if (!brandsRes.ok || !brandsJson.success) {
        throw new Error(brandsJson?.error || `HTTP ${brandsRes.status}`);
      }
      const fetchedBrands: SocialBrandRecord[] = brandsJson.brands || [];
      setBrands(fetchedBrands);
      setPlanName(brandsJson.planName || brandsJson.planTier || "Growth");
      setBrandQuota(brandsJson.quota || { used: fetchedBrands.length, limit: 2 });

      if (fetchedBrands.length === 0) {
        setShowNewBrandForm(true);
      } else if (!selectedBrandId) {
        const def = fetchedBrands.find((b) => b.isDefault) || fetchedBrands[0];
        setSelectedBrandId(def.id);
      }

      const accJson = await accountsRes.json();
      if (accountsRes.ok && accJson.success) {
        setAccounts(accJson.accounts || []);
        setProviders(accJson.providers || []);
        setAccountQuota(accJson.quota || { used: 0, limit: 5 });
        setVaultConfigured(Boolean(accJson.vaultConfigured));
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load Social Setup Wizard.");
    } finally {
      setLoading(false);
    }
  }, [selectedBrandId]);

  useEffect(() => {
    loadWizardData();
  }, [loadWizardData]);

  useEffect(() => {
    if (connectedParam) {
      setToast(`Connected ${connectedParam.toUpperCase()} handle to your brand workspace.`);
    }
    if (errorParam) {
      setError(errorParam);
    }
  }, [connectedParam, errorParam]);

  const activeBrand = brands.find((b) => b.id === selectedBrandId) || null;
  const brandAccounts = selectedBrandId
    ? accounts.filter((a) => a.brandId === selectedBrandId || !a.brandId)
    : accounts;

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    setSavingBrand(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/brands", {
        method: "POST",
        body: JSON.stringify({
          name: brandName.trim(),
          industry: brandIndustry.trim(),
          websiteUrl: brandWebsite.trim(),
          primaryColor: brandColor,
          toneOfVoice: brandTone,
          defaultHashtags: brandHashtags.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Could not create brand workspace.");
      }
      setSelectedBrandId(json.brand.id);
      setBrandName("");
      setBrandIndustry("");
      setBrandWebsite("");
      setBrandHashtags("");
      setShowNewBrandForm(false);
      setToast(`Brand workspace "${json.brand.name}" created. Now connect its social handles.`);
      await loadWizardData();
      setStep(2);
    } catch (err: any) {
      setError(err?.message || "Failed to create brand.");
    } finally {
      setSavingBrand(false);
    }
  };

  const handleStartOAuth = async (providerKey: string) => {
    const tenantSlug = getClientTenantSlug();
    if (!tenantSlug) {
      setError("Missing tenant context.");
      return;
    }
    try {
      const qs = new URLSearchParams({
        tenant: tenantSlug,
        returnTo: "wizard",
      });
      if (selectedBrandId) qs.set("brandId", selectedBrandId);
      const res = await socialFetch(
        `/api/erp/social/oauth/${encodeURIComponent(providerKey)}/start?${qs.toString()}`
      );
      const json = await res.json();
      if (!res.ok || !json.authUrl) {
        throw new Error(
          json?.missingEnvVars?.length
            ? `${json.error} Missing env: ${json.missingEnvVars.join(", ")}`
            : json?.error || "OAuth initialization failed."
        );
      }
      window.location.href = json.authUrl;
    } catch (err: any) {
      setError(err?.message || "OAuth initialization failed.");
    }
  };

  const handleConnectManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualProvider) return;
    setSavingAccount(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/accounts", {
        method: "POST",
        body: JSON.stringify({
          platform: manualProvider.provider,
          brandId: selectedBrandId,
          externalAccountId: manualExternalId.trim() || manualHandle.trim(),
          accountHandle: manualHandle.trim(),
          displayName: manualDisplayName.trim() || manualHandle.trim(),
          accessToken: manualAccessToken.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to connect handle.");
      }
      setToast(`Connected ${manualProvider.name} (${manualHandle}).`);
      setManualProvider(null);
      setManualHandle("");
      setManualDisplayName("");
      setManualExternalId("");
      setManualAccessToken("");
      await loadWizardData();
    } catch (err: any) {
      setError(err?.message || "Failed to connect handle.");
    } finally {
      setSavingAccount(false);
    }
  };

  const handleApplyStep3 = async () => {
    setApplyingStep3(true);
    setError(null);
    const tenantSlug = getClientTenantSlug();
    try {
      let bioDone = step3Applied.bio;
      let ruleDone = step3Applied.rule;

      if (enableBio && !bioDone) {
        const res = await socialFetch("/api/erp/social/bio", {
          method: "POST",
          body: JSON.stringify({
            slug: activeBrand?.slug || tenantSlug || "brand",
            headline: activeBrand?.name || "Official Storefront",
            bioText: activeBrand?.tagline || "Shop our latest catalog, book services, or chat with us.",
            themeConfig: {
              primaryColor: activeBrand?.primaryColor || "#E11D48",
              backgroundColor: "#0F172A",
            },
            autoSyncShop: true,
            autoSyncDeals: true,
            crmLeadFormEnabled: true,
            isPublished: true,
          }),
        });
        if (res.ok) bioDone = true;
      }

      if (enableAutoRule && !ruleDone) {
        const res = await socialFetch("/api/erp/social/automation", {
          method: "POST",
          body: JSON.stringify({
            name: `${activeBrand?.name || "Brand"} Starter DM-to-Order`,
            triggerSurface: "both",
            keywords: autoKeywords
              .split(",")
              .map((k) => k.trim())
              .filter(Boolean),
            matchMode: "contains",
            dmReplyTemplate: autoDmReply.trim(),
            publicReplyTemplate: "Sent you a DM with details!",
            isActive: true,
          }),
        });
        if (res.ok) ruleDone = true;
      }

      setStep3Applied({ bio: bioDone, rule: ruleDone });
      setStep(4);
    } catch (err: any) {
      setError(err?.message || "Failed to apply Link-in-Bio / Automation setup.");
    } finally {
      setApplyingStep3(false);
    }
  };

  return (
    <ErpAdminShell
      activeModule="social"
      title="Social Setup Wizard"
      action={
        <Link href="/erp/admin/social/accounts">
          <NexaButton size="sm" variant="outline" leftIcon={<Globe className="w-3.5 h-3.5" />}>
            All Accounts
          </NexaButton>
        </Link>
      }
    >
      <div className="space-y-6 max-w-5xl mx-auto">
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
            <button onClick={() => setError(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* QUOTA SUMMARY BANNER */}
        <NexaCard className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-extrabold text-[var(--nexa-text-primary)]">
                  Guided Brand &amp; Handle Onboarding
                </span>
                <NexaBadge variant="brand">{planName} Plan</NexaBadge>
              </div>
              <p className="text-[11px] text-[var(--nexa-text-muted)]">
                Brands: <strong>{brandQuota.used} / {brandQuota.limit}</strong> · Connected Handles:{" "}
                <strong>{accountQuota.used} / {accountQuota.limit}</strong>
              </p>
            </div>
          </div>
          {vaultConfigured ? (
            <NexaBadge variant="success">AES-256-GCM Vault Ready</NexaBadge>
          ) : (
            <NexaBadge variant="warning">Set SOCIAL_VAULT_SECRET</NexaBadge>
          )}
        </NexaCard>

        {/* STEPPER */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.num;
            const completed = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`p-3 rounded-2xl border text-left transition-all flex items-center gap-2.5 ${
                  active
                    ? "border-rose-500 bg-rose-500/10 text-rose-600"
                    : completed
                    ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-600"
                    : "border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-[var(--nexa-text-muted)]"
                }`}
              >
                <div className="w-7 h-7 rounded-lg bg-current/10 flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase">Step {s.num}</div>
                  <div className="text-xs font-bold truncate">{s.label}</div>
                </div>
              </button>
            );
          })}
        </div>

        {loading ? (
          <NexaCard className="p-12 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
            <span>Loading wizard state...</span>
          </NexaCard>
        ) : (
          <>
            {/* STEP 1: BRAND WORKSPACE */}
            {step === 1 && (
              <NexaCard className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                      Step 1 — Select or Create a Brand Workspace
                    </h3>
                    <p className="text-xs text-[var(--nexa-text-muted)]">
                      Your {planName} plan allows up to {brandQuota.limit} brand workspace(s) and {accountQuota.limit} social handles.
                    </p>
                  </div>
                  {brandQuota.used < brandQuota.limit && (
                    <NexaButton
                      size="sm"
                      variant="outline"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => setShowNewBrandForm((v) => !v)}
                    >
                      {showNewBrandForm ? "Hide Form" : "New Brand"}
                    </NexaButton>
                  )}
                </div>

                {brands.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {brands.map((b) => {
                      const isSelected = b.id === selectedBrandId;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setSelectedBrandId(b.id)}
                          className={`p-4 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 ${
                            isSelected
                              ? "border-rose-500 bg-rose-500/5"
                              : "border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] hover:border-rose-500/40"
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: b.primaryColor || "#E11D48" }}
                              />
                              <span className="text-xs font-extrabold text-[var(--nexa-text-primary)] truncate">
                                {b.name}
                              </span>
                              {b.isDefault && <NexaBadge variant="brand">Default</NexaBadge>}
                            </div>
                            <p className="text-[11px] text-[var(--nexa-text-muted)]">
                              {b.industry || "General"} · {b.accountsCount} handle(s)
                            </p>
                          </div>
                          {isSelected && <CheckCircle2 className="w-4 h-4 text-rose-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {brandQuota.used >= brandQuota.limit && showNewBrandForm && (
                  <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 text-xs text-amber-700 dark:text-amber-300">
                    You have reached your {planName} plan limit of {brandQuota.limit} brand(s). Upgrade to Scale (5 brands) or Enterprise (25 brands) in Tenant Billing to add more.
                  </div>
                )}

                {showNewBrandForm && brandQuota.used < brandQuota.limit && (
                  <form onSubmit={handleCreateBrand} className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-3">
                    <div className="text-xs font-extrabold text-[var(--nexa-text-primary)]">
                      Create Brand Workspace
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={brandName}
                        onChange={(e) => setBrandName(e.target.value)}
                        placeholder="Brand Name (e.g. ReedBreed Fashion) *"
                        className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-xs"
                      />
                      <input
                        type="text"
                        value={brandIndustry}
                        onChange={(e) => setBrandIndustry(e.target.value)}
                        placeholder="Industry (e.g. Retail, Logistics, EdTech)"
                        className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-xs"
                      />
                      <input
                        type="url"
                        value={brandWebsite}
                        onChange={(e) => setBrandWebsite(e.target.value)}
                        placeholder="Website / Storefront URL (https://...)"
                        className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <select
                          value={brandTone}
                          onChange={(e) => setBrandTone(e.target.value)}
                          className="flex-1 px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-xs"
                        >
                          <option value="professional">Professional Tone</option>
                          <option value="warm_friendly">Warm &amp; Friendly</option>
                          <option value="bold_energetic">Bold &amp; Energetic</option>
                          <option value="luxury">Luxury Editorial</option>
                        </select>
                        <input
                          type="color"
                          value={brandColor}
                          onChange={(e) => setBrandColor(e.target.value)}
                          title="Brand Accent Color"
                          className="w-10 h-9 rounded-xl border border-[var(--nexa-border)] cursor-pointer"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      value={brandHashtags}
                      onChange={(e) => setBrandHashtags(e.target.value)}
                      placeholder="Default Hashtags (e.g. #LagosStyle #SameDayDelivery)"
                      className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-xs"
                    />
                    <NexaButton type="submit" size="sm" variant="primary" disabled={savingBrand}>
                      {savingBrand ? "Creating Brand..." : "Save Brand & Continue →"}
                    </NexaButton>
                  </form>
                )}

                <div className="flex justify-end pt-2 border-t border-[var(--nexa-border)]">
                  <NexaButton
                    size="sm"
                    variant="primary"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    onClick={() => setStep(2)}
                  >
                    Next: Connect Social Handles
                  </NexaButton>
                </div>
              </NexaCard>
            )}

            {/* STEP 2: CONNECT SOCIAL HANDLES */}
            {step === 2 && (
              <NexaCard className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                      Step 2 — Hook Up Social Media Handles{" "}
                      {activeBrand ? `for ${activeBrand.name}` : ""}
                    </h3>
                    <p className="text-xs text-[var(--nexa-text-muted)]">
                      Connected {accountQuota.used} of {accountQuota.limit} allowed handles on {planName}. Expand any channel for setup steps.
                    </p>
                  </div>
                  <NexaBadge variant={brandAccounts.length > 0 ? "success" : "neutral"}>
                    {brandAccounts.length} connected
                  </NexaBadge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {providers.map((p) => {
                    const guide = PROVIDER_GUIDES[p.provider] || [];
                    const isExpanded = expandedGuide === p.provider;
                    const connectedHere = brandAccounts.filter((a) => a.platform === p.provider);
                    return (
                      <div
                        key={p.provider}
                        className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-extrabold text-[var(--nexa-text-primary)]">
                                {p.name}
                              </span>
                              {connectedHere.length > 0 && (
                                <NexaBadge variant="success">
                                  {connectedHere.length} linked
                                </NexaBadge>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--nexa-text-muted)] mt-0.5">
                              {p.description}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedGuide(isExpanded ? null : p.provider)}
                            className="text-[11px] font-bold text-rose-600 flex items-center gap-0.5 shrink-0"
                          >
                            <span>Guide</span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        {isExpanded && guide.length > 0 && (
                          <ol className="list-decimal list-inside space-y-1 text-[11px] text-[var(--nexa-text-secondary)] bg-[var(--nexa-bg-surface)] p-2.5 rounded-xl border border-[var(--nexa-border)]">
                            {guide.map((line, i) => (
                              <li key={i}>{line}</li>
                            ))}
                          </ol>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          {p.oauthSupported && p.configured && (
                            <NexaButton
                              size="sm"
                              variant="primary"
                              className="flex-1 text-xs"
                              leftIcon={<ExternalLink className="w-3 h-3" />}
                              onClick={() => handleStartOAuth(p.provider)}
                            >
                              Connect OAuth
                            </NexaButton>
                          )}
                          <NexaButton
                            size="sm"
                            variant="outline"
                            className="flex-1 text-xs"
                            leftIcon={<Key className="w-3 h-3" />}
                            onClick={() => setManualProvider(p)}
                          >
                            {p.oauthSupported && p.configured ? "Manual Token" : "Connect Handle"}
                          </NexaButton>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--nexa-border)]">
                  <NexaButton
                    size="sm"
                    variant="outline"
                    leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
                    onClick={() => setStep(1)}
                  >
                    Back
                  </NexaButton>
                  <NexaButton
                    size="sm"
                    variant="primary"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    onClick={() => setStep(3)}
                  >
                    Next: Bio &amp; Automation
                  </NexaButton>
                </div>
              </NexaCard>
            )}

            {/* STEP 3: LINK IN BIO & STARTER AUTOMATION */}
            {step === 3 && (
              <NexaCard className="p-6 space-y-5">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                    Step 3 — Link-in-Bio &amp; Starter DM Automation
                  </h3>
                  <p className="text-xs text-[var(--nexa-text-muted)]">
                    Optionally launch your dynamic `/bio/[tenantSlug]` landing page and a starter DM-to-order keyword rule right now.
                  </p>
                </div>

                <div className="space-y-4">
                  <label className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableBio}
                      onChange={(e) => setEnableBio(e.target.checked)}
                      className="mt-1"
                    />
                    <div className="space-y-1">
                      <div className="text-xs font-extrabold text-[var(--nexa-text-primary)] flex items-center gap-2">
                        <Link2 className="w-3.5 h-3.5 text-rose-500" />
                        <span>Publish Dynamic Link-in-Bio Page</span>
                      </div>
                      <p className="text-[11px] text-[var(--nexa-text-muted)]">
                        Auto-syncs live Shop products, active deals, and a CRM lead capture form using{" "}
                        <strong>{activeBrand?.name || "your brand"}</strong> colors.
                      </p>
                    </div>
                  </label>

                  <div className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-3">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enableAutoRule}
                        onChange={(e) => setEnableAutoRule(e.target.checked)}
                        className="mt-1"
                      />
                      <div>
                        <div className="text-xs font-extrabold text-[var(--nexa-text-primary)] flex items-center gap-2">
                          <Zap className="w-3.5 h-3.5 text-rose-500" />
                          <span>Enable Starter DM-to-Order Keyword Rule</span>
                        </div>
                        <p className="text-[11px] text-[var(--nexa-text-muted)]">
                          Automatically replies when customers comment or DM pricing keywords.
                        </p>
                      </div>
                    </label>

                    {enableAutoRule && (
                      <div className="grid grid-cols-1 gap-2 pl-6">
                        <input
                          type="text"
                          value={autoKeywords}
                          onChange={(e) => setAutoKeywords(e.target.value)}
                          placeholder="Keywords (comma-separated)"
                          className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-xs"
                        />
                        <textarea
                          rows={2}
                          value={autoDmReply}
                          onChange={(e) => setAutoDmReply(e.target.value)}
                          className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-xs"
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--nexa-border)]">
                  <NexaButton
                    size="sm"
                    variant="outline"
                    leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
                    onClick={() => setStep(2)}
                  >
                    Back
                  </NexaButton>
                  <div className="flex items-center gap-2">
                    <NexaButton size="sm" variant="outline" onClick={() => setStep(4)}>
                      Skip for Now
                    </NexaButton>
                    <NexaButton
                      size="sm"
                      variant="primary"
                      disabled={applyingStep3}
                      onClick={handleApplyStep3}
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      {applyingStep3 ? "Applying..." : "Apply & Review"}
                    </NexaButton>
                  </div>
                </div>
              </NexaCard>
            )}

            {/* STEP 4: REVIEW & LAUNCH */}
            {step === 4 && (
              <NexaCard className="p-6 space-y-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                      Step 4 — Social Command Readiness Check
                    </h3>
                    <p className="text-xs text-[var(--nexa-text-muted)]">
                      Your brand workspace and connected channels are ready for publishing.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-1">
                    <div className="font-bold text-[var(--nexa-text-primary)] flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-rose-500" />
                      <span>Brand Workspace</span>
                    </div>
                    <div className="text-[var(--nexa-text-muted)]">
                      {activeBrand ? `${activeBrand.name} (${brandQuota.used}/${brandQuota.limit} used)` : "No brand selected yet"}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-1">
                    <div className="font-bold text-[var(--nexa-text-primary)] flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-rose-500" />
                      <span>Connected Handles</span>
                    </div>
                    <div className="text-[var(--nexa-text-muted)]">
                      {brandAccounts.length} connected ({accountQuota.used}/{accountQuota.limit} plan quota)
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-1">
                    <div className="font-bold text-[var(--nexa-text-primary)] flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Token Security</span>
                    </div>
                    <div className="text-[var(--nexa-text-muted)]">
                      {vaultConfigured ? "AES-256-GCM Encrypted Vault Active" : "Pending SOCIAL_VAULT_SECRET"}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-1">
                    <div className="font-bold text-[var(--nexa-text-primary)] flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-rose-500" />
                      <span>Bio &amp; Automation</span>
                    </div>
                    <div className="text-[var(--nexa-text-muted)]">
                      Bio: {step3Applied.bio ? "Published" : "Configure anytime"} · Rule:{" "}
                      {step3Applied.rule ? "Active" : "Configure anytime"}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--nexa-border)]">
                  <Link href="/erp/admin/social/composer">
                    <NexaButton size="sm" variant="primary" leftIcon={<PenSquare className="w-3.5 h-3.5" />}>
                      Create First Post
                    </NexaButton>
                  </Link>
                  <Link href="/erp/admin/social/calendar">
                    <NexaButton size="sm" variant="outline" leftIcon={<Calendar className="w-3.5 h-3.5" />}>
                      Open Calendar
                    </NexaButton>
                  </Link>
                  {brandQuota.used < brandQuota.limit && (
                    <NexaButton
                      size="sm"
                      variant="outline"
                      leftIcon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setShowNewBrandForm(true);
                        setStep(1);
                      }}
                    >
                      Set Up Another Brand
                    </NexaButton>
                  )}
                </div>
              </NexaCard>
            )}
          </>
        )}
      </div>

      {/* MANUAL / API TOKEN CONNECT MODAL */}
      <NexaModal
        isOpen={!!manualProvider}
        onClose={() => setManualProvider(null)}
        title={`Connect ${manualProvider?.name || "Channel"}`}
        subtitle={
          activeBrand
            ? `Linking handle to brand workspace: ${activeBrand.name}`
            : "Store channel handle and encrypted API token"
        }
      >
        <form onSubmit={handleConnectManual} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
              Account Handle / Phone Number *
            </label>
            <input
              type="text"
              required
              placeholder="@brandname or +2348000000000"
              value={manualHandle}
              onChange={(e) => setManualHandle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none focus:border-rose-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
              Display Name *
            </label>
            <input
              type="text"
              required
              placeholder="Official Brand Page"
              value={manualDisplayName}
              onChange={(e) => setManualDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none focus:border-rose-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
              External Platform ID (Optional)
            </label>
            <input
              type="text"
              placeholder="Page ID / Phone Number ID"
              value={manualExternalId}
              onChange={(e) => setManualExternalId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono outline-none focus:border-rose-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
              Access Token (Encrypted at Rest)
            </label>
            <input
              type="password"
              placeholder="Paste platform access token..."
              value={manualAccessToken}
              onChange={(e) => setManualAccessToken(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono outline-none focus:border-rose-500"
            />
          </div>
          <div className="pt-3 border-t border-[var(--nexa-border)] flex items-center justify-end gap-2">
            <NexaButton type="button" size="sm" variant="outline" onClick={() => setManualProvider(null)}>
              Cancel
            </NexaButton>
            <NexaButton
              type="submit"
              size="sm"
              variant="primary"
              disabled={savingAccount}
              leftIcon={savingAccount ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            >
              {savingAccount ? "Connecting..." : "Connect Handle"}
            </NexaButton>
          </div>
        </form>
      </NexaModal>
    </ErpAdminShell>
  );
}

export default function SocialWizardPage() {
  return (
    <Suspense
      fallback={
        <ErpAdminShell activeModule="social" title="Social Setup Wizard">
          <div className="py-20 flex items-center justify-center text-xs text-[var(--nexa-text-muted)]">
            Loading Social Setup Wizard...
          </div>
        </ErpAdminShell>
      }
    >
      <SocialWizardContent />
    </Suspense>
  );
}
