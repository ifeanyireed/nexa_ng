"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Calendar, CheckCircle2, DollarSign, ListFilter, Megaphone, Plus, TrendingUp } from "lucide-react";
import { AnnualMissionWizardModal } from "./wizard/AnnualMissionWizardModal";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { formatStrategyCurrency, strategyFetch } from "@/lib/strategy-client";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function CampaignOperationsView() {
  const [tab, setTab] = useState<"calendar" | "dashboard" | "budgets">("calendar");
  const [calView, setCalView] = useState<"annual" | "quarterly" | "monthly" | "weekly" | "timeline" | "list">("annual");
  const [loading, setLoading] = useState(true);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [data, setData] = useState<any>({
    campaigns: [],
    categories: [],
    businessLines: [],
    summary: {},
    accountingRevenue: { collectedRevenue: 0 },
  });

  // Filters
  const [filterBl, setFilterBl] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterOwner, setFilterOwner] = useState("");
  const [selectedCampaign, setSelectedCampaign] = useState<any | null>(null);
  const [reportQualifiedLeads, setReportQualifiedLeads] = useState("");
  const [reportConversions, setReportConversions] = useState("");
  const [reportAcquisitions, setReportAcquisitions] = useState("");
  const [savingReport, setSavingReport] = useState(false);

  // Quick post-activation campaign form
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newBl, setNewBl] = useState("");
  const [newCat, setNewCat] = useState("");
  const [newStart, setNewStart] = useState("");
  const [newEnd, setNewEnd] = useState("");
  const [newBudget, setNewBudget] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await strategyFetch("/api/erp/strategy/campaigns");
      const j = await res.json();
      if (j.success) setData(j);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!selectedCampaign) {
      setReportQualifiedLeads("");
      setReportConversions("");
      setReportAcquisitions("");
      return;
    }
    setReportQualifiedLeads(String(selectedCampaign.reported_qualified_leads ?? 0));
    setReportConversions(String(selectedCampaign.reported_conversions ?? 0));
    setReportAcquisitions(String(selectedCampaign.reported_acquisitions ?? 0));
  }, [selectedCampaign?.id]);

  const handleSaveReporting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCampaign) return;
    setSavingReport(true);
    setMsg("");
    try {
      const qualified = Number(reportQualifiedLeads || 0);
      const conversions = Number(reportConversions || 0);
      const acquisitions = Number(reportAcquisitions || 0);
      const res = await strategyFetch("/api/erp/strategy/campaigns", {
        method: "PATCH",
        body: JSON.stringify({
          action: "update_reporting",
          id: selectedCampaign.id,
          reportedQualifiedLeads: qualified,
          reportedConversions: conversions,
          reportedAcquisitions: acquisitions,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setMsg(j.error || "Failed to save campaign reporting");
        return;
      }
      setSelectedCampaign((prev: any) =>
        prev
          ? {
              ...prev,
              reported_qualified_leads: qualified,
              reported_conversions: conversions,
              reported_acquisitions: acquisitions,
            }
          : null
      );
      await load();
    } finally {
      setSavingReport(false);
    }
  };

  const filtered = useMemo(() => {
    return (data.campaigns || []).filter((c: any) => {
      if (filterBl && c.business_line_id !== filterBl) return false;
      if (filterCat && c.category_id !== filterCat) return false;
      if (filterStatus && c.status !== filterStatus) return false;
      if (filterOwner && !String(c.owner_name || "").toLowerCase().includes(filterOwner.toLowerCase())) return false;
      return true;
    });
  }, [data.campaigns, filterBl, filterCat, filterStatus, filterOwner]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setMsg("");
    const res = await strategyFetch("/api/erp/strategy/campaigns", {
      method: "POST",
      body: JSON.stringify({
        kind: "campaign",
        name: newName.trim(),
        businessLineId: newBl,
        categoryId: newCat,
        startDate: newStart || null,
        endDate: newEnd || null,
        proposedBudget: Number(newBudget || 0),
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg(j.error || "Failed to create campaign");
      return;
    }
    setNewName("");
    setNewBudget("");
    setShowCreate(false);
    await load();
  };

  const handleApproveBudget = async (c: any) => {
    setMsg("");
    const res = await strategyFetch("/api/erp/strategy/campaigns", {
      method: "PATCH",
      body: JSON.stringify({
        action: "approve_budget",
        id: c.id,
        approvedBudget: c.proposed_budget,
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg(j.error || "Budget approval failed");
      return;
    }
    await load();
  };

  const handleTransition = async (id: string, status: string) => {
    setMsg("");
    const res = await strategyFetch("/api/erp/strategy/campaigns", {
      method: "PATCH",
      body: JSON.stringify({ action: "transition_status", id, status }),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg(j.error || "Status update failed");
      return;
    }
    await load();
  };

  const s = data.summary || {};

  return (
    <div className="space-y-6">
      <NexaCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-indigo-600" />
              Post-Activation Campaign Operations & Performance
            </h2>
            <p className="text-xs text-slate-500">
              Annual campaigns are authored natively in Stage 06 of the Annual Mission Setup Wizard. Manage ongoing execution, rescheduling, CRM metrics, and Accounting budgets here without rerunning the wizard.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setIsWizardOpen(true)}
              className="px-3 py-2 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
            >
              Annual Wizard <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <NexaButton size="sm" onClick={() => setShowCreate((v) => !v)}>
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Campaign
            </NexaButton>
          </div>
        </div>

        <AnnualMissionWizardModal
          isOpen={isWizardOpen}
          initialMode="ongoing_management"
          onClose={() => {
            setIsWizardOpen(false);
            load();
          }}
        />

        <div className="flex flex-wrap gap-2 mt-4">
          {[
            { id: "calendar", label: "Campaign Calendar" },
            { id: "dashboard", label: "Performance Dashboard" },
            { id: "budgets", label: "Budget & Approvals" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                tab === t.id ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </NexaCard>

      {msg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{msg}</div>
      )}

      {showCreate && (
        <NexaCard className="p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Add Post-Activation Campaign</h3>
          <form onSubmit={handleCreateCampaign} className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="What is the campaign name?"
              className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <select value={newBl} onChange={(e) => setNewBl(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Business Line...</option>
              {(data.businessLines || []).map((b: any) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <select value={newCat} onChange={(e) => setNewCat(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Category...</option>
              {(data.categories || []).map((c: any) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input type="date" value={newStart} onChange={(e) => setNewStart(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input
              type="number"
              value={newBudget}
              onChange={(e) => setNewBudget(e.target.value)}
              placeholder="Proposed budget"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <div className="md:col-span-6 flex justify-end gap-2">
              <NexaButton type="button" variant="outline" size="sm" onClick={() => setShowCreate(false)}>Cancel</NexaButton>
              <NexaButton type="submit" size="sm">Create Draft Campaign</NexaButton>
            </div>
          </form>
        </NexaCard>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200">
          <ListFilter className="w-3.5 h-3.5 text-slate-400" />
          <select value={filterBl} onChange={(e) => setFilterBl(e.target.value)} className="w-full text-xs bg-white">
            <option value="">All Business Lines</option>
            {(data.businessLines || []).map((b: any) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
          <option value="">All Categories</option>
          {(data.categories || []).map((c: any) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
          <option value="">All Statuses</option>
          {["draft", "submitted", "approved", "scheduled", "active", "paused", "completed", "cancelled", "archived"].map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
        <input
          value={filterOwner}
          onChange={(e) => setFilterOwner(e.target.value)}
          placeholder="Filter by owner name..."
          className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
        />
      </div>

      {loading ? (
        <NexaCard className="p-8 text-center text-xs text-slate-500">Loading campaigns...</NexaCard>
      ) : tab === "calendar" ? (
        <NexaCard className="p-5 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(["annual", "quarterly", "monthly", "weekly", "timeline", "list"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setCalView(v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize ${
                  calView === v ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          {calView === "annual" ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {MONTHS.map((m, idx) => {
                const items = filtered.filter((c: any) => {
                  const d = String(c.launch_date || c.start_date || "");
                  return d && Number(d.split("-")[1]) === idx + 1;
                });
                return (
                  <div key={m} className="border border-slate-200 rounded-xl p-3 bg-slate-50/30 min-h-[100px]">
                    <div className="text-xs font-bold text-slate-700 mb-2">{m}</div>
                    <div className="space-y-1.5">
                      {items.map((c: any) => (
                        <button
                          key={c.id}
                          onClick={() => setSelectedCampaign(c)}
                          className="w-full text-left p-2 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 text-xs"
                        >
                          <div className="font-bold text-slate-900 truncate">{c.name}</div>
                          <NexaBadge variant={c.status === "active" ? "success" : "default"}>{c.status}</NexaBadge>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {filtered.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">No campaigns match the current filters.</div>
              ) : (
                filtered.map((c: any) => (
                  <div key={c.id} onClick={() => setSelectedCampaign(c)} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 text-xs">
                    <div>
                      <div className="font-bold text-slate-900">{c.name}</div>
                      <div className="text-slate-500">
                        Owner: {c.owner_name || "Unassigned"} · {String(c.start_date || "TBD").slice(0, 10)} → {String(c.end_date || "TBD").slice(0, 10)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <NexaBadge variant={c.status === "active" ? "success" : "info"}>{c.status}</NexaBadge>
                      <NexaBadge variant={c.budget_approval_status === "approved" ? "success" : "warning"}>
                        Budget: {c.budget_approval_status}
                      </NexaBadge>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {selectedCampaign && (
            <div className="p-4 rounded-xl border-2 border-indigo-200 bg-indigo-50/30 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900">{selectedCampaign.name}</span>
                <div className="flex gap-2">
                  {selectedCampaign.status === "draft" && (
                    <NexaButton size="sm" onClick={() => handleTransition(selectedCampaign.id, "active")}>Activate</NexaButton>
                  )}
                  <NexaButton size="sm" variant="outline" onClick={() => setSelectedCampaign(null)}>Close</NexaButton>
                </div>
              </div>
              <p className="text-slate-600">{selectedCampaign.description || "No description provided."}</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1">
                <div>Proposed: <strong>{formatStrategyCurrency(selectedCampaign.proposed_budget)}</strong></div>
                <div>Approved: <strong>{formatStrategyCurrency(selectedCampaign.approved_budget)}</strong></div>
                <div>Actual: <strong>{formatStrategyCurrency(selectedCampaign.actual_expenditure)}</strong></div>
                <div>Deliverables: <strong>{selectedCampaign.deliverableStats?.approved || 0}/{selectedCampaign.deliverableStats?.total || 0}</strong></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2 border-t border-indigo-200/70">
                <div>Reach Target: <strong>{Number(selectedCampaign.expected_reach || 0).toLocaleString()}</strong></div>
                <div>Lead Target: <strong>{Number(selectedCampaign.lead_target || 0).toLocaleString()}</strong></div>
                <div>Revenue Target: <strong>{formatStrategyCurrency(selectedCampaign.revenue_target || 0)}</strong></div>
              </div>
              <form onSubmit={handleSaveReporting} className="pt-2 border-t border-indigo-200/70 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                  Campaign Reporting (Actuals)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
                  <label className="space-y-1">
                    <span className="block text-[10px] font-semibold text-slate-600">Qualified Leads</span>
                    <input
                      type="number"
                      min="0"
                      value={reportQualifiedLeads}
                      onChange={(e) => setReportQualifiedLeads(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] font-semibold text-slate-600">Conversions</span>
                    <input
                      type="number"
                      min="0"
                      value={reportConversions}
                      onChange={(e) => setReportConversions(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] font-semibold text-slate-600">Acquisitions</span>
                    <input
                      type="number"
                      min="0"
                      value={reportAcquisitions}
                      onChange={(e) => setReportAcquisitions(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs"
                    />
                  </label>
                  <NexaButton type="submit" size="sm" disabled={savingReport}>
                    {savingReport ? "Saving..." : "Save Report"}
                  </NexaButton>
                </div>
              </form>
            </div>
          )}
        </NexaCard>
      ) : tab === "dashboard" ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {[
              { label: "Total Planned", val: s.totalPlanned || 0 },
              { label: "Active", val: s.active || 0 },
              { label: "Upcoming", val: s.upcoming || 0 },
              { label: "Completed", val: s.completed || 0 },
              { label: "Delayed", val: s.delayed || 0 },
              { label: "Awaiting Approval", val: s.awaitingApproval || 0 },
            ].map((k) => (
              <NexaCard key={k.label} className="p-4">
                <div className="text-[11px] font-semibold text-slate-500">{k.label}</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{k.val}</div>
              </NexaCard>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <NexaCard className="p-5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 mb-2">
                <DollarSign className="w-4 h-4 text-indigo-600" /> Budget & Expenditure (Accounting)
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between"><span>Proposed</span><strong>{formatStrategyCurrency(s.totalProposedBudget)}</strong></div>
                <div className="flex justify-between"><span>Approved</span><strong>{formatStrategyCurrency(s.totalApprovedBudget)}</strong></div>
                <div className="flex justify-between"><span>Actual Spent</span><strong>{formatStrategyCurrency(s.totalActualExpenditure)}</strong></div>
              </div>
            </NexaCard>
            <NexaCard className="p-5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 mb-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" /> CRM Acquisition Funnel
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between"><span>Leads Generated</span><strong>{s.totalLeadsGenerated || 0}</strong></div>
                <div className="flex justify-between"><span>Qualified Leads</span><strong>{s.totalQualifiedLeads || 0}</strong></div>
                <div className="flex justify-between"><span>Conversions</span><strong>{s.totalConversions || 0}</strong></div>
                <div className="flex justify-between"><span>Acquisitions</span><strong>{s.totalAcquisitions || 0}</strong></div>
              </div>
            </NexaCard>
            <NexaCard className="p-5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 mb-2">
                <Calendar className="w-4 h-4 text-blue-600" /> Verified Revenue Attribution
              </div>
              <div className="text-lg font-bold text-slate-900">{formatStrategyCurrency(s.verifiedCollectedRevenue)}</div>
              <p className="text-[11px] text-slate-500 mt-1">Derived strictly from settled Accounting receipts.</p>
            </NexaCard>
          </div>
        </div>
      ) : (
        <NexaCard className="p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Campaign Budget Approval Queue</h3>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {filtered.map((c: any) => (
              <div key={c.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-slate-900">{c.name}</div>
                  <div className="text-slate-500">
                    Proposed: {formatStrategyCurrency(c.proposed_budget)} · Approved: {formatStrategyCurrency(c.approved_budget)} · Actual: {formatStrategyCurrency(c.actual_expenditure)} · Remaining: {formatStrategyCurrency(c.remaining_budget)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <NexaBadge variant={c.budget_approval_status === "approved" ? "success" : "warning"}>
                    {c.budget_approval_status}
                  </NexaBadge>
                  {c.budget_approval_status !== "approved" && (
                    <NexaButton size="sm" onClick={() => handleApproveBudget(c)}>
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve Budget
                    </NexaButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        </NexaCard>
      )}
    </div>
  );
}
