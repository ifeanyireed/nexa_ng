"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, formatNgn, type AecProject } from "@/lib/aec-client";
import { exportIpcCertificatePdf } from "@/lib/aec-pdf";
import { CheckCircle2, Download, Plus, ShieldCheck } from "lucide-react";

export default function AecIpcsPage() {
  const [projects, setProjects] = useState<AecProject[]>([]);
  const [ipcs, setIpcs] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [contractorName, setContractorName] = useState("");
  const [grossValuation, setGrossValuation] = useState("");
  const [previousCertified, setPreviousCertified] = useState("0");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [pRes, iRes] = await Promise.all([
      aecFetch("/api/erp/aec/projects"),
      aecFetch("/api/erp/aec/ipcs"),
    ]);
    const [pJson, iJson] = await Promise.all([pRes.json(), iRes.json()]);
    if (pJson.success) {
      setProjects(pJson.projects || []);
      if (!projectId && pJson.projects?.[0]?.id) setProjectId(pJson.projects[0].id);
    }
    if (iJson.success) setIpcs(iJson.ipcs || []);
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const submitValuation = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await aecFetch("/api/erp/aec/ipcs", {
      method: "POST",
      body: JSON.stringify({
        projectId,
        contractorName,
        grossValuation: Number(grossValuation || 0),
        previousCertified: Number(previousCertified || 0),
      }),
    });
    const json = await res.json();
    if (json.success) {
      setContractorName("");
      setGrossValuation("");
      setMsg("Contractor valuation submitted for QS verification.");
      await load();
    } else {
      setMsg(json.error || "Failed to submit valuation.");
    }
  };

  const transitionIpc = async (id: string, status: string) => {
    setMsg(null);
    const res = await aecFetch("/api/erp/aec/ipcs", {
      method: "PATCH",
      body: JSON.stringify({ id, status }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setMsg(`IPC updated to ${status.toUpperCase()}.`);
      await load();
    } else {
      setMsg(json.error || "Transition blocked.");
    }
  };

  return (
    <ErpAdminShell activeModule="aec" title="Contractor Valuations & Interim Payment Certificates (IPCs)">
      <div className="space-y-6">
        {msg && <NexaCard className="p-4 bg-[#0D9488]/10 border-[#0D9488]/30 text-sm font-semibold">{msg}</NexaCard>}

        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-3">Log Contractor Valuation</h2>
          <form onSubmit={submitValuation} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm">
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.title}</option>)}
            </select>
            <input required value={contractorName} onChange={(e) => setContractorName(e.target.value)} placeholder="Main Contractor Name" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
            <input required type="number" value={grossValuation} onChange={(e) => setGrossValuation(e.target.value)} placeholder="Gross Cumulative Valuation (NGN)" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
            <div className="flex gap-2">
              <input type="number" value={previousCertified} onChange={(e) => setPreviousCertified(e.target.value)} placeholder="Prev Certified" className="w-32 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <NexaButton type="submit" variant="primary" size="sm"><Plus className="w-4 h-4 mr-1" /> Submit</NexaButton>
            </div>
          </form>
        </NexaCard>

        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-4">IPC Certification Workbench</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--nexa-border)] text-left text-xs uppercase text-[var(--nexa-text-muted)]">
                  <th className="py-2 pr-3">IPC #</th>
                  <th className="py-2 pr-3">Contractor</th>
                  <th className="py-2 pr-3">Gross</th>
                  <th className="py-2 pr-3">Retention</th>
                  <th className="py-2 pr-3">Net Payable</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Workflow</th>
                </tr>
              </thead>
              <tbody>
                {ipcs.map((i) => (
                  <tr key={i.id} className="border-b border-[var(--nexa-border)]/50">
                    <td className="py-2.5 pr-3 font-mono text-xs font-bold">{i.ipcNumber}</td>
                    <td className="py-2.5 pr-3 font-semibold">{i.contractorName}</td>
                    <td className="py-2.5 pr-3">{formatNgn(i.grossValuation)}</td>
                    <td className="py-2.5 pr-3 text-rose-600">-{formatNgn(i.retentionDeducted)}</td>
                    <td className="py-2.5 pr-3 font-bold text-[#0D9488]">{formatNgn(i.netPayable)}</td>
                    <td className="py-2.5 pr-3">
                      <NexaBadge variant={i.status === "certified" || i.status === "paid" ? "success" : "warning"}>
                        {i.status}
                      </NexaBadge>
                    </td>
                    <td className="py-2.5 flex items-center gap-2">
                      {i.status === "submitted" && (
                        <NexaButton variant="secondary" size="sm" onClick={() => transitionIpc(i.id, "qs_verified")}>
                          <ShieldCheck className="w-3.5 h-3.5 mr-1" /> QS Verify
                        </NexaButton>
                      )}
                      {i.status === "qs_verified" && (
                        <NexaButton variant="primary" size="sm" onClick={() => transitionIpc(i.id, "certified")}>
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Certify IPC
                        </NexaButton>
                      )}
                      <NexaButton
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          exportIpcCertificatePdf({
                            ipcNumber: i.ipcNumber,
                            projectCode: i.projectCode || "AEC",
                            projectTitle: i.projectTitle || "",
                            contractorName: i.contractorName,
                            grossValuation: i.grossValuation,
                            previousCertified: i.previousCertified,
                            retentionDeducted: i.retentionDeducted,
                            advanceRecovery: i.advanceRecovery,
                            vatAmount: i.vatAmount,
                            whtAmount: i.whtAmount,
                            netPayable: i.netPayable,
                            qsVerifiedBy: i.qsVerifiedBy,
                            principalCertifiedBy: i.principalCertifiedBy,
                            status: i.status,
                          })
                        }
                      >
                        <Download className="w-3.5 h-3.5" />
                      </NexaButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </NexaCard>
      </div>
    </ErpAdminShell>
  );
}
