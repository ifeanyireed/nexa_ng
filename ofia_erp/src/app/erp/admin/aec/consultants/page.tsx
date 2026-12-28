"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, formatNgn, type AecProject } from "@/lib/aec-client";
import { CheckCircle2, Plus, Send } from "lucide-react";

export default function AecConsultantsPage() {
  const [projects, setProjects] = useState<AecProject[]>([]);
  const [subconsultants, setSubconsultants] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [firmName, setFirmName] = useState("");
  const [discipline, setDiscipline] = useState("structural");
  const [agreedFee, setAgreedFee] = useState("");
  const [billSubId, setBillSubId] = useState("");
  const [milestoneLabel, setMilestoneLabel] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [pRes, cRes] = await Promise.all([
      aecFetch("/api/erp/aec/projects"),
      aecFetch("/api/erp/aec/consultants"),
    ]);
    const [pJson, cJson] = await Promise.all([pRes.json(), cRes.json()]);
    if (pJson.success) {
      setProjects(pJson.projects || []);
      if (!projectId && pJson.projects?.[0]?.id) setProjectId(pJson.projects[0].id);
    }
    if (cJson.success) {
      setSubconsultants(cJson.subconsultants || []);
      if (!billSubId && cJson.subconsultants?.[0]?.id) setBillSubId(cJson.subconsultants[0].id);
      setBills(cJson.bills || []);
    }
  }, [projectId, billSubId]);

  useEffect(() => {
    load();
  }, [load]);

  const addSubconsultant = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await aecFetch("/api/erp/aec/consultants", {
      method: "POST",
      body: JSON.stringify({ projectId, firmName, discipline, agreedFee: Number(agreedFee || 0) }),
    });
    const json = await res.json();
    if (json.success) {
      setFirmName("");
      setAgreedFee("");
      setMsg("Sub-consultant added.");
      await load();
    }
  };

  const addBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await aecFetch("/api/erp/aec/consultants", {
      method: "POST",
      body: JSON.stringify({
        kind: "bill",
        projectId,
        subconsultantId: billSubId,
        milestoneLabel,
        amount: Number(billAmount || 0),
      }),
    });
    const json = await res.json();
    if (json.success) {
      setMilestoneLabel("");
      setBillAmount("");
      setMsg("Sub-consultant bill logged.");
      await load();
    }
  };

  const handleBillAction = async (billId: string, action: "verify_deliverable" | "sync_ap") => {
    setMsg(null);
    const res = await aecFetch("/api/erp/aec/consultants", {
      method: "PATCH",
      body: JSON.stringify({ billId, action }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setMsg(action === "verify_deliverable" ? "Deliverable verified." : "Synced to Accounting AP.");
      await load();
    } else {
      setMsg(json.error || "Action blocked.");
    }
  };

  return (
    <ErpAdminShell activeModule="aec" title="Sub-Consultants & Consortium Coordination">
      <div className="space-y-6">
        {msg && <NexaCard className="p-4 bg-[#0D9488]/10 border-[#0D9488]/30 text-sm font-semibold">{msg}</NexaCard>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <NexaCard className="p-5 space-y-4">
            <h2 className="text-base font-bold">Onboard Sub-Consultant</h2>
            <form onSubmit={addSubconsultant} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm">
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
              </select>
              <select value={discipline} onChange={(e) => setDiscipline(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm">
                <option value="structural">Structural</option>
                <option value="mep">MEP Services</option>
                <option value="qs">Quantity Surveying</option>
                <option value="geotech">Geotechnical</option>
              </select>
              <input required value={firmName} onChange={(e) => setFirmName(e.target.value)} placeholder="Consultant Firm Name" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <input required type="number" value={agreedFee} onChange={(e) => setAgreedFee(e.target.value)} placeholder="Agreed Fee (NGN)" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <NexaButton type="submit" variant="primary" size="sm" className="sm:col-span-2">
                <Plus className="w-4 h-4 mr-1" /> Add Sub-Consultant
              </NexaButton>
            </form>
            <div className="space-y-2">
              {subconsultants.map((s) => (
                <div key={s.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex justify-between text-xs">
                  <div>
                    <span className="font-bold">{s.firm_name}</span> · <span className="capitalize">{s.discipline}</span>
                  </div>
                  <span className="font-bold text-[#0D9488]">{formatNgn(Number(s.agreed_fee || 0))}</span>
                </div>
              ))}
            </div>
          </NexaCard>

          <NexaCard className="p-5 space-y-4">
            <h2 className="text-base font-bold">Deliverable-Gated Sub-Consultant Bills</h2>
            <form onSubmit={addBill} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select value={billSubId} onChange={(e) => setBillSubId(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm">
                {subconsultants.map((s) => <option key={s.id} value={s.id}>{s.firm_name}</option>)}
              </select>
              <input required type="number" value={billAmount} onChange={(e) => setBillAmount(e.target.value)} placeholder="Bill Amount (NGN)" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <input required value={milestoneLabel} onChange={(e) => setMilestoneLabel(e.target.value)} placeholder="Deliverable Milestone" className="sm:col-span-2 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <NexaButton type="submit" variant="secondary" size="sm" className="sm:col-span-2">
                Log Sub-Consultant Bill
              </NexaButton>
            </form>
            <div className="space-y-2">
              {bills.map((b) => (
                <div key={b.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold">{b.firm_name}</span> · {b.milestone_label} · {formatNgn(Number(b.amount || 0))}
                  </div>
                  <div className="flex items-center gap-2">
                    <NexaBadge variant={b.status === "synced_ap" ? "success" : "neutral"}>{b.status}</NexaBadge>
                    {!b.deliverable_verified && (
                      <NexaButton variant="secondary" size="sm" onClick={() => handleBillAction(b.id, "verify_deliverable")}>
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Verify
                      </NexaButton>
                    )}
                    {!b.accounting_bill_id && (
                      <NexaButton variant="primary" size="sm" onClick={() => handleBillAction(b.id, "sync_ap")}>
                        <Send className="w-3.5 h-3.5 mr-1" /> Push AP
                      </NexaButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </NexaCard>
        </div>
      </div>
    </ErpAdminShell>
  );
}
