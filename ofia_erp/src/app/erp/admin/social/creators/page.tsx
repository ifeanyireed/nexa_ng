"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import {
  socialFetch,
  type SocialCreatorRecord,
  type SocialCreatorCampaignRecord,
} from "@/lib/social-client";
import {
  Gift,
  Plus,
  Copy,
  Check,
  AlertTriangle,
  Loader2,
  DollarSign,
  ShieldCheck,
  ExternalLink,
  Trash2,
} from "lucide-react";

export default function SocialCreatorsPage() {
  const [creators, setCreators] = useState<SocialCreatorRecord[]>([]);
  const [campaigns, setCampaigns] = useState<SocialCreatorCampaignRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  // Add Creator
  const [fullName, setFullName] = useState("");
  const [handle, setHandle] = useState("@");
  const [platform, setPlatform] = useState("instagram");
  const [email, setEmail] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [commissionRatePct, setCommissionRatePct] = useState("10");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [savingCreator, setSavingCreator] = useState(false);

  // Add Campaign
  const [campCreatorId, setCampCreatorId] = useState("");
  const [campaignName, setCampaignName] = useState("");
  const [brief, setBrief] = useState("");
  const [deliverableUrls, setDeliverableUrls] = useState("");
  const [attributedRevenue, setAttributedRevenue] = useState("0");
  const [usageRightsGranted, setUsageRightsGranted] = useState(true);
  const [savingCampaign, setSavingCampaign] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/creators");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setCreators(json.creators || []);
      setCampaigns(json.campaigns || []);
      if ((json.creators || []).length > 0 && !campCreatorId) {
        setCampCreatorId(json.creators[0].id);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load Creators & Affiliates.");
    } finally {
      setLoading(false);
    }
  }, [campCreatorId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !handle.trim()) return;
    setSavingCreator(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/creators", {
        method: "POST",
        body: JSON.stringify({
          fullName: fullName.trim(),
          handle: handle.trim(),
          platform,
          email: email.trim(),
          referralCode: referralCode.trim(),
          commissionRatePct: Number(commissionRatePct || 10),
          payoutBankDetails: {
            bankName: bankName.trim(),
            accountNumber: accountNumber.trim(),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to add creator");
      setFullName("");
      setHandle("@");
      setEmail("");
      setReferralCode("");
      setBankName("");
      setAccountNumber("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not add creator");
    } finally {
      setSavingCreator(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campCreatorId || !campaignName.trim()) return;
    setSavingCampaign(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/creators", {
        method: "POST",
        body: JSON.stringify({
          action: "create_campaign",
          creatorId: campCreatorId,
          campaignName: campaignName.trim(),
          brief: brief.trim(),
          deliverableUrls: deliverableUrls
            .split(",")
            .map((u) => u.trim())
            .filter(Boolean),
          attributedRevenue: Number(attributedRevenue || 0),
          usageRightsGranted,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to create campaign");
      setCampaignName("");
      setBrief("");
      setDeliverableUrls("");
      setAttributedRevenue("0");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not create campaign");
    } finally {
      setSavingCampaign(false);
    }
  };

  const handlePushPayout = async (camp: SocialCreatorCampaignRecord) => {
    setActingId(camp.id);
    setError(null);
    try {
      const res = await socialFetch(`/api/erp/social/creators/${camp.id}/payout`, {
        method: "POST",
        body: JSON.stringify({ amount: camp.commissionEarned }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Payout push failed");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not push payout to Accounting AP");
    } finally {
      setActingId(null);
    }
  };

  const handleToggleUsageRights = async (camp: SocialCreatorCampaignRecord) => {
    setActingId(camp.id);
    try {
      await socialFetch(`/api/erp/social/creators/${camp.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          entity: "campaign",
          usageRightsGranted: !camp.usageRightsGranted,
        }),
      });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const handleDeleteCreator = async (id: string) => {
    setActingId(id);
    try {
      await socialFetch(`/api/erp/social/creators/${id}`, { method: "DELETE" });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1500);
    } catch {}
  };

  const totalRevenue = campaigns.reduce((s, c) => s + c.attributedRevenue, 0);
  const totalCommissions = campaigns.reduce((s, c) => s + c.commissionEarned, 0);
  const apSyncedCount = campaigns.filter((c) => Boolean(c.accountingApId)).length;

  return (
    <ErpAdminShell activeModule="social" title="Creators & Affiliates">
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
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Active Creators</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">{creators.length}</div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">Unique referral codes issued</p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Creator Campaigns</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">{campaigns.length}</div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">
              {campaigns.filter((c) => c.usageRightsGranted).length} with UGC rights granted
            </p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Attributed Revenue</span>
            <div className="text-2xl font-black text-emerald-600">
              ₦{totalRevenue.toLocaleString()}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">Verified via paid Shop orders</p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Commissions Earned</span>
            <div className="text-2xl font-black text-rose-600">
              ₦{totalCommissions.toLocaleString()}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">{apSyncedCount} pushed to Accounting AP</p>
          </NexaCard>
        </div>

        {/* FORMS ROW */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <NexaCard className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Onboard Creator / Affiliate
              </h3>
            </div>
            <form onSubmit={handleCreateCreator} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              />
              <input
                type="text"
                required
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@social_handle"
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              />
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              >
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="youtube">YouTube</option>
                <option value="x">X (Twitter)</option>
                <option value="linkedin">LinkedIn</option>
              </select>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (optional)"
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              />
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value)}
                placeholder="Referral Code (auto if blank)"
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs uppercase font-mono"
              />
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={commissionRatePct}
                onChange={(e) => setCommissionRatePct(e.target.value)}
                placeholder="Commission %"
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              />
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Bank Name (optional)"
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              />
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Account Number (optional)"
                className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              />
              <div className="sm:col-span-2">
                <NexaButton type="submit" size="sm" variant="primary" disabled={savingCreator} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                  {savingCreator ? "Saving..." : "Add Creator"}
                </NexaButton>
              </div>
            </form>
          </NexaCard>

          <NexaCard className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Launch Creator Campaign
              </h3>
            </div>
            <form onSubmit={handleCreateCampaign} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  required
                  value={campCreatorId}
                  onChange={(e) => setCampCreatorId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                >
                  <option value="">Select Creator...</option>
                  {creators.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.referralCode} · {c.commissionRatePct}%)
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder="Campaign Name"
                  className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
              </div>
              <input
                type="text"
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                placeholder="Deliverable brief (e.g. 2 Reels + 1 Story unboxing)"
                className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={deliverableUrls}
                  onChange={(e) => setDeliverableUrls(e.target.value)}
                  placeholder="Deliverable URLs (comma-separated)"
                  className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <input
                  type="number"
                  min="0"
                  value={attributedRevenue}
                  onChange={(e) => setAttributedRevenue(e.target.value)}
                  placeholder="Baseline / Manual Revenue (NGN)"
                  className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[var(--nexa-text-secondary)]">
                <input
                  type="checkbox"
                  checked={usageRightsGranted}
                  onChange={(e) => setUsageRightsGranted(e.target.checked)}
                />
                <span>UGC Ad Whitelisting &amp; Usage Rights Granted</span>
              </label>
              <NexaButton type="submit" size="sm" variant="primary" disabled={savingCampaign || creators.length === 0}>
                {savingCampaign ? "Creating..." : "Create Campaign"}
              </NexaButton>
            </form>
          </NexaCard>
        </div>

        {/* CREATOR DIRECTORY */}
        <NexaCard className="p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
            Creator &amp; Affiliate Directory ({creators.length})
          </h3>
          {loading ? (
            <div className="flex items-center justify-center py-8 text-xs text-[var(--nexa-text-muted)] gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
              <span>Loading creators...</span>
            </div>
          ) : creators.length === 0 ? (
            <p className="text-xs text-[var(--nexa-text-muted)]">No creators added yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {creators.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-start justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[var(--nexa-text-primary)] truncate">
                        {c.fullName}
                      </span>
                      <NexaBadge variant="brand">{c.platform}</NexaBadge>
                    </div>
                    <p className="text-[11px] text-[var(--nexa-text-muted)]">
                      {c.handle} · {c.commissionRatePct}% commission
                    </p>
                    <button
                      type="button"
                      onClick={() => copyCode(c.referralCode)}
                      className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-rose-600 hover:underline"
                    >
                      <span>{c.referralCode}</span>
                      {copiedCode === c.referralCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                  <button
                    onClick={() => handleDeleteCreator(c.id)}
                    disabled={actingId === c.id}
                    className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </NexaCard>

        {/* CAMPAIGNS & AP PAYOUTS */}
        <NexaCard className="p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
            Campaign Attribution &amp; Accounting AP Payouts
          </h3>
          {campaigns.length === 0 ? (
            <p className="text-xs text-[var(--nexa-text-muted)]">No creator campaigns launched yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--nexa-border)] text-[11px] text-[var(--nexa-text-muted)]">
                    <th className="py-2 pr-3">Campaign / Creator</th>
                    <th className="py-2 pr-3">UGC Rights</th>
                    <th className="py-2 pr-3">Deliverables</th>
                    <th className="py-2 pr-3">Orders / Revenue</th>
                    <th className="py-2 pr-3">Commission</th>
                    <th className="py-2 text-right">Accounting AP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--nexa-border)]">
                  {campaigns.map((camp) => (
                    <tr key={camp.id}>
                      <td className="py-3 pr-3">
                        <div className="font-bold text-[var(--nexa-text-primary)]">{camp.campaignName}</div>
                        <div className="text-[11px] text-[var(--nexa-text-muted)]">
                          {camp.creatorName} ({camp.creatorHandle}) ·{" "}
                          <span className="font-mono">{camp.referralCode}</span>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <button
                          onClick={() => handleToggleUsageRights(camp)}
                          disabled={actingId === camp.id}
                          className="inline-flex items-center gap-1"
                        >
                          <NexaBadge variant={camp.usageRightsGranted ? "success" : "neutral"}>
                            {camp.usageRightsGranted ? "Granted" : "Pending"}
                          </NexaBadge>
                        </button>
                      </td>
                      <td className="py-3 pr-3">
                        {camp.deliverableUrls.length === 0 ? (
                          <span className="text-[var(--nexa-text-muted)]">None</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {camp.deliverableUrls.map((u, idx) => (
                              <a
                                key={idx}
                                href={u}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-rose-600 hover:underline"
                              >
                                <span>Link {idx + 1}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-bold">{camp.attributedOrdersCount} orders</div>
                        <div className="text-[11px] text-emerald-600 font-semibold">
                          ₦{camp.attributedRevenue.toLocaleString()}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-bold text-rose-600">
                        ₦{camp.commissionEarned.toLocaleString()} ({camp.commissionRatePct}%)
                      </td>
                      <td className="py-3 text-right">
                        {camp.accountingApId ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Synced · {camp.accountingApId.slice(0, 14)}
                          </span>
                        ) : (
                          <NexaButton
                            size="sm"
                            variant="outline"
                            disabled={actingId === camp.id || camp.commissionEarned <= 0}
                            onClick={() => handlePushPayout(camp)}
                          >
                            {actingId === camp.id ? "Pushing..." : "Push Payout to AP"}
                          </NexaButton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </NexaCard>
      </div>
    </ErpAdminShell>
  );
}
