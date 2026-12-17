"use client";

import React, { useMemo, useState } from "react";
import { Calendar, CalendarClock, Copy, ListFilter, Megaphone, Plus, Trash2, X } from "lucide-react";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { formatStrategyCurrency } from "@/lib/strategy-client";
import {
  CAMPAIGN_CHANNELS,
  QUESTION_PLACEHOLDERS,
  type WizardCampaign,
  type WizardDraftPayload,
} from "./wizard-types";

interface Props {
  payload: WizardDraftPayload;
  onChange: (next: WizardDraftPayload) => void;
  categories: Array<{ id: string; code: string; name: string }>;
  departments: Array<{ code: string; name: string }>;
  staff: Array<{ id: string; name: string; role: string }>;
  crmCampaigns: Array<{ id: string; name: string; status: string }>;
  canEdit: boolean;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function Stage06MarketingCampaigns({
  payload,
  onChange,
  categories,
  departments,
  staff,
  crmCampaigns,
  canEdit,
}: Props) {
  const [view, setView] = useState<"year" | "quarter" | "month" | "list">("year");
  const [filterBl, setFilterBl] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [filterOwner, setFilterOwner] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [rescheduleCampaignMsId, setRescheduleCampaignMsId] = useState<string | null>(null);

  const shiftIsoDate = (isoDate: string, days = 0, months = 0): string => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || "").slice(0, 10));
    if (!match) return "";
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    const d = Number(match[3]);
    const dt = new Date(Date.UTC(y, m, 1));
    if (months !== 0) {
      dt.setUTCMonth(dt.getUTCMonth() + months);
    }
    const maxDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    dt.setUTCDate(Math.min(d, maxDay));
    if (days !== 0) {
      dt.setUTCDate(dt.getUTCDate() + days);
    }
    return dt.toISOString().slice(0, 10);
  };

  const filtered = useMemo(() => {
    return payload.campaigns.filter((c) => {
      if (filterBl && c.businessLineId !== filterBl) return false;
      if (filterCat && c.categoryId !== filterCat) return false;
      if (filterOwner && c.ownerId !== filterOwner) return false;
      return true;
    });
  }, [payload.campaigns, filterBl, filterCat, filterOwner]);

  const activeCampaign = payload.campaigns.find((c) => c.id === editingId) || null;

  const createCampaign = (prefillQuarter?: number, prefillMonth?: number) => {
    const yr = Number(payload.planningPeriod.fiscalYear || new Date().getFullYear());
    const startMonth = prefillMonth || (prefillQuarter ? (prefillQuarter - 1) * 3 + 1 : 1);
    const id = `camp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const next: WizardCampaign = {
      id,
      name: "",
      referenceNumber: "",
      categoryId: "",
      description: "",
      businessLineId: "",
      productService: "",
      ownerId: "",
      ownerName: "",
      supportingDepartments: [],
      objectiveId: "",
      quarter: prefillQuarter || null,
      expectedStrategicContribution: "",
      targetAudience: "",
      targetSegment: "",
      geographicMarket: "",
      priority: "medium",
      customerProblem: "",
      valueProposition: "",
      offer: "",
      desiredAction: "",
      landingPageUrl: "",
      cta: "",
      primaryObjective: "",
      expectedReach: 0,
      leadTarget: 0,
      qualifiedLeadTarget: 0,
      conversionTarget: 0,
      acquisitionTarget: 0,
      revenueTarget: 0,
      otherKpis: [],
      channels: [],
      prepStartDate: "",
      startDate: prefillMonth || prefillQuarter ? `${yr}-${String(startMonth).padStart(2, "0")}-01` : "",
      launchDate: "",
      endDate: "",
      contentPublicationDates: [],
      milestones: [],
      reportingDate: "",
      evaluationDate: "",
      proposedBudget: 0,
      channelBudgetAllocation: {},
      budgetApprovalStatus: "pending",
      crmCampaignId: "",
      attributionMethod: "unattributed",
      status: "draft",
    };
    onChange({ ...payload, campaigns: [...payload.campaigns, next] });
    setEditingId(id);
  };

  const patchCampaign = (id: string, patch: Partial<WizardCampaign>) => {
    onChange({
      ...payload,
      campaigns: payload.campaigns.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const statusBadgeVariant = (status: string): any => {
    if (status === "active" || status === "approved") return "success";
    if (status === "scheduled" || status === "completed") return "info";
    return "default";
  };

  return (
    <div className="space-y-6">
      <NexaCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-indigo-600" />
              Marketing & Campaign Calendar (Integrated Stage 06)
            </h3>
            <p className="text-xs text-slate-500">
              Plan campaigns across all business lines directly inside the annual wizard. Proposed budgets require formal approval.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["year", "quarter", "month", "list"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize ${
                  view === v ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                {v === "list" ? "Campaign List" : `${v} View`}
              </button>
            ))}
            {canEdit && (
              <NexaButton size="sm" onClick={() => createCampaign()}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Add Campaign
              </NexaButton>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <div className="flex items-center gap-2">
            <ListFilter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={filterBl}
              onChange={(e) => setFilterBl(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="">All Business Lines</option>
              {payload.businessLines.map((b) => (
                <option key={b.id} value={b.id}>{b.name || b.code}</option>
              ))}
            </select>
          </div>
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={filterOwner}
            onChange={(e) => setFilterOwner(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
          >
            <option value="">All Owners</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        {/* Calendar Views */}
        {view === "year" && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {MONTHS.map((mLabel, mIdx) => {
              const monthNum = mIdx + 1;
              const items = filtered.filter((c) => {
                const d = c.launchDate || c.startDate;
                if (!d) return false;
                const parsedMonth = Number(d.split("-")[1]);
                return parsedMonth === monthNum;
              });
              return (
                <div key={mLabel} className="border border-slate-200 rounded-xl p-3 bg-white min-h-[110px] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-slate-700">{mLabel}</span>
                      {canEdit && (
                        <button
                          onClick={() => createCampaign(Math.ceil(monthNum / 3) as any, monthNum)}
                          className="text-[11px] text-indigo-600 hover:underline"
                        >
                          + Add
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {items.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => setEditingId(c.id)}
                          className="w-full text-left p-2 rounded-lg bg-indigo-50/60 hover:bg-indigo-100/70 border border-indigo-100 text-xs"
                        >
                          <div className="font-bold text-slate-800 truncate">{c.name || "Untitled Campaign"}</div>
                          <div className="flex items-center justify-between mt-1">
                            <NexaBadge variant={statusBadgeVariant(c.status)}>{c.status}</NexaBadge>
                            <span className="text-[10px] text-slate-500">{c.ownerName || "Unassigned"}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {view === "quarter" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((q) => {
              const items = filtered.filter((c) => {
                if (c.quarter === q) return true;
                const d = c.launchDate || c.startDate;
                if (!d) return false;
                return Math.ceil(Number(d.split("-")[1]) / 3) === q;
              });
              return (
                <div key={q} className="border border-slate-200 rounded-xl p-4 bg-slate-50/40">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-bold text-slate-900">Quarter {q}</span>
                    {canEdit && (
                      <button onClick={() => createCampaign(q)} className="text-xs font-semibold text-indigo-600 hover:underline">
                        + Add to Q{q}
                      </button>
                    )}
                  </div>
                  {items.length === 0 ? (
                    <div className="text-xs text-slate-400">No campaigns scheduled in Q{q}.</div>
                  ) : (
                    <div className="space-y-2">
                      {items.map((c) => (
                        <div
                          key={c.id}
                          onClick={() => setEditingId(c.id)}
                          className="p-3 rounded-xl bg-white border border-slate-200 cursor-pointer hover:border-indigo-300 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800">{c.name || "Untitled Campaign"}</span>
                            <NexaBadge variant={statusBadgeVariant(c.status)}>{c.status}</NexaBadge>
                          </div>
                          <div className="text-slate-500 mt-1">
                            {c.startDate || "TBD"} → {c.endDate || "TBD"} · Budget: {formatStrategyCurrency(c.proposedBudget, payload.mission.currency)} ({c.budgetApprovalStatus})
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {(view === "month" || view === "list") && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No campaigns added yet. Click &ldquo;Add Campaign&rdquo; to plan a campaign for any business line.
              </div>
            ) : (
              filtered.map((c) => {
                const bl = payload.businessLines.find((b) => b.id === c.businessLineId);
                const cat = categories.find((k) => k.id === c.categoryId);
                return (
                  <div
                    key={c.id}
                    onClick={() => setEditingId(c.id)}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{c.name || "Untitled Campaign"}</div>
                      <div className="text-slate-500">
                        {bl?.name || "No business line"} · {cat?.name || "Uncategorized"} · Owner: {c.ownerName || "Unassigned"}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-600">{c.startDate || "TBD"} → {c.endDate || "TBD"}</span>
                      <NexaBadge variant={statusBadgeVariant(c.status)}>{c.status}</NexaBadge>
                      <NexaBadge variant={c.budgetApprovalStatus === "approved" ? "success" : "warning"}>
                        Budget: {c.budgetApprovalStatus}
                      </NexaBadge>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </NexaCard>

      {/* Inline Campaign Creation / Detail Panel */}
      {activeCampaign && (
        <NexaCard className="p-6 border-2 border-indigo-200 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-base font-bold text-slate-900">
                {activeCampaign.name || "Configure Campaign"}
              </h4>
              <p className="text-xs text-slate-500">
                Complete campaign identity, strategic alignment, objectives, channels, timeline, and proposed budget.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {canEdit && (
                <button
                  onClick={() => {
                    onChange({
                      ...payload,
                      campaigns: payload.campaigns.filter((c) => c.id !== activeCampaign.id),
                    });
                    setEditingId(null);
                  }}
                  className="text-rose-600 hover:text-rose-800 text-xs font-semibold flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              )}
              <button onClick={() => setEditingId(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 1. Identity */}
          <div className="space-y-3">
            <h5 className="text-xs font-bold uppercase tracking-wider text-indigo-700">1. Campaign Identity</h5>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                disabled={!canEdit}
                value={activeCampaign.name}
                onChange={(e) => patchCampaign(activeCampaign.id, { name: e.target.value })}
                placeholder={QUESTION_PLACEHOLDERS.campaignName}
                className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <select
                disabled={!canEdit}
                value={activeCampaign.categoryId}
                onChange={(e) => patchCampaign(activeCampaign.id, { categoryId: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">Select Campaign Category...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                disabled={!canEdit}
                value={activeCampaign.businessLineId}
                onChange={(e) => patchCampaign(activeCampaign.id, { businessLineId: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">Select Business Line...</option>
                {payload.businessLines.map((b) => (
                  <option key={b.id} value={b.id}>{b.name || b.code}</option>
                ))}
              </select>
              <input
                disabled={!canEdit}
                value={activeCampaign.productService}
                onChange={(e) => patchCampaign(activeCampaign.id, { productService: e.target.value })}
                placeholder="Which product or service is promoted?"
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <select
                disabled={!canEdit}
                value={activeCampaign.ownerId}
                onChange={(e) => {
                  const found = staff.find((s) => s.id === e.target.value);
                  patchCampaign(activeCampaign.id, { ownerId: e.target.value, ownerName: found?.name || "" });
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">Select Campaign Owner...</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={activeCampaign.description}
              onChange={(e) => patchCampaign(activeCampaign.id, { description: e.target.value })}
              placeholder={QUESTION_PLACEHOLDERS.campaignDescription}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Supporting Departments</label>
              <div className="flex flex-wrap gap-2">
                {departments.map((d) => {
                  const checked = activeCampaign.supportingDepartments.includes(d.code);
                  return (
                    <label key={d.code} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...activeCampaign.supportingDepartments, d.code]
                            : activeCampaign.supportingDepartments.filter((x) => x !== d.code);
                          patchCampaign(activeCampaign.id, { supportingDepartments: next });
                        }}
                      />
                      {d.name}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. Strategic Alignment & Objectives */}
          <div className="space-y-3">
            <h5 className="text-xs font-bold uppercase tracking-wider text-indigo-700">2. Strategic Alignment & Objectives</h5>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                disabled={!canEdit}
                value={activeCampaign.objectiveId}
                onChange={(e) => patchCampaign(activeCampaign.id, { objectiveId: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">Linked Strategic Objective...</option>
                {payload.objectives.map((o) => (
                  <option key={o.id} value={o.id}>{o.title}</option>
                ))}
              </select>
              <input
                disabled={!canEdit}
                value={activeCampaign.targetAudience}
                onChange={(e) => patchCampaign(activeCampaign.id, { targetAudience: e.target.value })}
                placeholder={QUESTION_PLACEHOLDERS.campaignAudience}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <input
                disabled={!canEdit}
                value={activeCampaign.geographicMarket}
                onChange={(e) => patchCampaign(activeCampaign.id, { geographicMarket: e.target.value })}
                placeholder="Which geographic territory or market?"
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <input
                disabled={!canEdit}
                value={activeCampaign.primaryObjective}
                onChange={(e) => patchCampaign(activeCampaign.id, { primaryObjective: e.target.value })}
                placeholder={QUESTION_PLACEHOLDERS.campaignPrimaryObjective}
                className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <input
                disabled={!canEdit}
                value={activeCampaign.offer}
                onChange={(e) => patchCampaign(activeCampaign.id, { offer: e.target.value })}
                placeholder={QUESTION_PLACEHOLDERS.campaignOffer}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
              <input
                type="number"
                disabled={!canEdit}
                value={activeCampaign.expectedReach || ""}
                onChange={(e) => patchCampaign(activeCampaign.id, { expectedReach: Number(e.target.value || 0) })}
                placeholder="Reach target"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
              <input
                type="number"
                disabled={!canEdit}
                value={activeCampaign.leadTarget || ""}
                onChange={(e) => patchCampaign(activeCampaign.id, { leadTarget: Number(e.target.value || 0) })}
                placeholder="Lead target"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
              <input
                type="number"
                disabled={!canEdit}
                value={activeCampaign.qualifiedLeadTarget || ""}
                onChange={(e) => patchCampaign(activeCampaign.id, { qualifiedLeadTarget: Number(e.target.value || 0) })}
                placeholder="Qualified leads"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
              <input
                type="number"
                disabled={!canEdit}
                value={activeCampaign.conversionTarget || ""}
                onChange={(e) => patchCampaign(activeCampaign.id, { conversionTarget: Number(e.target.value || 0) })}
                placeholder="Conversions"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
              <input
                type="number"
                disabled={!canEdit}
                value={activeCampaign.acquisitionTarget || ""}
                onChange={(e) => patchCampaign(activeCampaign.id, { acquisitionTarget: Number(e.target.value || 0) })}
                placeholder="Acquisitions"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
              <input
                type="number"
                disabled={!canEdit}
                value={activeCampaign.revenueTarget || ""}
                onChange={(e) => patchCampaign(activeCampaign.id, { revenueTarget: Number(e.target.value || 0) })}
                placeholder="Revenue target"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
            </div>
          </div>

          {/* 3. Channels, Timeline, Budget & CRM Link */}
          <div className="space-y-3">
            <h5 className="text-xs font-bold uppercase tracking-wider text-indigo-700">3. Channels, Timeline & Proposed Budget</h5>
            <div className="flex flex-wrap gap-2">
              {CAMPAIGN_CHANNELS.map((ch) => {
                const checked = activeCampaign.channels.includes(ch.key);
                return (
                  <label key={ch.key} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...activeCampaign.channels, ch.key]
                          : activeCampaign.channels.filter((x) => x !== ch.key);
                        patchCampaign(activeCampaign.id, { channels: next });
                      }}
                    />
                    {ch.label}
                  </label>
                );
              })}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500">Prep Start</label>
                <input type="date" disabled={!canEdit} value={activeCampaign.prepStartDate} onChange={(e) => patchCampaign(activeCampaign.id, { prepStartDate: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500">Start Date</label>
                <input type="date" disabled={!canEdit} value={activeCampaign.startDate} onChange={(e) => patchCampaign(activeCampaign.id, { startDate: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500">Launch Date</label>
                <input type="date" disabled={!canEdit} value={activeCampaign.launchDate} onChange={(e) => patchCampaign(activeCampaign.id, { launchDate: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500">End Date</label>
                <input type="date" disabled={!canEdit} value={activeCampaign.endDate} onChange={(e) => patchCampaign(activeCampaign.id, { endDate: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500">Evaluation Date</label>
                <input type="date" disabled={!canEdit} value={activeCampaign.evaluationDate} onChange={(e) => patchCampaign(activeCampaign.id, { evaluationDate: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Proposed Budget (Pending Approval)</label>
                <input
                  type="number"
                  disabled={!canEdit}
                  value={activeCampaign.proposedBudget || ""}
                  onChange={(e) => patchCampaign(activeCampaign.id, { proposedBudget: Number(e.target.value || 0), budgetApprovalStatus: "pending" })}
                  placeholder={QUESTION_PLACEHOLDERS.campaignBudget}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Linked CRM Campaign (Source of Truth)</label>
                <select
                  disabled={!canEdit}
                  value={activeCampaign.crmCampaignId}
                  onChange={(e) => patchCampaign(activeCampaign.id, { crmCampaignId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="">Select CRM campaign (optional)...</option>
                  {crmCampaigns.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.status})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Campaign Milestones</label>
                <NexaButton
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!canEdit}
                  onClick={() =>
                    patchCampaign(activeCampaign.id, {
                      milestones: [
                        { id: `cms-${Date.now()}`, type: "milestone", title: "", dueDate: activeCampaign.launchDate || "" },
                        ...activeCampaign.milestones,
                      ],
                    })
                  }
                >
                  <Calendar className="w-3.5 h-3.5 mr-1" /> Add Campaign Milestone
                </NexaButton>
              </div>
            </div>

            {activeCampaign.milestones.length > 0 && (
              <div className="space-y-2 pt-2">
                {[...activeCampaign.milestones]
                  .sort((a, b) => {
                    const aUntitled = !a.title.trim();
                    const bUntitled = !b.title.trim();
                    if (aUntitled !== bUntitled) return aUntitled ? -1 : 1;
                    return (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31");
                  })
                  .map((m) => (
                  <div key={m.id} className="space-y-1.5">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-center">
                      <input
                        disabled={!canEdit}
                        value={m.title}
                        onChange={(e) => {
                          patchCampaign(activeCampaign.id, {
                            milestones: activeCampaign.milestones.map((item) =>
                              item.id === m.id ? { ...item, title: e.target.value } : item
                            ),
                          });
                        }}
                        placeholder="What campaign milestone must be hit?"
                        className="md:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                      <input
                        type="date"
                        disabled={!canEdit}
                        value={m.dueDate}
                        onChange={(e) => {
                          patchCampaign(activeCampaign.id, {
                            milestones: activeCampaign.milestones.map((item) =>
                              item.id === m.id ? { ...item, dueDate: e.target.value } : item
                            ),
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                      {canEdit && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            title="Duplicate campaign milestone"
                            onClick={() => {
                              const cloned = {
                                ...m,
                                id: `cms-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                title: m.title.trim() ? `${m.title.trim()} (Copy)` : "",
                              };
                              patchCampaign(activeCampaign.id, {
                                milestones: [cloned, ...activeCampaign.milestones],
                              });
                            }}
                            className="text-slate-500 hover:text-indigo-600"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Reschedule campaign milestone"
                            onClick={() =>
                              setRescheduleCampaignMsId((prev) => (prev === m.id ? null : m.id))
                            }
                            className={
                              rescheduleCampaignMsId === m.id
                                ? "text-indigo-600"
                                : "text-slate-500 hover:text-indigo-600"
                            }
                          >
                            <CalendarClock className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchCampaign(activeCampaign.id, {
                                milestones: activeCampaign.milestones.filter((x) => x.id !== m.id),
                              })
                            }
                            className="text-rose-500 text-xs text-left hover:text-rose-700"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                    {canEdit && rescheduleCampaignMsId === m.id && (
                      <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-indigo-50/70 border border-indigo-200 text-[11px]">
                        <span className="font-semibold text-indigo-900 mr-1">Shift due date:</span>
                        {[
                          { label: "+1w", days: 7, months: 0 },
                          { label: "+2w", days: 14, months: 0 },
                          { label: "+1m", days: 0, months: 1 },
                        ].map((btn) => (
                          <button
                            key={btn.label}
                            type="button"
                            onClick={() => {
                              const baseDate = m.dueDate || activeCampaign.launchDate || new Date().toISOString().slice(0, 10);
                              const nextDue = shiftIsoDate(baseDate, btn.days, btn.months);
                              if (!nextDue) return;
                              patchCampaign(activeCampaign.id, {
                                milestones: activeCampaign.milestones.map((item) =>
                                  item.id === m.id ? { ...item, dueDate: nextDue } : item
                                ),
                              });
                            }}
                            className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold text-slate-700 hover:bg-indigo-100"
                          >
                            {btn.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setRescheduleCampaignMsId(null)}
                          className="ml-auto px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                        >
                          Done
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </NexaCard>
      )}
    </div>
  );
}
