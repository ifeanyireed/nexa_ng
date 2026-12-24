"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import {
  socialFetch,
  type SocialOverviewPayload,
  type SocialAnalyticsFunnel,
} from "@/lib/social-client";
import { exportSocialExecutivePdf } from "@/lib/social-analytics-pdf";
import {
  Share2,
  Globe,
  Calendar,
  MessageSquare,
  Zap,
  Sparkles,
  Image as ImageIcon,
  ShieldCheck,
  Target,
  DollarSign,
  Radio,
  BarChart3,
  Gift,
  Link2,
  Users,
  ShoppingBag,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Lock,
  Loader2,
  Download,
} from "lucide-react";

const FEATURE_CARDS = [
  { key: "social_accounts", label: "Accounts & OAuth Vault", href: "/erp/admin/social/accounts", icon: Globe, phase: "Phase 0" },
  { key: "social_calendar", label: "Content Calendar & Publishing", href: "/erp/admin/social/calendar", icon: Calendar, phase: "Phase 1" },
  { key: "social_media_kit", label: "Cloudinary Media & Brand Kit", href: "/erp/admin/social/media", icon: ImageIcon, phase: "Phase 1" },
  { key: "social_approvals", label: "Role-Based Approvals", href: "/erp/admin/social/calendar", icon: ShieldCheck, phase: "Phase 1" },
  { key: "social_catalog_sync", label: "Live Shop Catalog Sync", href: "/erp/admin/social/composer", icon: ShoppingBag, phase: "Phase 2" },
  { key: "social_automation", label: "DM-to-Order Automation", href: "/erp/admin/social/automation", icon: Zap, phase: "Phase 2" },
  { key: "social_link_in_bio", label: "Dynamic Link-in-Bio", href: "/erp/admin/social/bio", icon: Link2, phase: "Phase 2" },
  { key: "social_inbox", label: "Unified Social Inbox & CRM", href: "/erp/admin/social/inbox", icon: MessageSquare, phase: "Phase 3" },
  { key: "social_ai_studio", label: "AI Content Studio", href: "/erp/admin/social/composer", icon: Sparkles, phase: "Phase 3" },
  { key: "social_strategy_sync", label: "Strategy & Ops Sync", href: "/erp/admin/social/calendar", icon: Target, phase: "Phase 4" },
  { key: "social_roi_accounting", label: "Paid Spend & Accounting ROI", href: "/erp/admin/social/roi", icon: DollarSign, phase: "Phase 4" },
  { key: "social_listening", label: "Social Listening & Escalations", href: "/erp/admin/social/listening", icon: Radio, phase: "Phase 5" },
  { key: "social_creators", label: "Creators & Affiliates", href: "/erp/admin/social/creators", icon: Gift, phase: "Phase 5" },
  { key: "social_advocacy", label: "Employee & Field Advocacy", href: "/erp/admin/social/advocacy", icon: Users, phase: "Phase 5" },
  { key: "social_analytics", label: "Executive Analytics & PDF", href: "/erp/admin/social", icon: BarChart3, phase: "Phase 5" },
];

export default function SocialOverviewPage() {
  const [data, setData] = useState<SocialOverviewPayload | null>(null);
  const [analytics, setAnalytics] = useState<SocialAnalyticsFunnel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, anRes] = await Promise.all([
        socialFetch("/api/erp/social/overview"),
        socialFetch("/api/erp/social/analytics"),
      ]);
      const json = await ovRes.json();
      if (!ovRes.ok || !json.success) {
        throw new Error(json?.error || `HTTP ${ovRes.status}`);
      }
      setData(json);

      if (anRes.ok) {
        const anJson = await anRes.json();
        if (anJson?.success) setAnalytics(anJson);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load Social Media Manager overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const metrics = data?.metrics;
  const quotas = data?.quotas;

  return (
    <ErpAdminShell
      activeModule="social"
      title="Social Media Manager"
      action={
        <div className="flex items-center gap-2">
          <NexaButton
            size="sm"
            variant="outline"
            leftIcon={<Download className="w-3.5 h-3.5" />}
            disabled={!analytics}
            onClick={() => analytics && exportSocialExecutivePdf(analytics, data)}
          >
            Export Executive PDF
          </NexaButton>
          <Link href="/erp/admin/social/wizard">
            <NexaButton size="sm" variant="outline" leftIcon={<Sparkles className="w-3.5 h-3.5" />}>
              Setup Wizard
            </NexaButton>
          </Link>
          <Link href="/erp/admin/social/accounts">
            <NexaButton size="sm" variant="primary" leftIcon={<Globe className="w-3.5 h-3.5" />}>
              Connect Accounts
            </NexaButton>
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-sm text-[var(--nexa-text-muted)] gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
            <span>Loading Social Media Manager workspace...</span>
          </div>
        ) : error ? (
          <NexaCard className="p-6 border-rose-500/30 bg-rose-500/5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[var(--nexa-text-primary)]">
                  Unable to load Social Media Manager
                </h3>
                <p className="text-xs text-[var(--nexa-text-muted)]">{error}</p>
                <NexaButton size="sm" variant="outline" onClick={loadOverview}>
                  Retry
                </NexaButton>
              </div>
            </div>
          </NexaCard>
        ) : (
          <>
            {/* VAULT & TOKEN HEALTH BANNER */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center shrink-0">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                      Tenant Social Command Hub
                    </h2>
                    <NexaBadge variant="brand">{data?.planTier || "GROWTH"}</NexaBadge>
                    {data?.vaultConfigured ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" /> AES-256-GCM Vault Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full">
                        <Lock className="w-3 h-3" /> Set SOCIAL_VAULT_SECRET for OAuth
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--nexa-text-muted)] mt-0.5">
                    Connected to dedicated Neon DB for <span className="font-mono font-semibold">{data?.tenantSlug}</span>.
                  </p>
                </div>
              </div>

              <Link
                href="/erp/admin/social/accounts"
                className="text-xs font-bold text-rose-600 hover:underline flex items-center gap-1 shrink-0"
              >
                <span>Manage OAuth Accounts</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* KPI STRIP */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <NexaCard className="p-4 space-y-1">
                <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
                  Connected Channels
                </span>
                <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
                  {metrics?.connectedAccounts ?? 0}
                  <span className="text-xs font-mono text-[var(--nexa-text-muted)] ml-1">
                    / {quotas?.maxSocialAccounts ?? 5}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--nexa-text-muted)]">
                  {metrics?.totalBrands ?? 0} / {quotas?.maxBrands ?? 2} brands · {(metrics?.expiringAccounts || 0) + (metrics?.expiredAccounts || 0)} needing attention
                </p>
              </NexaCard>

              <NexaCard className="p-4 space-y-1">
                <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
                  Scheduled / Published
                </span>
                <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
                  {metrics?.scheduledPosts ?? 0} / {metrics?.publishedPosts ?? 0}
                </div>
                <p className="text-[11px] text-[var(--nexa-text-muted)]">
                  {metrics?.pendingApprovals ?? 0} awaiting RBAC approval
                </p>
              </NexaCard>

              <NexaCard className="p-4 space-y-1">
                <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
                  Open Social Inbox
                </span>
                <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
                  {metrics?.openInbox ?? 0}
                </div>
                <p className="text-[11px] text-[var(--nexa-text-muted)]">
                  {metrics?.escalatedInbox ?? 0} escalated tickets
                </p>
              </NexaCard>

              <NexaCard className="p-4 space-y-1">
                <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
                  Growth Engines
                </span>
                <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
                  {(metrics?.activeAutomationRules ?? 0) + (metrics?.activeCreators ?? 0)}
                </div>
                <p className="text-[11px] text-[var(--nexa-text-muted)]">
                  {metrics?.activeAutomationRules ?? 0} rules · {metrics?.activeCreators ?? 0} creators · {metrics?.activeAdvocacyKits ?? 0} kits
                </p>
              </NexaCard>
            </div>

            {/* EXECUTIVE FUNNEL & CHANNEL PERFORMANCE */}
            {analytics && (
              <NexaCard className="p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                      Executive Conversion Funnel &amp; Channel Attribution
                    </h3>
                    <p className="text-xs text-[var(--nexa-text-muted)]">
                      Live 30-day rollup across Impressions, Bio/Advocacy Clicks, CRM Leads, and Paid Revenue.
                    </p>
                  </div>
                  <NexaBadge variant="brand">ROAS: {analytics.summary.roas}x</NexaBadge>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)]">
                    <div className="text-[10px] font-semibold text-[var(--nexa-text-muted)]">Impressions</div>
                    <div className="text-lg font-black text-[var(--nexa-text-primary)]">
                      {analytics.summary.impressions.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[var(--nexa-text-muted)]">
                      {analytics.summary.engagementRatePct}% eng. rate
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)]">
                    <div className="text-[10px] font-semibold text-[var(--nexa-text-muted)]">Tracked Clicks</div>
                    <div className="text-lg font-black text-[var(--nexa-text-primary)]">
                      {analytics.summary.totalLinkClicks.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[var(--nexa-text-muted)]">
                      {analytics.summary.bioClicks} bio · {analytics.summary.advocacyClicks} staff
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)]">
                    <div className="text-[10px] font-semibold text-[var(--nexa-text-muted)]">Social CRM Leads</div>
                    <div className="text-lg font-black text-[var(--nexa-text-primary)]">
                      {analytics.summary.socialLeads.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[var(--nexa-text-muted)]">Inbox + Bio leads</div>
                  </div>
                  <div className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)]">
                    <div className="text-[10px] font-semibold text-[var(--nexa-text-muted)]">Verified Orders</div>
                    <div className="text-lg font-black text-[var(--nexa-text-primary)]">
                      {analytics.summary.verifiedOrders.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[var(--nexa-text-muted)]">Paid checkout &amp; AP</div>
                  </div>
                  <div className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)]">
                    <div className="text-[10px] font-semibold text-[var(--nexa-text-muted)]">Verified Revenue</div>
                    <div className="text-lg font-black text-emerald-600">
                      ₦{analytics.summary.verifiedRevenue.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[var(--nexa-text-muted)]">
                      Spend: ₦{analytics.summary.totalAdSpend.toLocaleString()}
                    </div>
                  </div>
                </div>

                {analytics.byPlatform.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {analytics.byPlatform.map((plat) => (
                      <div
                        key={plat.platform}
                        className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-center justify-between text-xs"
                      >
                        <span className="font-bold uppercase text-[var(--nexa-text-primary)]">
                          {plat.platform}
                        </span>
                        <span className="text-[11px] text-[var(--nexa-text-muted)]">
                          {plat.posts} posts · {plat.inboxMessages} msgs
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </NexaCard>
            )}

            {/* 15 SUB-MODULES MATRIX */}
            <NexaCard className="p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                    Social Media Manager Capabilities (15 Sub-Modules)
                  </h3>
                  <p className="text-xs text-[var(--nexa-text-muted)]">
                    Sub-module availability is governed per tenant from Ofia Admin Tenant Management.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {FEATURE_CARDS.map((item) => {
                  const Icon = item.icon;
                  const enabled = data?.socialSubModules?.[item.key] ?? true;
                  return (
                    <Link
                      key={item.key}
                      href={enabled ? item.href : "#"}
                      className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                        enabled
                          ? "bg-[var(--nexa-bg-base)] border-[var(--nexa-border)] hover:border-rose-500/40"
                          : "bg-[var(--nexa-bg-base)]/40 border-[var(--nexa-border)]/50 opacity-50 pointer-events-none"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            enabled ? "bg-rose-500/10 text-rose-600" : "bg-slate-200 dark:bg-slate-800 text-slate-400"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--nexa-text-primary)] truncate">
                            {item.label}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--nexa-text-muted)]">
                            {item.phase} · {enabled ? "Enabled" : "Disabled"}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--nexa-text-muted)] shrink-0" />
                    </Link>
                  );
                })}
              </div>
            </NexaCard>
          </>
        )}
      </div>
    </ErpAdminShell>
  );
}
