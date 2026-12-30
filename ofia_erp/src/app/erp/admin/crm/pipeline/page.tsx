"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  TrendingUp,
  Plus,
  Search,
  Building2,
  Calendar,
  CheckCircle2,
  DollarSign,
  ChevronRight,
  Filter,
  MoreVertical,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaInput } from "@/components/nexa/NexaInput";
import { NexaModal } from "@/components/nexa/NexaModal";
import { CrmDeal } from "@/lib/crm-service";
import { crmFetch } from "@/lib/crm-client";
import { ScheduleActivityModal } from "@/components/crm/ScheduleActivityModal";

const STAGES: { key: CrmDeal["stage"]; label: string; color: string }[] = [
  { key: "LEAD", label: "Lead Discovery", color: "border-slate-500/40 text-slate-500" },
  { key: "PROPOSAL", label: "Proposal / SLA", color: "border-purple-500/40 text-purple-500" },
  { key: "QUALIFIED", label: "Qualified", color: "border-blue-500/40 text-blue-500" },
  { key: "NEGOTIATION", label: "Negotiation", color: "border-amber-500/40 text-amber-500" },
  { key: "WON", label: "Contract Won", color: "border-emerald-500/40 text-emerald-500" },
];

export default function DealsPipelinePage() {
  const [deals, setDeals] = useState<CrmDeal[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isDeletingDealId, setIsDeletingDealId] = useState<string | null>(null);

  // New Deal Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [val, setVal] = useState("₦5,000,000");
  const [stage, setStage] = useState<CrmDeal["stage"]>("QUALIFIED");
  const [scheduleDeal, setScheduleDeal] = useState<CrmDeal | null>(null);

  useEffect(() => {
    async function loadDeals() {
      try {
        const res = await crmFetch("/api/erp/crm/deals").then((r) => r.json());
        if (res?.deals) setDeals(res.deals);
        else setDeals([]);
      } catch {
        setDeals([]);
      } finally {
        setIsLoading(false);
      }
    }
    loadDeals();
  }, []);

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !company.trim()) return;

    const payload = {
      title: title.trim(),
      company: company.trim(),
      contactName: contactName.trim() || "Decision Maker",
      email: email.trim(),
      phone: phone.trim(),
      value: val.trim(),
      stage,
      owner: "Chioma Okon (Growth Marketer)",
      probability: stage === "WON" ? 100 : stage === "NEGOTIATION" ? 85 : 50,
      expectedClose: "Nov 30, 2026",
    };

    try {
      const res = await crmFetch("/api/erp/crm/deals", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.deal) setDeals((prev) => [data.deal, ...prev]);
    } catch {
      const localDeal: CrmDeal = {
        id: `DEAL-${Date.now().toString().slice(-4)}`,
        tenantSlug: "default",
        ...payload,
        createdAt: new Date().toISOString(),
      };
      setDeals((prev) => [localDeal, ...prev]);
    }

    setIsModalOpen(false);
    setTitle("");
    setCompany("");
  };

  const handleStageChange = async (dealId: string, newStage: CrmDeal["stage"]) => {
    const newProb = newStage === "WON" ? 100 : newStage === "NEGOTIATION" ? 85 : 50;
    setDeals((prev) =>
      prev.map((d) =>
        d.id === dealId
          ? {
              ...d,
              stage: newStage,
              probability: newProb,
            }
          : d
      )
    );

    try {
      await crmFetch("/api/erp/crm/deals", {
        method: "PATCH",
        body: JSON.stringify({
          id: dealId,
          stage: newStage,
          probability: newProb,
        }),
      });
    } catch (err) {
      console.warn("Failed to persist deal stage change:", err);
    }
  };

  const handleDeleteDeal = async (dealId: string, dealTitle: string) => {
    if (!confirm(`Are you sure you want to delete deal "${dealTitle}" from the pipeline?`)) return;
    setIsDeletingDealId(dealId);
    try {
      const res = await crmFetch(`/api/erp/crm/deals?id=${encodeURIComponent(dealId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeals((prev) => prev.filter((d) => d.id !== dealId));
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data?.error || "Failed to delete deal");
      }
    } catch (err: any) {
      alert("Error deleting deal: " + (err?.message || "Unknown error"));
    } finally {
      setIsDeletingDealId(null);
    }
  };

  const filteredDeals = deals.filter(
    (d) =>
      d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.contactName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <ErpAdminShell
      title="Commercial Deals Pipeline"
      subtitle="Visual stage progression, win probabilities, expected close dates, and contract value tracking."
      activeModule="crm"
      action={
        <NexaButton
          variant="primary"
          className="gap-2 text-xs"
          onClick={() => setIsModalOpen(true)}
        >
          <Plus className="w-4 h-4" />
          Add Opportunity
        </NexaButton>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="w-full sm:w-80">
            <NexaInput
              placeholder="Search deals, company, or owner..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
          <div className="flex items-center gap-3 text-xs text-[var(--nexa-text-muted)]">
            <span className="font-semibold text-[var(--nexa-text-primary)]">
              {filteredDeals.length} Opportunities
            </span>
            <span>•</span>
            <span className="text-emerald-500 font-semibold">
              {filteredDeals.filter((d) => d.stage === "WON").length} Won
            </span>
            <span>•</span>
            <span className="text-amber-500 font-semibold">
              {filteredDeals.filter((d) => d.stage === "NEGOTIATION").length} In Negotiation
            </span>
          </div>
        </div>

        {/* KANBAN BOARD COLUMNS */}
        <div className="overflow-x-auto pb-6">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-5 min-w-[1300px]">
            {STAGES.map((st) => {
              const stageDeals = filteredDeals.filter((d) => d.stage === st.key);
              return (
                <div
                  key={st.key}
                  className="bg-[var(--nexa-bg-surface)]/60 rounded-2xl p-4 border border-[var(--nexa-border)] flex flex-col min-w-[270px] h-[calc(100vh-250px)] min-h-[600px]"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--nexa-border)] mb-3 shrink-0">
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${st.color.split(" ")[1].replace("text-", "bg-")}`} />
                      <h4 className="text-xs font-extrabold text-[var(--nexa-text-primary)]">{st.label}</h4>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--nexa-bg-base)] text-[var(--nexa-text-muted)] border border-[var(--nexa-border)]">
                      {stageDeals.length}
                    </span>
                  </div>

                  {/* Scrollable Column Container */}
                  <div className="flex flex-col gap-3.5 flex-1 min-h-0 overflow-y-auto pr-1">
                    {stageDeals.map((deal) => (
                      <NexaCard
                        key={deal.id}
                        padding="none"
                        className="shrink-0 w-full p-4 hover:border-[#1A56DB] transition-all group shadow-xs space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h5 className="text-xs font-bold text-[var(--nexa-text-primary)] leading-snug flex-1">
                            {deal.title}
                          </h5>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteDeal(deal.id, deal.title);
                            }}
                            disabled={isDeletingDealId === deal.id}
                            className="p-1 rounded-md text-[var(--nexa-text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors opacity-70 group-hover:opacity-100 cursor-pointer disabled:opacity-50 shrink-0"
                            title={`Delete deal ${deal.title}`}
                          >
                            {isDeletingDealId === deal.id ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin text-rose-500" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        {/* Full details - Non-collapsible */}
                        <div className="space-y-1.5 text-[11px] text-[var(--nexa-text-muted)]">
                          <div className="flex items-center gap-1.5 font-semibold text-[var(--nexa-text-primary)]">
                            <Building2 className="w-3.5 h-3.5 text-[#1A56DB] shrink-0" />
                            <span>{deal.company}</span>
                          </div>
                          {deal.contactName && (
                            <div className="text-[10px] text-[var(--nexa-text-secondary)] pl-5 font-medium">
                              {deal.contactName}
                            </div>
                          )}
                          {deal.email && (
                            <div className="text-[10px] text-slate-400 pl-5">
                              {deal.email}
                            </div>
                          )}
                          {deal.phone && (
                            <div className="text-[10px] text-slate-400 pl-5">
                              {deal.phone}
                            </div>
                          )}
                        </div>

                        <div className="pt-2.5 border-t border-[var(--nexa-border)] flex items-center justify-between">
                          <span className="text-xs font-extrabold text-[#1A56DB]">{deal.value}</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setScheduleDeal(deal);
                              }}
                              title="Schedule follow-up activity"
                              className="p-1.5 rounded-md border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-[var(--nexa-text-muted)] hover:text-[#1A56DB] hover:border-[#1A56DB] transition-colors cursor-pointer"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                            </button>
                            <select
                            value={deal.stage}
                            onChange={(e) => handleStageChange(deal.id, e.target.value as any)}
                            className="text-[10px] bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] rounded-md px-2 py-1 font-bold cursor-pointer hover:border-[#1A56DB] transition-colors"
                          >
                            <option value="LEAD">LEAD</option>
                            <option value="PROPOSAL">PROPOSAL</option>
                            <option value="QUALIFIED">QUALIFIED</option>
                            <option value="NEGOTIATION">NEGOTIATION</option>
                            <option value="WON">WON</option>
                          </select>
                          </div>
                        </div>
                      </NexaCard>
                    ))}

                    {stageDeals.length === 0 && (
                      <div className="flex-1 min-h-[160px] rounded-xl border border-dashed border-[var(--nexa-border)] flex flex-col items-center justify-center p-4 text-center text-xs text-[var(--nexa-text-muted)]">
                        <Building2 className="w-5 h-5 text-slate-400 mb-1.5 opacity-40" />
                        <span>No deals in {st.label}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* CREATE DEAL MODAL */}
      <NexaModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add Commercial Deal"
        subtitle="Record an enterprise revenue opportunity."
      >
        <form onSubmit={handleCreateDeal} className="space-y-4">
          <NexaInput
            label="Deal Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. 50-Seat Enterprise ERP Rollout"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <NexaInput
              label="Company Name"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Standard Chartered Bank VI"
              required
            />
            <NexaInput
              label="Value (₦)"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder="e.g. ₦18,500,000"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <NexaInput
              label="Contact Name"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Babatunde Adeyemi"
            />
            <NexaInput
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contact@company.ng"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-1">Stage</label>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs font-medium"
            >
              <option value="LEAD">LEAD</option>
              <option value="PROPOSAL">PROPOSAL</option>
              <option value="QUALIFIED">QUALIFIED</option>
              <option value="NEGOTIATION">NEGOTIATION</option>
              <option value="WON">WON</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <NexaButton variant="secondary" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </NexaButton>
            <NexaButton variant="primary" type="submit">
              Save Opportunity
            </NexaButton>
          </div>
        </form>
      </NexaModal>

      <ScheduleActivityModal
        isOpen={Boolean(scheduleDeal)}
        onClose={() => setScheduleDeal(null)}
        onSaved={() => setScheduleDeal(null)}
        prefill={
          scheduleDeal
            ? {
                dealId: scheduleDeal.id,
                companyName: scheduleDeal.company,
                contactName: scheduleDeal.contactName,
                title: `Follow up: ${scheduleDeal.title}`,
                activityType: "follow_up",
                ownerPhone: scheduleDeal.phone,
              }
            : undefined
        }
      />
    </ErpAdminShell>
  );
}
