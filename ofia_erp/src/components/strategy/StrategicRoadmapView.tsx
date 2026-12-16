"use client";

import React, { useEffect, useState } from "react";
import { AnnualMissionWizardModal } from "./wizard/AnnualMissionWizardModal";
import {
  fetchStrategyDirectory,
  formatStrategyCurrency,
  strategyFetch,
  type StrategyStaffMember,
} from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import type { PortalScope } from "./MissionControlView";

export function StrategicRoadmapView({ portalScope }: { portalScope: PortalScope }) {
  const [tab, setTab] = useState<"roadmap" | "financial" | "objectives" | "monthly">("roadmap");
  const [data, setData] = useState<any>({
    missions: [],
    businessLines: [],
    objectives: [],
    monthlyTargets: [],
    accounting: { collectedRevenue: 0, receivablesBalance: 0, byBusinessLine: {}, byMonth: {} },
  });
  const [staff, setStaff] = useState<StrategyStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOngoingWizardOpen, setIsOngoingWizardOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);

  // Mission form
  const [title, setTitle] = useState("");
  const [fiscalYear, setFiscalYear] = useState(String(new Date().getFullYear()));
  const [financialTarget, setFinancialTarget] = useState("");
  const [sponsorId, setSponsorId] = useState("");
  const [editingMissionId, setEditingMissionId] = useState("");
  const [editTargetVal, setEditTargetVal] = useState("");

  // Business line form
  const [blMissionId, setBlMissionId] = useState("");
  const [blCode, setBlCode] = useState("");
  const [blName, setBlName] = useState("");
  const [blTarget, setBlTarget] = useState("");
  const [blOwnerId, setBlOwnerId] = useState("");
  const [blTag, setBlTag] = useState("");

  // Objective form
  const [objMissionId, setObjMissionId] = useState("");
  const [objBlId, setObjBlId] = useState("");
  const [objQuarter, setObjQuarter] = useState("1");
  const [objType, setObjType] = useState("financial");
  const [objTitle, setObjTitle] = useState("");
  const [objTargetVal, setObjTargetVal] = useState("");
  const [objUnit, setObjUnit] = useState("NGN");
  const [objWeight, setObjWeight] = useState("25");
  const [objIndicators, setObjIndicators] = useState("");

  // Monthly target form
  const [mtMissionId, setMtMissionId] = useState("");
  const [mtBlId, setMtBlId] = useState("");
  const [mtYear, setMtYear] = useState(String(new Date().getFullYear()));
  const [mtMonth, setMtMonth] = useState(String(new Date().getMonth() + 1));
  const [mtRevenue, setMtRevenue] = useState("");
  const [mtOpLabel, setMtOpLabel] = useState("");
  const [mtOpValue, setMtOpValue] = useState("");

  const canEdit = portalScope === "gm" || portalScope === "md";

  const load = async () => {
    setLoading(true);
    try {
      const [res, dir] = await Promise.all([
        strategyFetch("/api/erp/strategy/missions"),
        fetchStrategyDirectory(),
      ]);
      const j = await res.json();
      if (j.success) {
        setData(j);
        const firstMission = j.missions?.[0]?.id || "";
        if (!blMissionId && firstMission) setBlMissionId(firstMission);
        if (!objMissionId && firstMission) setObjMissionId(firstMission);
        if (!mtMissionId && firstMission) setMtMissionId(firstMission);
      }
      setStaff(dir.staff);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setMsg("");
    try {
      const sponsor = staff.find((s) => s.id === sponsorId);
      const res = await strategyFetch("/api/erp/strategy/missions", {
        method: "POST",
        body: JSON.stringify({
          kind: "mission",
          title: title.trim(),
          fiscalYear: Number(fiscalYear),
          financialTarget: Number(financialTarget || 0),
          executiveSponsorId: sponsor?.id || "",
          executiveSponsorName: sponsor?.name || "",
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to create mission");
      setTitle("");
      setFinancialTarget("");
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const createBusinessLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blName.trim() || !blCode.trim()) return;
    setSaving(true);
    setMsg("");
    try {
      const owner = staff.find((s) => s.id === blOwnerId);
      const res = await strategyFetch("/api/erp/strategy/missions", {
        method: "POST",
        body: JSON.stringify({
          kind: "business_line",
          missionId: blMissionId || data.missions?.[0]?.id || "",
          code: blCode.trim().toUpperCase(),
          name: blName.trim(),
          annualTarget: Number(blTarget || 0),
          ownerId: owner?.id || "",
          ownerName: owner?.name || "",
          accountingDimensionTag: blTag.trim() || blCode.trim().toLowerCase(),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to create business line");
      setBlCode("");
      setBlName("");
      setBlTarget("");
      setBlTag("");
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const createObjective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!objTitle.trim()) return;
    setSaving(true);
    setMsg("");
    try {
      const indicators = objIndicators
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await strategyFetch("/api/erp/strategy/missions", {
        method: "POST",
        body: JSON.stringify({
          kind: "objective",
          missionId: objMissionId || data.missions?.[0]?.id || "",
          businessLineId: objBlId,
          quarter: objQuarter ? Number(objQuarter) : null,
          objectiveType: objType,
          title: objTitle.trim(),
          targetValue: Number(objTargetVal || 0),
          unit: objUnit.trim(),
          weight: Number(objWeight || 0),
          successIndicators: indicators,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to create objective");
      setObjTitle("");
      setObjTargetVal("");
      setObjIndicators("");
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const createMonthlyTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const m = Number(mtMonth || 1);
      const q = Math.ceil(m / 3);
      const res = await strategyFetch("/api/erp/strategy/missions", {
        method: "POST",
        body: JSON.stringify({
          kind: "monthly_target",
          missionId: mtMissionId || data.missions?.[0]?.id || "",
          businessLineId: mtBlId,
          fiscalYear: Number(mtYear),
          quarter: q,
          month: m,
          revenueTarget: Number(mtRevenue || 0),
          operationalTargetLabel: mtOpLabel.trim(),
          operationalTargetValue: Number(mtOpValue || 0),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to create monthly target");
      setMtRevenue("");
      setMtOpLabel("");
      setMtOpValue("");
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const patchMission = async (payload: any) => {
    setMsg("");
    const res = await strategyFetch("/api/erp/strategy/missions", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    const j = await res.json();
    if (!res.ok) {
      setMsg(j.error || "Action failed");
      return;
    }
    setEditingMissionId("");
    await load();
  };

  const deleteItem = async (kind: string, id: string) => {
    await strategyFetch(`/api/erp/strategy/missions?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "roadmap", label: "Annual Strategic Roadmap" },
            { id: "financial", label: "Business-Line Allocations" },
            { id: "objectives", label: "Quarterly Objectives" },
            { id: "monthly", label: "Monthly Targets" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                tab === t.id ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setIsOngoingWizardOpen(true)}
              className="px-4 py-2 rounded-full bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Ongoing Plan Management
            </button>
          </div>
        )}
      </div>

      <AnnualMissionWizardModal
        isOpen={isOngoingWizardOpen}
        initialMode="ongoing_management"
        onClose={() => {
          setIsOngoingWizardOpen(false);
          load();
        }}
      />

      {msg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {msg}
        </div>
      )}

      {/* Forms per tab */}
      {canEdit && tab === "roadmap" && (
        <NexaCard className="p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Create Annual Mission</h3>
          <form onSubmit={createMission} className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mission title (e.g., FY 2027 Revenue Mission)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              type="number"
              value={fiscalYear}
              onChange={(e) => setFiscalYear(e.target.value)}
              placeholder="Fiscal Year"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              type="number"
              value={financialTarget}
              onChange={(e) => setFinancialTarget(e.target.value)}
              placeholder="Financial Target"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <select
              value={sponsorId}
              onChange={(e) => setSponsorId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Executive Sponsor (Optional)</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
              ))}
            </select>
            <NexaButton type="submit" disabled={saving}>
              {saving ? "Saving..." : "Create Mission"}
            </NexaButton>
          </form>
        </NexaCard>
      )}

      {canEdit && tab === "financial" && (
        <NexaCard className="p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Allocate Business-Line Target</h3>
          <form onSubmit={createBusinessLine} className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <select
              value={blMissionId}
              onChange={(e) => setBlMissionId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Select Mission</option>
              {data.missions.map((m: any) => (
                <option key={m.id} value={m.id}>{m.title}</option>
              ))}
            </select>
            <input
              value={blCode}
              onChange={(e) => setBlCode(e.target.value)}
              placeholder="Code (e.g., OFIA)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={blName}
              onChange={(e) => setBlName(e.target.value)}
              placeholder="Business Line Name"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              type="number"
              value={blTarget}
              onChange={(e) => setBlTarget(e.target.value)}
              placeholder="Annual Target"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <select
              value={blOwnerId}
              onChange={(e) => setBlOwnerId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Line Owner</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <NexaButton type="submit" disabled={saving}>Add Line</NexaButton>
          </form>
        </NexaCard>
      )}

      {canEdit && tab === "objectives" && (
        <NexaCard className="p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Add Financial / Non-Financial Objective</h3>
          <form onSubmit={createObjective} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              value={objMissionId}
              onChange={(e) => setObjMissionId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Parent Mission</option>
              {data.missions.map((m: any) => (
                <option key={m.id} value={m.id}>{m.title}</option>
              ))}
            </select>
            <select
              value={objBlId}
              onChange={(e) => setObjBlId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">All Business Lines</option>
              {data.businessLines.map((bl: any) => (
                <option key={bl.id} value={bl.id}>{bl.name}</option>
              ))}
            </select>
            <select
              value={objQuarter}
              onChange={(e) => setObjQuarter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Annual</option>
              <option value="1">Q1</option>
              <option value="2">Q2</option>
              <option value="3">Q3</option>
              <option value="4">Q4</option>
            </select>
            <select
              value={objType}
              onChange={(e) => setObjType(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="financial">Financial</option>
              <option value="operational">Operational</option>
              <option value="product">Product</option>
              <option value="customer">Customer</option>
            </select>
            <input
              value={objTitle}
              onChange={(e) => setObjTitle(e.target.value)}
              placeholder="Objective title"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs md:col-span-2"
            />
            <input
              type="number"
              value={objTargetVal}
              onChange={(e) => setObjTargetVal(e.target.value)}
              placeholder="Target Value"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={objUnit}
              onChange={(e) => setObjUnit(e.target.value)}
              placeholder="Unit (NGN, schools, %)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={objIndicators}
              onChange={(e) => setObjIndicators(e.target.value)}
              placeholder="Success indicators (comma-separated)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs md:col-span-3"
            />
            <NexaButton type="submit" disabled={saving}>Add Objective</NexaButton>
          </form>
        </NexaCard>
      )}

      {canEdit && tab === "monthly" && (
        <NexaCard className="p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Set Monthly Revenue & Operational Target</h3>
          <form onSubmit={createMonthlyTarget} className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <select
              value={mtBlId}
              onChange={(e) => setMtBlId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="">Company-Wide</option>
              {data.businessLines.map((bl: any) => (
                <option key={bl.id} value={bl.id}>{bl.name}</option>
              ))}
            </select>
            <input
              type="number"
              value={mtYear}
              onChange={(e) => setMtYear(e.target.value)}
              placeholder="Year"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <select
              value={mtMonth}
              onChange={(e) => setMtMonth(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>Month {m}</option>
              ))}
            </select>
            <input
              type="number"
              value={mtRevenue}
              onChange={(e) => setMtRevenue(e.target.value)}
              placeholder="Revenue Target"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={mtOpLabel}
              onChange={(e) => setMtOpLabel(e.target.value)}
              placeholder="Operational Target (e.g. 20 schools)"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <NexaButton type="submit" disabled={saving}>Save Target</NexaButton>
          </form>
        </NexaCard>
      )}

      {/* List Section */}
      <NexaCard className="p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          {tab === "roadmap"
            ? "Annual Missions"
            : tab === "financial"
            ? "Business-Line Financial Allocations"
            : tab === "objectives"
            ? "Quarterly & Annual Objectives"
            : "Monthly Targets vs Collected Revenue"}
        </h3>
        {loading ? (
          <p className="text-xs text-slate-500">Loading...</p>
        ) : (
          <div className="space-y-3">
            {tab === "roadmap" &&
              (data.missions.length === 0 ? (
                <p className="text-xs text-slate-500">No annual missions defined yet.</p>
              ) : (
                data.missions.map((m: any) => (
                  <div key={m.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{m.title}</span>
                        <NexaBadge variant={m.status === "active" ? "success" : "warning"}>{m.status}</NexaBadge>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        FY {m.fiscal_year} • Target: {formatStrategyCurrency(m.financial_target, m.currency)} • Progress: {m.computed_progress_pct}%
                        {m.executive_sponsor_name ? ` • Sponsor: ${m.executive_sponsor_name}` : ""}
                      </p>
                      {editingMissionId === m.id && (
                        <div className="flex items-center gap-2 mt-2">
                          <input
                            type="number"
                            value={editTargetVal}
                            onChange={(e) => setEditTargetVal(e.target.value)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs w-40"
                          />
                          <NexaButton onClick={() => patchMission({ action: "update_financial_target", missionId: m.id, financialTarget: Number(editTargetVal) })}>
                            Save
                          </NexaButton>
                          <NexaButton variant="outline" onClick={() => setEditingMissionId("")}>Cancel</NexaButton>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canEdit && editingMissionId !== m.id && (
                        <NexaButton
                          variant="outline"
                          onClick={() => {
                            setEditingMissionId(m.id);
                            setEditTargetVal(String(m.financial_target || 0));
                          }}
                        >
                          Edit Target
                        </NexaButton>
                      )}
                      {portalScope === "gm" && m.status === "draft" && (
                        <NexaButton onClick={() => patchMission({ action: "submit_for_md_approval", missionId: m.id })}>
                          Submit for MD Approval
                        </NexaButton>
                      )}
                      {portalScope === "md" && m.status !== "active" && (
                        <NexaButton onClick={() => patchMission({ action: "md_approve", missionId: m.id })}>
                          Approve Mission
                        </NexaButton>
                      )}
                    </div>
                  </div>
                ))
              ))}

            {tab === "financial" &&
              (data.businessLines.length === 0 ? (
                <p className="text-xs text-slate-500">No business lines allocated yet.</p>
              ) : (
                data.businessLines.map((bl: any) => {
                  const rev = data.accounting?.byBusinessLine?.[bl.id] || { collected: 0, receivables: 0 };
                  return (
                    <div key={bl.id} className="p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-bold text-slate-800">{bl.name} ({bl.code})</span>
                        <p className="text-slate-500 mt-0.5">
                          Collected: {formatStrategyCurrency(rev.collected)} • Receivables: {formatStrategyCurrency(rev.receivables)} • Owner: {bl.owner_name || "Unassigned"}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-black text-indigo-600">{formatStrategyCurrency(bl.annual_target)}</span>
                        {canEdit && (
                          <button onClick={() => deleteItem("business_line", bl.id)} className="text-rose-600 hover:underline font-semibold">
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ))}

            {tab === "objectives" &&
              (data.objectives.length === 0 ? (
                <p className="text-xs text-slate-500">No objectives added yet.</p>
              ) : (
                data.objectives.map((o: any) => (
                  <div key={o.id} className="p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800">{o.title}</span>
                        <NexaBadge variant="neutral">{o.quarter ? `Q${o.quarter}` : "Annual"}</NexaBadge>
                        <NexaBadge variant="neutral">{o.objective_type}</NexaBadge>
                      </div>
                      <p className="text-slate-500 mt-0.5">
                        Target: {Number(o.target_value || 0).toLocaleString()} {o.unit} • Weight: {o.weight}%
                        {Array.isArray(o.success_indicators) && o.success_indicators.length > 0 ? ` • KPIs: ${o.success_indicators.join(", ")}` : ""}
                      </p>
                    </div>
                    {canEdit && (
                      <button onClick={() => deleteItem("objective", o.id)} className="text-rose-600 hover:underline font-semibold">
                        Delete
                      </button>
                    )}
                  </div>
                ))
              ))}

            {tab === "monthly" &&
              (data.monthlyTargets.length === 0 ? (
                <p className="text-xs text-slate-500">No monthly targets configured yet.</p>
              ) : (
                data.monthlyTargets.map((mt: any) => {
                  const ym = `${mt.fiscal_year}-${String(mt.month).padStart(2, "0")}`;
                  const actual = data.accounting?.byMonth?.[ym] || 0;
                  return (
                    <div key={mt.id} className="p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-bold text-slate-800">{ym} (Q{mt.quarter})</span>
                        <p className="text-slate-500 mt-0.5">
                          Target: {formatStrategyCurrency(mt.revenue_target)} • Actual Collected: {formatStrategyCurrency(actual)}
                          {mt.operational_target_label ? ` • Op Target: ${mt.operational_target_label}` : ""}
                        </p>
                      </div>
                      {canEdit && (
                        <button onClick={() => deleteItem("monthly_target", mt.id)} className="text-rose-600 hover:underline font-semibold">
                          Delete
                        </button>
                      )}
                    </div>
                  );
                })
              ))}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
