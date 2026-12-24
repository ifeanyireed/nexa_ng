"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import {
  socialFetch,
  type SocialAdvocacyKit,
  type SocialAdvocacyShare,
  type SocialAdvocacyLeaderboardEntry,
} from "@/lib/social-client";
import {
  Share2,
  Copy,
  Check,
  Trophy,
  MessageCircle,
  ExternalLink,
  AlertTriangle,
  Loader2,
} from "lucide-react";

export default function EmployeeBrandAdvocacyPage() {
  const [kits, setKits] = useState<SocialAdvocacyKit[]>([]);
  const [myShares, setMyShares] = useState<SocialAdvocacyShare[]>([]);
  const [leaderboard, setLeaderboard] = useState<SocialAdvocacyLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sharingKey, setSharingKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/advocacy");
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || `HTTP ${res.status}`);
      setKits(json.kits || []);
      setMyShares(json.myShares || []);
      setLeaderboard(json.leaderboard || []);
    } catch (err: any) {
      setError(err?.message || "Unable to load Brand Advocacy kits.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleShare = async (
    kitId: string,
    channel: "whatsapp_status" | "linkedin" | "x" | "facebook",
    copyOnly = false
  ) => {
    const busyKey = `${kitId}_${channel}`;
    setSharingKey(busyKey);
    setError(null);
    try {
      const res = await socialFetch(`/api/erp/social/advocacy/${kitId}/share`, {
        method: "POST",
        body: JSON.stringify({ channel }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to generate tracking link");

      const trackingUrl = String(json.trackingUrl || "");
      const shareText = String(json.shareText || trackingUrl);

      try {
        await navigator.clipboard.writeText(copyOnly ? trackingUrl : shareText);
        setCopiedId(kitId);
        setTimeout(() => setCopiedId(null), 1800);
      } catch {}

      if (!copyOnly) {
        if (channel === "whatsapp_status") {
          window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank", "noopener,noreferrer");
        } else if (channel === "linkedin") {
          window.open(
            `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(trackingUrl)}`,
            "_blank",
            "noopener,noreferrer"
          );
        } else if (channel === "x") {
          window.open(
            `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`,
            "_blank",
            "noopener,noreferrer"
          );
        }
      }

      await loadData();
    } catch (err: any) {
      setError(err?.message || "Share action failed");
    } finally {
      setSharingKey(null);
    }
  };

  const myTotalClicks = myShares.reduce((s, sh) => s + sh.clicksCount, 0);

  return (
    <ErpAdminShell activeModule="employee" title="Brand Advocacy">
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">Available Kits</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">{kits.length}</div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">Ready for 1-tap sharing</p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">My Active Links</span>
            <div className="text-2xl font-black text-[var(--nexa-text-primary)]">{myShares.length}</div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">Unique UTM tracking links</p>
          </NexaCard>
          <NexaCard className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[var(--nexa-text-muted)]">My Tracked Clicks</span>
            <div className="text-2xl font-black text-rose-600">{myTotalClicks}</div>
            <p className="text-[11px] text-[var(--nexa-text-muted)]">Verified referrals from your shares</p>
          </NexaCard>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            <NexaCard className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-rose-600" />
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Approved Company Campaigns to Share
                </h3>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-12 text-xs text-[var(--nexa-text-muted)] gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                  <span>Loading advocacy kits...</span>
                </div>
              ) : kits.length === 0 ? (
                <p className="text-xs text-[var(--nexa-text-muted)] py-8 text-center">
                  No active brand advocacy campaigns right now. Check back soon!
                </p>
              ) : (
                <div className="space-y-4">
                  {kits.map((kit) => {
                    const kitShares = myShares.filter((s) => s.kitId === kit.id);
                    const kitClicks = kitShares.reduce((sum, s) => sum + s.clicksCount, 0);
                    return (
                      <div
                        key={kit.id}
                        className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h4 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                            {kit.title}
                          </h4>
                          <div className="flex items-center gap-2">
                            <NexaBadge variant="brand">{kit.eligibleAudience}</NexaBadge>
                            {kitClicks > 0 && (
                              <NexaBadge variant="success">{kitClicks} your clicks</NexaBadge>
                            )}
                          </div>
                        </div>

                        {kit.captionTemplate && (
                          <p className="text-xs text-[var(--nexa-text-secondary)] whitespace-pre-line bg-[var(--nexa-bg-surface)] p-3 rounded-xl border border-[var(--nexa-border)]">
                            {kit.captionTemplate}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <NexaButton
                            size="sm"
                            variant="primary"
                            leftIcon={<MessageCircle className="w-3.5 h-3.5" />}
                            disabled={sharingKey === `${kit.id}_whatsapp_status`}
                            onClick={() => handleShare(kit.id, "whatsapp_status")}
                          >
                            Share to WhatsApp
                          </NexaButton>
                          <NexaButton
                            size="sm"
                            variant="outline"
                            leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                            disabled={sharingKey === `${kit.id}_linkedin`}
                            onClick={() => handleShare(kit.id, "linkedin")}
                          >
                            LinkedIn
                          </NexaButton>
                          <NexaButton
                            size="sm"
                            variant="outline"
                            leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
                            disabled={sharingKey === `${kit.id}_x`}
                            onClick={() => handleShare(kit.id, "x")}
                          >
                            X (Twitter)
                          </NexaButton>
                          <NexaButton
                            size="sm"
                            variant="outline"
                            leftIcon={copiedId === kit.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            onClick={() => handleShare(kit.id, "whatsapp_status", true)}
                          >
                            {copiedId === kit.id ? "Link Copied!" : "Copy Tracked Link"}
                          </NexaButton>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </NexaCard>
          </div>

          <div className="lg:col-span-4">
            <NexaCard className="p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Company Leaderboard
                </h3>
              </div>
              {leaderboard.length === 0 ? (
                <p className="text-xs text-[var(--nexa-text-muted)]">
                  Share a campaign to claim the #1 spot on the leaderboard!
                </p>
              ) : (
                <div className="space-y-2">
                  {leaderboard.map((entry, idx) => (
                    <div
                      key={entry.userId}
                      className="p-2.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-rose-500/10 text-rose-600 font-black flex items-center justify-center text-[11px]">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-bold text-[var(--nexa-text-primary)]">{entry.userName}</div>
                          <div className="text-[10px] text-[var(--nexa-text-muted)]">
                            {entry.sharesCount} shares
                          </div>
                        </div>
                      </div>
                      <span className="font-black text-rose-600">{entry.totalClicks} clicks</span>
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
