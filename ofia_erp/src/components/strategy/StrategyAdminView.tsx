"use client";

import React, { useEffect, useState } from "react";
import {
  fetchStrategyDirectory,
  strategyFetch,
  type StrategyDepartmentOption,
} from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import type { PortalScope } from "./MissionControlView";

export function StrategyAdminView({ portalScope }: { portalScope: PortalScope }) {
  const [tab, setTab] = useState<"missions" | "deliverables" | "categories" | "scoring" | "workflows" | "notifications" | "audit">("scoring");
  const [data, setData] = useState<any>({
    missionTemplates: [],
    deliverableTemplates: [],
    campaignCategories: [],
    scoringPolicies: [],
    approvalWorkflows: [],
    notificationRules: [],
    notificationDispatches: [],
    auditLogs: [],
  });
  const [departments, setDepartments] = useState<StrategyDepartmentOption[]>([]);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [cronResult, setCronResult] = useState("");

  // Forms
  const [mtTitle, setMtTitle] = useState("");
  const [mtCategory, setMtCategory] = useState("annual");
  const [dtTitle, setDtTitle] = useState("");
  const [dtDept, setDtDept] = useState("");
  const [polName, setPolName] = useState("");
  const [polDeliv, setPolDeliv] = useState("50");
  const [polQual, setPolQual] = useState("20");
  const [polTime, setPolTime] = useState("15");
  const [polRep, setPolRep] = useState("10");
  const [polCollab, setPolCollab] = useState("5");
  const [polDefault, setPolDefault] = useState(true);
  const [wfEntity, setWfEntity] = useState("dept_mission");
  const [wfHours, setWfHours] = useState("48");
  const [nrEvent, setNrEvent] = useState("deliverable_overdue");
  const [nrHours, setNrHours] = useState("24");
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [auditSearch, setAuditSearch] = useState("");

  const load = async () => {
    const [res, dir] = await Promise.all([
      strategyFetch("/api/erp/strategy/admin"),
      fetchStrategyDirectory(),
    ]);
    const j = await res.json();
    if (j.success) setData(j);
    setDepartments(dir.departments);
  };

  useEffect(() => {
    load();
  }, []);

  const createConfig = async (payload: any, reset?: () => void) => {
    setSaving(true);
    setMsg("");
    try {
      const res = await strategyFetch("/api/erp/strategy/admin", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Save failed");
      if (reset) reset();
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteConfig = async (kind: string, id: string) => {
    await strategyFetch(`/api/erp/strategy/admin?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await load();
  };

  const runCronNow = async () => {
    setCronResult("Running...");
    const res = await strategyFetch("/api/erp/strategy/cron", { method: "POST" });
    const j = await res.json();
    if (j.success) {
      setCronResult(`Flagged ${j.flaggedOverdue} overdue deliverables, sent ${j.dispatchesCreated} notification dispatches.`);
      await load();
    } else {
      setCronResult(j.error || "Automation run failed");
    }
  };

  const filteredLogs = (data.auditLogs || []).filter((a: any) => {
    if (!auditSearch.trim()) return true;
    const q = auditSearch.toLowerCase();
    return (
      String(a.entity_type).toLowerCase().includes(q) ||
      String(a.action).toLowerCase().includes(q) ||
      String(a.actor_role).toLowerCase().includes(q) ||
      String(a.reason || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "missions", label: "Mission Templates" },
          { id: "deliverables", label: "Deliverable Templates" },
          { id: "categories", label: "Campaign Categories" },
          { id: "scoring", label: "Scoring Policies" },
          { id: "workflows", label: "Approval Workflows" },
          { id: "notifications", label: "Notification Rules" },
          { id: "audit", label: "Audit Logs" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
              tab === t.id ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{msg}</div>
      )}

      <NexaCard className="p-5 space-y-4">
        <p className="text-xs font-bold text-slate-800 capitalize">
          Strategy Administration — {tab} ({portalScope})
        </p>

        {tab === "categories" && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!catName.trim()) return;
                createConfig(
                  { kind: "campaign_category", name: catName.trim(), description: catDesc.trim() },
                  () => {
                    setCatName("");
                    setCatDesc("");
                  }
                );
              }}
              className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
            >
              <input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="New campaign category name" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input value={catDesc} onChange={(e) => setCatDesc(e.target.value)} placeholder="Category description (optional)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <NexaButton type="submit" disabled={saving}>Add Category</NexaButton>
            </form>
            {(data.campaignCategories || []).map((c: any) => (
              <div key={c.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-800">{c.name}</span>
                  <span className="ml-2 text-slate-400">({c.code})</span>
                </div>
                <button onClick={() => deleteConfig("campaign_category", c.id)} className="text-rose-500">Delete</button>
              </div>
            ))}
          </div>
        )}

        {tab === "missions" && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!mtTitle.trim()) return;
                createConfig({ kind: "mission_template", title: mtTitle.trim(), category: mtCategory }, () => setMtTitle(""));
              }}
              className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
            >
              <input value={mtTitle} onChange={(e) => setMtTitle(e.target.value)} placeholder="Mission template title" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <select value={mtCategory} onChange={(e) => setMtCategory(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="annual">Annual</option>
                <option value="quarterly">Quarterly</option>
              </select>
              <NexaButton type="submit" disabled={saving}>Add Template</NexaButton>
            </form>
            {data.missionTemplates.map((t: any) => (
              <div key={t.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold">{t.title} ({t.category})</span>
                <button onClick={() => deleteConfig("mission_template", t.id)} className="text-rose-600 font-semibold">Delete</button>
              </div>
            ))}
          </div>
        )}

        {tab === "deliverables" && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!dtTitle.trim()) return;
                createConfig({ kind: "deliverable_template", title: dtTitle.trim(), departmentCode: dtDept }, () => setDtTitle(""));
              }}
              className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
            >
              <input value={dtTitle} onChange={(e) => setDtTitle(e.target.value)} placeholder="Deliverable template title" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <select value={dtDept} onChange={(e) => setDtDept(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="">Any Department</option>
                {departments.map((d) => (
                  <option key={d.departmentCode} value={d.departmentCode}>{d.departmentName}</option>
                ))}
              </select>
              <NexaButton type="submit" disabled={saving}>Add Template</NexaButton>
            </form>
            {data.deliverableTemplates.map((t: any) => (
              <div key={t.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold">{t.title} {t.department_code ? `(${t.department_code})` : ""}</span>
                <button onClick={() => deleteConfig("deliverable_template", t.id)} className="text-rose-600 font-semibold">Delete</button>
              </div>
            ))}
          </div>
        )}

        {tab === "scoring" && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!polName.trim()) return;
                createConfig(
                  {
                    kind: "scoring_policy",
                    name: polName.trim(),
                    dimensionWeights: {
                      deliverables: Number(polDeliv),
                      quality: Number(polQual),
                      timeliness: Number(polTime),
                      reporting: Number(polRep),
                      collaboration: Number(polCollab),
                    },
                    isDefault: polDefault,
                  },
                  () => setPolName("")
                );
              }}
              className="grid grid-cols-2 md:grid-cols-7 gap-2"
            >
              <input value={polName} onChange={(e) => setPolName(e.target.value)} placeholder="Policy name" className="px-3 py-2 rounded-xl border border-slate-200 text-xs col-span-2" />
              <input type="number" value={polDeliv} onChange={(e) => setPolDeliv(e.target.value)} placeholder="Deliv" className="px-2 py-2 rounded-xl border border-slate-200 text-xs" />
              <input type="number" value={polQual} onChange={(e) => setPolQual(e.target.value)} placeholder="Qual" className="px-2 py-2 rounded-xl border border-slate-200 text-xs" />
              <input type="number" value={polTime} onChange={(e) => setPolTime(e.target.value)} placeholder="Time" className="px-2 py-2 rounded-xl border border-slate-200 text-xs" />
              <input type="number" value={polRep} onChange={(e) => setPolRep(e.target.value)} placeholder="Rep" className="px-2 py-2 rounded-xl border border-slate-200 text-xs" />
              <NexaButton type="submit" disabled={saving}>Save Policy</NexaButton>
            </form>
            {data.scoringPolicies.map((p: any) => (
              <div key={p.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold">{p.name}</span> {p.is_default && <NexaBadge variant="success">Default</NexaBadge>}
                  <p className="text-slate-500 mt-0.5">
                    Weights: {JSON.stringify(p.dimension_weights)}
                  </p>
                </div>
                <button onClick={() => deleteConfig("scoring_policy", p.id)} className="text-rose-600 font-semibold">Delete</button>
              </div>
            ))}
          </div>
        )}

        {tab === "workflows" && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createConfig({ kind: "approval_workflow", entityType: wfEntity, escalationHours: Number(wfHours || 48) });
              }}
              className="grid grid-cols-1 md:grid-cols-3 gap-2.5"
            >
              <select value={wfEntity} onChange={(e) => setWfEntity(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="dept_mission">Department Mission</option>
                <option value="deliverable">Deliverable</option>
                <option value="monthly_checkpoint">Monthly Checkpoint</option>
                <option value="commission_claim">Commission Claim</option>
              </select>
              <input type="number" value={wfHours} onChange={(e) => setWfHours(e.target.value)} placeholder="Escalation Hours" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <NexaButton type="submit" disabled={saving}>Add Workflow</NexaButton>
            </form>
            {data.approvalWorkflows.map((w: any) => (
              <div key={w.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold">{w.entity_type} • Escalate after {w.escalation_hours}h</span>
                <button onClick={() => deleteConfig("approval_workflow", w.id)} className="text-rose-600 font-semibold">Delete</button>
              </div>
            ))}
          </div>
        )}

        {tab === "notifications" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createConfig({ kind: "notification_rule", eventKey: nrEvent, leadTimeHours: Number(nrHours || 24) });
                }}
                className="flex flex-wrap gap-2"
              >
                <select value={nrEvent} onChange={(e) => setNrEvent(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                  <option value="deadline_approaching">deadline_approaching</option>
                  <option value="deliverable_overdue">deliverable_overdue</option>
                  <option value="deliverable_submitted">deliverable_submitted</option>
                  <option value="checkpoint_due">checkpoint_due</option>
                </select>
                <input type="number" value={nrHours} onChange={(e) => setNrHours(e.target.value)} placeholder="Lead hours" className="px-3 py-2 rounded-xl border border-slate-200 text-xs w-28" />
                <NexaButton type="submit" disabled={saving}>Add Rule</NexaButton>
              </form>
              <NexaButton variant="outline" onClick={runCronNow}>Run Automations Now</NexaButton>
            </div>
            {cronResult && <p className="text-xs font-semibold text-indigo-700">{cronResult}</p>}
            {data.notificationRules.map((r: any) => (
              <div key={r.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold">{r.event_key} (Lead: {r.lead_time_hours}h)</span>
                <button onClick={() => deleteConfig("notification_rule", r.id)} className="text-rose-600 font-semibold">Delete</button>
              </div>
            ))}
            {(data.notificationDispatches || []).length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-slate-800">Recent Dispatches</p>
                {data.notificationDispatches.slice(0, 10).map((d: any) => (
                  <div key={d.id} className="p-2 rounded-lg bg-slate-50 text-xs flex items-center justify-between">
                    <span><strong>{d.title}</strong> — {d.message}</span>
                    <NexaBadge variant="neutral">{d.status}</NexaBadge>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "audit" && (
          <div className="space-y-3">
            <input
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter audit logs by entity, action, role, or reason..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            {filteredLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No audit events match your filter.</p>
            ) : (
              filteredLogs.map((a: any) => (
                <div key={a.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800">
                      {a.entity_type} • {a.action} ({a.actor_role})
                    </span>
                    {a.reason && <p className="text-[11px] text-slate-500">Reason: {a.reason}</p>}
                  </div>
                  <NexaBadge variant="neutral">{String(a.created_at).slice(0, 10)}</NexaBadge>
                </div>
              ))
            )}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
