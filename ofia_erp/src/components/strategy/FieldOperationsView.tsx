"use client";

import React, { useEffect, useState } from "react";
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

export function FieldOperationsView({ portalScope }: { portalScope: PortalScope }) {
  const [tab, setTab] = useState<"directory" | "school" | "storefront" | "territories" | "commissions">("directory");
  const [data, setData] = useState<any>({ agents: [], territories: [], visits: [], activations: [], rules: [], claims: [] });
  const [staff, setStaff] = useState<StrategyStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  // Agent form
  const [agentName, setAgentName] = useState("");
  const [agentPhone, setAgentPhone] = useState("");
  const [agentEmail, setAgentEmail] = useState("");
  const [agentType, setAgentType] = useState<"nysc_school" | "ofia_storefront">("nysc_school");
  const [agentTerritoryId, setAgentTerritoryId] = useState("");

  // Territory form
  const [terrCode, setTerrCode] = useState("");
  const [terrName, setTerrName] = useState("");
  const [terrState, setTerrState] = useState("");
  const [terrLga, setTerrLga] = useState("");
  const [terrSupId, setTerrSupId] = useState("");

  // Visit & Activation forms
  const [visitAgentId, setVisitAgentId] = useState("");
  const [visitProspect, setVisitProspect] = useState("");
  const [visitLocation, setVisitLocation] = useState("");
  const [actAgentId, setActAgentId] = useState("");
  const [actAccountId, setActAccountId] = useState("");
  const [actAccountName, setActAccountName] = useState("");
  const [actProductLine, setActProductLine] = useState("results_pro");
  const [actAmount, setActAmount] = useState("");

  // Rule & Claim forms
  const [ruleName, setRuleName] = useState("");
  const [ruleRate, setRuleRate] = useState("");
  const [ruleLine, setRuleLine] = useState("results_pro");
  const [claimActivationId, setClaimActivationId] = useState("");
  const [claimRuleId, setClaimRuleId] = useState("");
  const [claimAmount, setClaimAmount] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [res, dir] = await Promise.all([
        strategyFetch("/api/erp/strategy/field-ops"),
        fetchStrategyDirectory(),
      ]);
      const j = await res.json();
      if (j.success) setData(j);
      setStaff(dir.staff);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const postFieldOps = async (payload: any, reset?: () => void) => {
    setSaving(true);
    setMsg("");
    try {
      const res = await strategyFetch("/api/erp/strategy/field-ops", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to save");
      if (reset) reset();
      await load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const patchFieldOps = async (payload: any) => {
    setMsg("");
    const res = await strategyFetch("/api/erp/strategy/field-ops", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    const j = await res.json();
    if (!res.ok) setMsg(j.error || "Update failed");
    await load();
  };

  const deleteFieldOps = async (kind: "rule" | "territory", id: string) => {
    await strategyFetch(`/api/erp/strategy/field-ops?kind=${kind}&id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  };

  const visibleAgents =
    tab === "school"
      ? data.agents.filter((a: any) => a.agent_type === "nysc_school")
      : tab === "storefront"
      ? data.agents.filter((a: any) => a.agent_type === "ofia_storefront")
      : data.agents;

  const verifiedActivations = (data.activations || []).filter((a: any) => a.activation_verified && a.payment_verified);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "directory", label: "Agent Directory" },
          { id: "school", label: "School Acquisition Agents" },
          { id: "storefront", label: "Ofia Storefront Agents" },
          { id: "territories", label: "Territories & Assignments" },
          { id: "commissions", label: "Agent Commissions" },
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

      <NexaCard className="p-5 space-y-5">
        <p className="text-[11px] text-slate-500">
          Field Operations is strictly separate from salaried employee scoring ({portalScope} view). Single-agent attribution & verified activation/payment gates enforced.
        </p>

        {loading ? (
          <p className="text-xs text-slate-500">Loading Field Operations...</p>
        ) : tab === "directory" || tab === "school" || tab === "storefront" ? (
          <div className="space-y-6">
            {/* Onboard Agent Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!agentName.trim()) return;
                postFieldOps(
                  {
                    kind: "agent",
                    fullName: agentName.trim(),
                    phone: agentPhone.trim(),
                    email: agentEmail.trim(),
                    agentType: tab === "school" ? "nysc_school" : tab === "storefront" ? "ofia_storefront" : agentType,
                    territoryId: agentTerritoryId,
                  },
                  () => {
                    setAgentName("");
                    setAgentPhone("");
                    setAgentEmail("");
                  }
                );
              }}
              className="grid grid-cols-1 md:grid-cols-6 gap-2.5 pb-4 border-b border-slate-200"
            >
              <input value={agentName} onChange={(e) => setAgentName(e.target.value)} placeholder="Agent Full Name" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input value={agentPhone} onChange={(e) => setAgentPhone(e.target.value)} placeholder="Phone" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input value={agentEmail} onChange={(e) => setAgentEmail(e.target.value)} placeholder="Email" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <select value={agentType} onChange={(e) => setAgentType(e.target.value as any)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="nysc_school">NYSC School Agent</option>
                <option value="ofia_storefront">Ofia Storefront Agent</option>
              </select>
              <select value={agentTerritoryId} onChange={(e) => setAgentTerritoryId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="">Territory (Optional)</option>
                {data.territories.map((t: any) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <NexaButton type="submit" disabled={saving}>Onboard Agent</NexaButton>
            </form>

            {/* Agents Table */}
            {visibleAgents.length === 0 ? (
              <p className="text-xs text-slate-500">No field agents registered in this category yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2 pr-4">Agent</th>
                      <th className="py-2 pr-4">Type</th>
                      <th className="py-2 pr-4">Contact</th>
                      <th className="py-2 pr-4">Visits</th>
                      <th className="py-2 pr-4">Verified Activations</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleAgents.map((a: any) => {
                      const vCount = data.visits.filter((v: any) => v.agent_id === a.id).length;
                      const aCount = verifiedActivations.filter((act: any) => act.agent_id === a.id).length;
                      return (
                        <tr key={a.id} className="border-b border-slate-100">
                          <td className="py-2.5 pr-4 font-bold text-slate-900">{a.full_name}</td>
                          <td className="py-2.5 pr-4"><NexaBadge variant="neutral">{a.agent_type}</NexaBadge></td>
                          <td className="py-2.5 pr-4 text-slate-600">{a.phone || a.email || "—"}</td>
                          <td className="py-2.5 pr-4">{vCount}</td>
                          <td className="py-2.5 pr-4 font-semibold text-emerald-700">{aCount}</td>
                          <td className="py-2.5"><NexaBadge variant="success">{a.onboarding_status}</NexaBadge></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Log Visit & Record Activation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-slate-200">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!visitAgentId || !visitProspect.trim()) return;
                  postFieldOps(
                    { kind: "visit", agentId: visitAgentId, prospectName: visitProspect.trim(), location: visitLocation.trim(), outcome: "visited" },
                    () => {
                      setVisitProspect("");
                      setVisitLocation("");
                    }
                  );
                }}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs"
              >
                <p className="font-bold text-slate-800">Log School / Storefront Visit ({data.visits.length})</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select value={visitAgentId} onChange={(e) => setVisitAgentId(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white">
                    <option value="">Select Agent</option>
                    {data.agents.map((a: any) => (
                      <option key={a.id} value={a.id}>{a.full_name}</option>
                    ))}
                  </select>
                  <input value={visitProspect} onChange={(e) => setVisitProspect(e.target.value)} placeholder="School / Business Name" className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white" />
                  <input value={visitLocation} onChange={(e) => setVisitLocation(e.target.value)} placeholder="Location / LGA" className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white" />
                </div>
                <NexaButton type="submit" disabled={saving}>Record Visit</NexaButton>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!actAgentId || !actAccountId.trim()) return;
                  postFieldOps(
                    {
                      kind: "activation",
                      agentId: actAgentId,
                      attributedAccountId: actAccountId.trim(),
                      attributedAccountName: actAccountName.trim() || actAccountId.trim(),
                      productLine: actProductLine,
                      subscriptionAmount: Number(actAmount || 0),
                      activationVerified: false,
                      paymentVerified: false,
                    },
                    () => {
                      setActAccountId("");
                      setActAccountName("");
                      setActAmount("");
                    }
                  );
                }}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs"
              >
                <p className="font-bold text-slate-800">Record Customer Activation ({data.activations.length})</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select value={actAgentId} onChange={(e) => setActAgentId(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white">
                    <option value="">Agent</option>
                    {data.agents.map((a: any) => (
                      <option key={a.id} value={a.id}>{a.full_name}</option>
                    ))}
                  </select>
                  <input value={actAccountId} onChange={(e) => setActAccountId(e.target.value)} placeholder="Account / Organization ID" className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white" />
                  <input value={actAccountName} onChange={(e) => setActAccountName(e.target.value)} placeholder="School / Shop Name" className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white" />
                  <input type="number" value={actAmount} onChange={(e) => setActAmount(e.target.value)} placeholder="Amount ₦" className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white" />
                </div>
                <div className="flex items-center gap-2">
                  <select value={actProductLine} onChange={(e) => setActProductLine(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white">
                    <option value="results_pro">Results Pro</option>
                    <option value="ofia">Ofia Storefront</option>
                  </select>
                  <NexaButton type="submit" disabled={saving}>Register Attribution</NexaButton>
                </div>
              </form>
            </div>

            {data.activations.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-800">Recorded Activations</p>
                {data.activations.map((act: any) => (
                  <div key={act.id} className="p-2.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      <strong>{act.attributed_account_name || act.attributed_account_id}</strong> ({act.product_line}) • {formatStrategyCurrency(act.subscription_amount)}
                    </span>
                    <div className="flex items-center gap-2">
                      <NexaBadge variant={act.activation_verified && act.payment_verified ? "success" : "warning"}>
                        {act.activation_verified && act.payment_verified ? "Verified & Paid" : "Pending Verification"}
                      </NexaBadge>
                      {(!act.activation_verified || !act.payment_verified) && (
                        <NexaButton onClick={() => patchFieldOps({ kind: "activation", id: act.id, activationVerified: true, paymentVerified: true })}>
                          Verify Activation & Payment
                        </NexaButton>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : tab === "territories" ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!terrName.trim()) return;
                postFieldOps(
                  { kind: "territory", code: terrCode.trim() || undefined, name: terrName.trim(), regionState: terrState.trim(), lga: terrLga.trim(), assignedSupervisorId: terrSupId },
                  () => {
                    setTerrCode("");
                    setTerrName("");
                    setTerrState("");
                    setTerrLga("");
                  }
                );
              }}
              className="grid grid-cols-1 md:grid-cols-6 gap-2.5 pb-4 border-b border-slate-200"
            >
              <input value={terrCode} onChange={(e) => setTerrCode(e.target.value)} placeholder="Code (e.g. LAG-IKJ)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input value={terrName} onChange={(e) => setTerrName(e.target.value)} placeholder="Territory Name" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input value={terrState} onChange={(e) => setTerrState(e.target.value)} placeholder="State" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input value={terrLga} onChange={(e) => setTerrLga(e.target.value)} placeholder="LGA" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <select value={terrSupId} onChange={(e) => setTerrSupId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="">Supervisor</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <NexaButton type="submit" disabled={saving}>Add Territory</NexaButton>
            </form>
            {data.territories.length === 0 ? (
              <p className="text-xs text-slate-500">No territories configured yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {data.territories.map((t: any) => (
                  <div key={t.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-slate-900">{t.name} ({t.code})</p>
                      <p className="text-slate-500">{t.region_state} {t.lga ? `• ${t.lga}` : ""}</p>
                    </div>
                    {portalScope === "gm" && (
                      <button onClick={() => deleteFieldOps("territory", t.id)} className="text-rose-600 hover:underline font-semibold">Delete</button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Commission Rules */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!ruleName.trim()) return;
                postFieldOps(
                  { kind: "rule", name: ruleName.trim(), productLine: ruleLine, rateValue: Number(ruleRate || 0) },
                  () => {
                    setRuleName("");
                    setRuleRate("");
                  }
                );
              }}
              className="grid grid-cols-1 md:grid-cols-4 gap-2.5 pb-4 border-b border-slate-200"
            >
              <input value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder="Commission rule name" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <select value={ruleLine} onChange={(e) => setRuleLine(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="results_pro">Results Pro</option>
                <option value="ofia">Ofia Storefront</option>
              </select>
              <input type="number" value={ruleRate} onChange={(e) => setRuleRate(e.target.value)} placeholder="Flat Commission ₦" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <NexaButton type="submit" disabled={saving}>Add Commission Rule</NexaButton>
            </form>

            {data.rules.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {data.rules.map((r: any) => (
                  <div key={r.id} className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center gap-2">
                    <span className="font-semibold">{r.name}: {formatStrategyCurrency(r.rate_value)}</span>
                    <button onClick={() => deleteFieldOps("rule", r.id)} className="text-rose-600 font-bold">×</button>
                  </div>
                ))}
              </div>
            )}

            {/* Submit Commission Claim */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!claimActivationId) return;
                postFieldOps(
                  { kind: "claim", activationId: claimActivationId, ruleId: claimRuleId, claimAmount: Number(claimAmount || 0) },
                  () => {
                    setClaimActivationId("");
                    setClaimAmount("");
                  }
                );
              }}
              className="grid grid-cols-1 md:grid-cols-4 gap-2.5 pb-4 border-b border-slate-200"
            >
              <select value={claimActivationId} onChange={(e) => setClaimActivationId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="">Select Verified Activation</option>
                {verifiedActivations.map((a: any) => (
                  <option key={a.id} value={a.id}>{a.attributed_account_name || a.attributed_account_id}</option>
                ))}
              </select>
              <select value={claimRuleId} onChange={(e) => setClaimRuleId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="">Commission Rule (Optional)</option>
                {data.rules.map((r: any) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
              <input type="number" value={claimAmount} onChange={(e) => setClaimAmount(e.target.value)} placeholder="Claim Amount ₦" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <NexaButton type="submit" disabled={saving}>Submit Commission Claim</NexaButton>
            </form>

            {data.claims.length === 0 ? (
              <p className="text-xs text-slate-500">No commission claims submitted yet.</p>
            ) : (
              <div className="space-y-2">
                {data.claims.map((c: any) => (
                  <div key={c.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-800">Claim {c.id} • {formatStrategyCurrency(c.claim_amount)}</span>
                      {c.accounting_bill_id && <span className="text-slate-500 ml-2">(AP Ref: {c.accounting_bill_id})</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <NexaBadge variant={c.status === "paid" || c.status === "gm_approved" ? "success" : "warning"}>{c.status}</NexaBadge>
                      {c.status === "submitted" && (
                        <NexaButton variant="outline" onClick={() => patchFieldOps({ kind: "claim", id: c.id, status: "supervisor_approved" })}>
                          Supervisor Approve
                        </NexaButton>
                      )}
                      {c.status === "supervisor_approved" && (portalScope === "gm" || portalScope === "md") && (
                        <NexaButton onClick={() => patchFieldOps({ kind: "claim", id: c.id, status: "gm_approved" })}>
                          GM Approve & Queue AP
                        </NexaButton>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
