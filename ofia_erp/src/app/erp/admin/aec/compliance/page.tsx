"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, type AecProject } from "@/lib/aec-client";
import { Plus, ShieldCheck } from "lucide-react";

export default function AecCompliancePage() {
  const [projects, setProjects] = useState<AecProject[]>([]);
  const [permits, setPermits] = useState<any[]>([]);
  const [licenses, setLicenses] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [authorityName, setAuthorityName] = useState("LASPPPA");
  const [permitType, setPermitType] = useState("Building Plan Approval");
  const [refNo, setRefNo] = useState("");
  const [bodyName, setBodyName] = useState("ARCON");
  const [licenseNo, setLicenseNo] = useState("");
  const [sealCode, setSealCode] = useState("");
  const [expiryDate, setExpiryDate] = useState("");

  const load = useCallback(async () => {
    const [pRes, cRes] = await Promise.all([
      aecFetch("/api/erp/aec/projects"),
      aecFetch("/api/erp/aec/compliance"),
    ]);
    const [pJson, cJson] = await Promise.all([pRes.json(), cRes.json()]);
    if (pJson.success) {
      setProjects(pJson.projects || []);
      if (!projectId && pJson.projects?.[0]?.id) setProjectId(pJson.projects[0].id);
    }
    if (cJson.success) {
      setPermits(cJson.permits || []);
      setLicenses(cJson.licenses || []);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const addPermit = async (e: React.FormEvent) => {
    e.preventDefault();
    await aecFetch("/api/erp/aec/compliance", {
      method: "POST",
      body: JSON.stringify({ projectId, authorityName, permitType, refNo }),
    });
    setRefNo("");
    await load();
  };

  const addLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    await aecFetch("/api/erp/aec/compliance", {
      method: "POST",
      body: JSON.stringify({
        kind: "license",
        bodyName,
        licenseOrPolicyNo: licenseNo,
        sealCode,
        expiryDate: expiryDate || null,
      }),
    });
    setLicenseNo("");
    setSealCode("");
    await load();
  };

  return (
    <ErpAdminShell activeModule="aec" title="Statutory Permits & Practice Compliance">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <NexaCard className="p-5 space-y-4">
          <h2 className="text-base font-bold">Project Statutory Approvals (LASPPPA / LASBCA / FCDA)</h2>
          <form onSubmit={addPermit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm">
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
            </select>
            <input required value={authorityName} onChange={(e) => setAuthorityName(e.target.value)} placeholder="Authority (LASPPPA, FCDA...)" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
            <input required value={permitType} onChange={(e) => setPermitType(e.target.value)} placeholder="Permit Type" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
            <input value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="Reference No." className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
            <NexaButton type="submit" variant="primary" size="sm" className="sm:col-span-2">
              <Plus className="w-4 h-4 mr-1" /> Register Permit
            </NexaButton>
          </form>
          <div className="space-y-2">
            {permits.map((pm) => (
              <div key={pm.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold">{pm.authority_name}</span> · {pm.permit_type}
                  <p className="text-[var(--nexa-text-muted)]">{pm.project_code} · Ref: {pm.ref_no || "Pending"}</p>
                </div>
                <NexaBadge variant={pm.status === "approved" ? "success" : "warning"}>{pm.status}</NexaBadge>
              </div>
            ))}
          </div>
        </NexaCard>

        <NexaCard className="p-5 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" /> ARCON / COREN / NSE / NIQS &amp; PII Register
          </h2>
          <form onSubmit={addLicense} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select value={bodyName} onChange={(e) => setBodyName(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm">
              <option value="ARCON">ARCON (Architecture)</option>
              <option value="COREN">COREN (Engineering)</option>
              <option value="NSE">NSE (Nigerian Society of Engineers)</option>
              <option value="NIQS">NIQS (Quantity Surveyors)</option>
              <option value="PII">Professional Indemnity Insurance (PII)</option>
            </select>
            <input required value={licenseNo} onChange={(e) => setLicenseNo(e.target.value)} placeholder="License / Policy No." className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
            <input value={sealCode} onChange={(e) => setSealCode(e.target.value)} placeholder="Seal / Stamp Code" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
            <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
            <NexaButton type="submit" variant="secondary" size="sm" className="sm:col-span-2">
              <Plus className="w-4 h-4 mr-1" /> Add License / PII
            </NexaButton>
          </form>
          <div className="space-y-2">
            {licenses.map((l) => (
              <div key={l.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold">{l.body_name}</span> · {l.license_or_policy_no}
                  <p className="text-[var(--nexa-text-muted)]">
                    Seal: {l.seal_code || "—"} · Expires: {l.expiry_date ? String(l.expiry_date).slice(0, 10) : "N/A"}
                  </p>
                </div>
                <NexaBadge variant={l.status === "active" ? "success" : "warning"}>{l.status}</NexaBadge>
              </div>
            ))}
          </div>
        </NexaCard>
      </div>
    </ErpAdminShell>
  );
}
