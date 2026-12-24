"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaModal } from "@/components/nexa/NexaModal";
import {
  socialFetch,
  type SocialAdSpendRecord,
  type SocialRoiSummary,
  type SocialStrategyCampaign,
  type SocialStrategyDeliverable,
} from "@/lib/social-client";
import {
  DollarSign,
  TrendingUp,
  Target,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Receipt,
  Loader2,
} from "lucide-react";

export default function SocialRoiPage() {
  const [summary, setSummary] = useState<SocialRoiSummary>({
    totalBudget: 0,
    totalSpend: 0,
    totalVerifiedOrders: 0,
    totalVerifiedRevenue: 0,
    blendedRoas: 0,
    costPerVerifiedOrder: 0,
    socialLeadsCount: 0,
  });
  const [spends, setSpends] = useState<SocialAdSpendRecord[]>([]);
  const [campaigns, setCampaigns] = useState<SocialStrategyCampaign[]>([]);
  const [deliverables, setDeliverables] = useState<SocialStrategyDeliverable[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // New Ad Spend Modal
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [campaignName, setCampaignName] = useState("");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [strategyCampaignId, setStrategyCampaignId] = useState("");
  const [budgetAmount, setBudgetAmount] = useState("100000");
  const [actualSpend, setActualSpend] = useState("0");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [roiRes, stratRes] = await Promise.all([
        socialFetch("/api/erp/social/roi"),
        socialFetch("/api/erp/social/strategy"),
      ]);
      const roiJson = await roiRes.json();
      const stratJson = await stratRes.json().catch(() => ({}));
      if (!roiRes.ok || !roiJson.success) {
        throw new Error(roiJson?.error || "Failed to load Social ROI data.");
      }
      if (roiJson.summary) setSummary(roiJson.summary);
      setSpends(roiJson.spends || []);
      if (stratJson.success) {
        setCampaigns(stratJson.campaigns || []);
        setDeliverables(stratJson.deliverables || []);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load ROI & Strategy alignment.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/roi", {
        method: "POST",
        body: JSON.stringify({
          campaignName,
          utmCampaign,
          strategyCampaignId,
          budgetAmount: Number(budgetAmount || 0),
          actualSpend: Number(actualSpend || 0),
          periodStart: periodStart || null,
          periodEnd: periodEnd || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to create ad spend record.");
      }
      setToast(`Logged paid social campaign "${campaignName}".`);
      setIsNewOpen(false);
      setCampaignName("");
      setUtmCampaign("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Create failed.");
    } finally {
      setSaving(false);
    }
  };

  const handlePushToAccounting = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await socialFetch(`/api/erp/social/roi/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "push_to_accounting" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Accounting sync failed.");
      }
      setToast(`Synced expense request to Accounting AP (${json.accountingBillId}).`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Accounting sync failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSpend = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await socialFetch(`/api/erp/social/roi/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Delete failed.");
      }
      setToast("Ad spend record deleted.");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncDeliverable = async (deliverableId: string) => {
    setBusyId(deliverableId);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/strategy", {
        method: "POST",
        body: JSON.stringify({
          action: "sync_deliverable_progress",
          deliverableId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Strategy sync failed.");
      }
      setToast(`Synced ${json.publishedCount} published post(s) to Strategy deliverable.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Strategy sync failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ErpAdminShell
      activeModule="social"
      title="Paid Social Budgets & Verified Accounting ROI"
      action={
        <NexaButton
          size="sm"
          variant="primary"
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          onClick={() => setIsNewOpen(true)}
        >
          Log Paid Campaign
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

        {/* KPI STRIP */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
              Total Ad Spend
            </span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
              ₦{summary.totalSpend.toLocaleString("en-NG")}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">
              Budgeted: ₦{summary.totalBudget.toLocaleString("en-NG")}
            </p>
          </NexaCard>

          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
              Verified Collected Revenue
            </span>
            <div className="text-2xl font-black text-emerald-600">
              ₦{summary.totalVerifiedRevenue.toLocaleString("en-NG")}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">
              {summary.totalVerifiedOrders} paid Shop/Accounting orders
            </p>
          </NexaCard>

          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
              Blended Verified ROAS
            </span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
              {summary.blendedRoas}x
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">
              Cost/Order: ₦{summary.costPerVerifiedOrder.toLocaleString("en-NG")}
            </p>
          </NexaCard>

          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">
              Social CRM Leads
            </span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
              {summary.socialLeadsCount}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">
              Attributed from Social Inbox &amp; Bio
            </p>
          </NexaCard>
        </div>

        {/* AD SPENDS & AP SYNC */}
        <NexaCard className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-rose-500" />
            <h3 className="text-sm font-extrabold">Paid Social Campaigns &amp; Accounting AP Sync</h3>
          </div>

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading ROI ledger...</span>
            </div>
          ) : spends.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--nexa-text-muted)]">
              No paid social campaigns logged yet.
            </div>
          ) : (
            <div className="space-y-3">
              {spends.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold">{s.campaignName}</span>
                      {s.utmCampaign && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600">
                          utm: {s.utmCampaign}
                        </span>
                      )}
                      <NexaBadge variant={s.roas >= 2 ? "success" : "neutral"}>
                        {s.roas}x ROAS
                      </NexaBadge>
                      {s.accountingBillId && (
                        <NexaBadge variant="success">AP Synced: {s.accountingBillId}</NexaBadge>
                      )}
                    </div>
                    <div className="text-xs text-[var(--nexa-text-muted)] font-mono">
                      Budget: ₦{s.budgetAmount.toLocaleString("en-NG")} · Spend: ₦{s.actualSpend.toLocaleString("en-NG")} · Verified Revenue: ₦{s.verifiedRevenueAmount.toLocaleString("en-NG")} ({s.verifiedOrdersCount} orders)
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!s.accountingBillId && (
                      <NexaButton
                        size="sm"
                        variant="outline"
                        leftIcon={<Receipt className="w-3.5 h-3.5" />}
                        disabled={busyId === s.id}
                        onClick={() => handlePushToAccounting(s.id)}
                      >
                        Push to Accounting AP
                      </NexaButton>
                    )}
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => handleDeleteSpend(s.id)}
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

        {/* STRATEGY & OPERATIONS ALIGNMENT */}
        <NexaCard className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-rose-500" />
            <h3 className="text-sm font-extrabold">Strategy &amp; Operations Campaign Roll-Up</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <span className="text-xs font-bold text-[var(--nexa-text-muted)]">
                GM Strategy Campaigns ({campaigns.length})
              </span>
              {campaigns.length === 0 ? (
                <p className="text-xs text-[var(--nexa-text-muted)]">No Strategy campaigns found.</p>
              ) : (
                campaigns.slice(0, 6).map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{c.name}</div>
                      <div className="text-[11px] text-[var(--nexa-text-muted)]">
                        {c.socialPostsPublished} published · {c.socialPostsScheduled} scheduled
                      </div>
                    </div>
                    <NexaBadge variant="neutral">{c.status}</NexaBadge>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <span className="text-xs font-bold text-[var(--nexa-text-muted)]">
                Linked Strategy Deliverables ({deliverables.length})
              </span>
              {deliverables.length === 0 ? (
                <p className="text-xs text-[var(--nexa-text-muted)]">No Strategy deliverables found.</p>
              ) : (
                deliverables.slice(0, 6).map((d) => (
                  <div
                    key={d.id}
                    className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        [{d.departmentCode}] {d.title}
                      </div>
                      <div className="text-[11px] text-[var(--nexa-text-muted)]">
                        Published Posts: {d.socialPostsPublished} · Submitted: {d.submittedResultValue ?? 0}
                      </div>
                    </div>
                    <NexaButton
                      size="sm"
                      variant="outline"
                      leftIcon={<RefreshCw className="w-3 h-3" />}
                      disabled={busyId === d.id}
                      onClick={() => handleSyncDeliverable(d.id)}
                    >
                      Sync
                    </NexaButton>
                  </div>
                ))
              )}
            </div>
          </div>
        </NexaCard>
      </div>

      {/* LOG PAID CAMPAIGN MODAL */}
      <NexaModal
        isOpen={isNewOpen}
        onClose={() => setIsNewOpen(false)}
        title="Log Paid Social Campaign"
        subtitle="Track ad spend against UTM conversions and sync to Accounting AP"
      >
        <form onSubmit={handleCreateSpend} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Campaign Name *"
            value={campaignName}
            onChange={(e) => setCampaignName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs"
          />
          <input
            type="text"
            placeholder="UTM Campaign Tag (e.g. dec_promo)"
            value={utmCampaign}
            onChange={(e) => setUtmCampaign(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono"
          />
          <select
            value={strategyCampaignId}
            onChange={(e) => setStrategyCampaignId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs"
          >
            <option value="">-- Optional Strategy Campaign --</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold">Budget (NGN)</label>
              <input
                type="number"
                value={budgetAmount}
                onChange={(e) => setBudgetAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold">Actual Spend (NGN)</label>
              <input
                type="number"
                value={actualSpend}
                onChange={(e) => setActualSpend(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs"
            />
            <input
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <NexaButton type="button" size="sm" variant="outline" onClick={() => setIsNewOpen(false)}>
              Cancel
            </NexaButton>
            <NexaButton type="submit" size="sm" variant="primary" disabled={saving}>
              {saving ? "Saving..." : "Save Campaign"}
            </NexaButton>
          </div>
        </form>
      </NexaModal>
    </ErpAdminShell>
  );
}
