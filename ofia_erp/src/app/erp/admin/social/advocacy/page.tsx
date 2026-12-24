"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import {
  socialFetch,
  type SocialAdvocacyKit,
  type SocialAdvocacyLeaderboardEntry,
} from "@/lib/social-client";
import {
  Users,
  Plus,
  Trophy,
  Power,
  Trash2,
  ExternalLink,
  AlertTriangle,
  Loader2,
  Share2,
} from "lucide-react";

export default function SocialAdminAdvocacyPage() {
  const [kits, setKits] = useState<SocialAdvocacyKit[]>([]);
  const [leaderboard, setLeaderboard] = useState<SocialAdvocacyLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [captionTemplate, setCaptionTemplate] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [utmCampaign, setUtmCampaign] = useState("");
  const [eligibleAudience, setEligibleAudience] = useState("all_staff");
  const [hrQuestId, setHrQuestId] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/advocacy");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || `HTTP ${res.status}`);
      setKits(json.kits || []);
      setLeaderboard(json.leaderboard || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load Employee Advocacy hub.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateKit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !targetUrl.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/advocacy", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          captionTemplate: captionTemplate.trim(),
          mediaUrl: mediaUrl.trim(),
          targetUrl: targetUrl.trim(),
          utmCampaign: utmCampaign.trim(),
          eligibleAudience,
          hrQuestId: hrQuestId.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to create kit");
      setTitle("");
      setCaptionTemplate("");
      setMediaUrl("");
      setTargetUrl("");
      setUtmCampaign("");
      setHrQuestId("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not create advocacy kit");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleKit = async (id: string) => {
    setActingId(id);
    try {
      await socialFetch("/api/erp/social/advocacy", {
        method: "POST",
        body: JSON.stringify({ action: "toggle", id }),
      });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const handleDeleteKit = async (id: string) => {
    setActingId(id);
    try {
      await socialFetch("/api/erp/social/advocacy", {
        method: "POST",
        body: JSON.stringify({ action: "delete", id }),
      });
      await loadData();
    } finally {
      setActingId(null);
    }
  };

  const totalClicks = leaderboard.reduce((s, e) => s + e.totalClicks, 0);
  const totalShares = leaderboard.reduce((s, e) => s + e.sharesCount, 0);

  return (
    <ErpAdminShell
      activeModule="social"
      title="Employee & Field Advocacy"
      action={
        <Link href="/erp/employee/advocacy">
          <NexaButton size="sm" variant="outline" leftIcon={<ExternalLink className="w-3.5 h-3.5" />}>
            Preview Staff Portal
          </NexaButton>
        </Link>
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

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Active Kits</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">
              {kits.filter((k) => k.isActive).length}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">{kits.length} total created</p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Staff Shares</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">{totalShares}</div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">{leaderboard.length} active advocates</p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Tracked Clicks</span>
            <div className="text-2xl font-black text-rose-600">{totalClicks}</div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">Via personal UTM links</p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Top Advocate</span>
            <div className="text-lg font-black text-emerald-600 truncate">
              {leaderboard[0]?.userName || "—"}
            </div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">
              {leaderboard[0] ? `${leaderboard[0].totalClicks} clicks` : "Awaiting first share"}
            </p>
          </NexaCard>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <NexaCard className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-rose-600" />
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Publish Share Kit for Staff
                </h3>
              </div>
              <form onSubmit={handleCreateKit} className="space-y-3">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Kit Title (e.g. Weekend Flash Promo)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <textarea
                  rows={3}
                  value={captionTemplate}
                  onChange={(e) => setCaptionTemplate(e.target.value)}
                  placeholder="Pre-approved WhatsApp Status / LinkedIn caption..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <input
                  type="url"
                  required
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="Target Storefront / Landing URL (https://...)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <input
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder="Media Banner URL (optional)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    placeholder="UTM Campaign"
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  />
                  <select
                    value={eligibleAudience}
                    onChange={(e) => setEligibleAudience(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    <option value="all_staff">All Staff</option>
                    <option value="field_agents">Field Agents</option>
                    <option value="sales_team">Sales Team</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={hrQuestId}
                  onChange={(e) => setHrQuestId(e.target.value)}
                  placeholder="HR Team Quest ID (optional)"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <NexaButton type="submit" size="sm" variant="primary" disabled={saving} leftIcon={<Plus className="w-3.5 h-3.5" />} className="w-full">
                  {saving ? "Publishing..." : "Publish Advocacy Kit"}
                </NexaButton>
              </form>
            </NexaCard>

            <NexaCard className="p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Staff Advocacy Leaderboard
                </h3>
              </div>
              {leaderboard.length === 0 ? (
                <p className="text-xs text-[var(--nexa-text-muted)]">No staff shares recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {leaderboard.map((entry, idx) => (
                    <div
                      key={entry.userId}
                      className="p-2.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-rose-500/10 text-rose-600 font-black flex items-center justify-center text-[11px]">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-bold text-[var(--nexa-text-primary)]">{entry.userName}</div>
                          <div className="text-[10px] text-[var(--nexa-text-muted)] uppercase">
                            {entry.userRole} · {entry.sharesCount} shares
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-black text-rose-600">{entry.totalClicks} clicks</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </NexaCard>
          </div>

          <div className="lg:col-span-7">
            <NexaCard className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-rose-600" />
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Published Advocacy Kits ({kits.length})
                </h3>
              </div>
              {loading ? (
                <div className="flex items-center justify-center py-12 text-xs text-[var(--nexa-text-muted)] gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                  <span>Loading advocacy kits...</span>
                </div>
              ) : kits.length === 0 ? (
                <p className="text-xs text-[var(--nexa-text-muted)] py-8 text-center">
                  No advocacy kits created yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {kits.map((kit) => (
                    <div
                      key={kit.id}
                      className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-[var(--nexa-text-primary)]">
                              {kit.title}
                            </span>
                            <NexaBadge variant={kit.isActive ? "success" : "neutral"}>
                              {kit.isActive ? "Active" : "Paused"}
                            </NexaBadge>
                            <NexaBadge variant="brand">{kit.eligibleAudience}</NexaBadge>
                          </div>
                          {kit.captionTemplate && (
                            <p className="text-xs text-[var(--nexa-text-secondary)] whitespace-pre-line">
                              {kit.captionTemplate}
                            </p>
                          )}
                          <p className="text-[11px] font-mono text-[var(--nexa-text-muted)] break-all">
                            Target: {kit.targetUrl}
                            {kit.utmCampaign ? ` · utm=${kit.utmCampaign}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleToggleKit(kit.id)}
                            disabled={actingId === kit.id}
                            className="p-1.5 rounded-lg hover:bg-[var(--nexa-bg-surface)] text-[var(--nexa-text-muted)]"
                            title="Toggle Active"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteKit(kit.id)}
                            disabled={actingId === kit.id}
                            className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"
                            title="Delete Kit"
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
          </div>
        </div>
      </div>
    </ErpAdminShell>
  );
}
