"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import {
  voiceFetch,
  type VoiceAgentRecord,
  type VoicePhoneNumberRecord,
  type VoiceDncRecord,
  type VoiceOverviewPayload,
} from "@/lib/voice-client";
import {
  Phone,
  ShieldAlert,
  Plus,
  Trash2,
  AlertTriangle,
  Loader2,
  Clock,
} from "lucide-react";

export default function VoiceTelephonyPage() {
  const [numbers, setNumbers] = useState<VoicePhoneNumberRecord[]>([]);
  const [optouts, setOptouts] = useState<VoiceDncRecord[]>([]);
  const [agents, setAgents] = useState<VoiceAgentRecord[]>([]);
  const [overview, setOverview] = useState<VoiceOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add DID
  const [phoneNumber, setPhoneNumber] = useState("");
  const [assignedAgentId, setAssignedAgentId] = useState("");
  const [direction, setDirection] = useState("both");
  const [savingNum, setSavingNum] = useState(false);

  // Add DNC
  const [dncPhone, setDncPhone] = useState("");
  const [dncReason, setDncReason] = useState("caller_requested");
  const [savingDnc, setSavingDnc] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [numRes, dncRes, agRes, ovRes] = await Promise.all([
        voiceFetch("/api/erp/voice/telephony/numbers"),
        voiceFetch("/api/erp/voice/telephony/dnc"),
        voiceFetch("/api/erp/voice/agents"),
        voiceFetch("/api/erp/voice/overview"),
      ]);
      const numJson = await numRes.json();
      if (!numRes.ok || !numJson.success) throw new Error(numJson?.error || "Failed to load DIDs");
      setNumbers(numJson.numbers || []);

      if (dncRes.ok) {
        const dncJson = await dncRes.json();
        setOptouts(dncJson.optouts || []);
      }
      if (agRes.ok) {
        const agJson = await agRes.json();
        setAgents(agJson.agents || []);
      }
      if (ovRes.ok) {
        const ovJson = await ovRes.json();
        if (ovJson?.success) setOverview(ovJson);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load Telephony & DNC configuration.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber.trim()) return;
    setSavingNum(true);
    setError(null);
    try {
      const res = await voiceFetch("/api/erp/voice/telephony/numbers", {
        method: "POST",
        body: JSON.stringify({
          phoneNumber: phoneNumber.trim(),
          provider: "VOICEBIP",
          assignedAgentId,
          direction,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to add DID");
      setPhoneNumber("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not save phone number");
    } finally {
      setSavingNum(false);
    }
  };

  const handleDeleteNumber = async (id: string) => {
    await voiceFetch(`/api/erp/voice/telephony/numbers?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadData();
  };

  const handleAddDnc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dncPhone.trim()) return;
    setSavingDnc(true);
    setError(null);
    try {
      const res = await voiceFetch("/api/erp/voice/telephony/dnc", {
        method: "POST",
        body: JSON.stringify({
          phoneNumber: dncPhone.trim(),
          reason: dncReason.trim(),
          source: "manual",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error || "Failed to add DNC number");
      setDncPhone("");
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Could not add DNC opt-out");
    } finally {
      setSavingDnc(false);
    }
  };

  const handleDeleteDnc = async (id: string) => {
    await voiceFetch(`/api/erp/voice/telephony/dnc?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadData();
  };

  const usage = overview?.usage;
  const totalAllowance = (usage?.includedMinutes || 400) + (usage?.topupMinutes || 0);
  const pctUsed = totalAllowance > 0 ? Math.min(100, Math.round(((usage?.usedMinutes || 0) / totalAllowance) * 100)) : 0;

  return (
    <ErpAdminShell activeModule="ai" title="Telephony, DIDs & DNC Compliance">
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

        {/* MINUTE METERING CARD */}
        <NexaCard className="p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0069FF]" />
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Monthly Voice Minute Metering ({usage?.billingPeriod || "Current"})
              </h3>
            </div>
            <span className="text-xs font-mono font-bold text-[var(--nexa-text-primary)]">
              {usage?.usedMinutes ?? 0} / {totalAllowance} mins ({pctUsed}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] overflow-hidden">
            <div
              className={`h-full transition-all ${pctUsed >= 90 ? "bg-rose-500" : "bg-[#0069FF]"}`}
              style={{ width: `${pctUsed}%` }}
            />
          </div>
          <p className="text-[11px] text-[var(--nexa-text-muted)]">
            Remaining: <strong>{usage?.remainingMinutes ?? totalAllowance} mins</strong> · Overage:{" "}
            <strong>{usage?.overageMinutes ?? 0} mins</strong> · Estimated Cost:{" "}
            <strong>₦{(usage?.estimatedCostNgn ?? 0).toLocaleString()}</strong>
          </p>
        </NexaCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* DID REGISTRY */}
          <NexaCard className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#0069FF]" />
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                DID Phone Numbers &amp; Inbound Routing
              </h3>
            </div>

            <form onSubmit={handleAddNumber} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+2348030000000"
                  className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs font-mono"
                />
                <div className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs font-bold text-[#0069FF] flex items-center justify-between">
                  <span>Carrier: Voicebip</span>
                  <NexaBadge variant="brand">PSTN +234</NexaBadge>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={assignedAgentId}
                  onChange={(e) => setAssignedAgentId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                >
                  <option value="">Assign to AI Employee (Optional)</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.vertical})
                    </option>
                  ))}
                </select>
                <select
                  value={direction}
                  onChange={(e) => setDirection(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                >
                  <option value="both">Inbound &amp; Outbound</option>
                  <option value="inbound">Inbound Only</option>
                  <option value="outbound">Outbound Only</option>
                </select>
              </div>
              <NexaButton type="submit" size="sm" variant="primary" disabled={savingNum} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                {savingNum ? "Saving..." : "Register Phone Number"}
              </NexaButton>
            </form>

            {loading ? (
              <div className="py-6 flex items-center justify-center text-xs text-[var(--nexa-text-muted)] gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading numbers...</span>
              </div>
            ) : numbers.length === 0 ? (
              <p className="text-xs text-[var(--nexa-text-muted)]">No DID numbers registered yet.</p>
            ) : (
              <div className="space-y-2">
                {numbers.map((num) => (
                  <div
                    key={num.id}
                    className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-mono font-bold text-[var(--nexa-text-primary)]">
                        {num.phoneNumber}
                      </div>
                      <div className="text-[11px] text-[var(--nexa-text-muted)]">
                        {num.provider} · {num.direction}
                        {num.assignedAgentId && agents.find((a) => a.id === num.assignedAgentId)
                          ? ` → ${agents.find((a) => a.id === num.assignedAgentId)?.name}`
                          : ""}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteNumber(num.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </NexaCard>

          {/* DNC OPT-OUT REGISTRY */}
          <NexaCard className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Do-Not-Call (DNC) Opt-Out Compliance
              </h3>
            </div>

            <form onSubmit={handleAddDnc} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={dncPhone}
                  onChange={(e) => setDncPhone(e.target.value)}
                  placeholder="08030000000 or +234..."
                  className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs font-mono"
                />
                <input
                  type="text"
                  value={dncReason}
                  onChange={(e) => setDncReason(e.target.value)}
                  placeholder="Reason (e.g. caller_requested)"
                  className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
              </div>
              <NexaButton type="submit" size="sm" variant="outline" disabled={savingDnc} leftIcon={<Plus className="w-3.5 h-3.5" />}>
                {savingDnc ? "Adding..." : "Add to DNC Opt-Out List"}
              </NexaButton>
            </form>

            {optouts.length === 0 ? (
              <p className="text-xs text-[var(--nexa-text-muted)]">No opted-out phone numbers recorded.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {optouts.map((o) => (
                  <div
                    key={o.id}
                    className="p-3 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-mono font-bold text-[var(--nexa-text-primary)]">
                        {o.phoneNumber}
                      </div>
                      <div className="text-[11px] text-[var(--nexa-text-muted)] flex items-center gap-1.5">
                        <NexaBadge variant="danger">{o.source}</NexaBadge>
                        <span>{o.reason}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteDnc(o.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </NexaCard>
        </div>
      </div>
    </ErpAdminShell>
  );
}
