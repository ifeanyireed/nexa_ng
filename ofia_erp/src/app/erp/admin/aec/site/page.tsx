"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, type AecProject } from "@/lib/aec-client";
import { exportSiteReportPdf } from "@/lib/aec-pdf";
import { Download, Plus } from "lucide-react";

export default function AecSitePage() {
  const [tab, setTab] = useState<"reports" | "rfis" | "submittals" | "instructions" | "snags">("reports");
  const [projects, setProjects] = useState<AecProject[]>([]);
  const [projectId, setProjectId] = useState("");
  const [reports, setReports] = useState<any[]>([]);
  const [rfis, setRfis] = useState<any[]>([]);
  const [submittals, setSubmittals] = useState<any[]>([]);
  const [instructions, setInstructions] = useState<any[]>([]);
  const [snags, setSnags] = useState<any[]>([]);

  const [summary, setSummary] = useState("");
  const [workforce, setWorkforce] = useState("24");
  const [rfiSubject, setRfiSubject] = useState("");
  const [rfiQuestion, setRfiQuestion] = useState("");
  const [subTitle, setSubTitle] = useState("");
  const [instSubject, setInstSubject] = useState("");
  const [snagLocation, setSnagLocation] = useState("");
  const [snagDesc, setSnagDesc] = useState("");

  const load = useCallback(async () => {
    const [p, sr, rf, sb, ins, sng] = await Promise.all([
      aecFetch("/api/erp/aec/projects").then((r) => r.json()),
      aecFetch("/api/erp/aec/site-reports").then((r) => r.json()),
      aecFetch("/api/erp/aec/rfis").then((r) => r.json()),
      aecFetch("/api/erp/aec/submittals").then((r) => r.json()),
      aecFetch("/api/erp/aec/instructions").then((r) => r.json()),
      aecFetch("/api/erp/aec/snags").then((r) => r.json()),
    ]);
    if (p.success) {
      setProjects(p.projects || []);
      if (!projectId && p.projects?.[0]?.id) setProjectId(p.projects[0].id);
    }
    if (sr.success) setReports(sr.reports || []);
    if (rf.success) setRfis(rf.rfis || []);
    if (sb.success) setSubmittals(sb.submittals || []);
    if (ins.success) setInstructions(ins.instructions || []);
    if (sng.success) setSnags(sng.snags || []);
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    await aecFetch("/api/erp/aec/site-reports", {
      method: "POST",
      body: JSON.stringify({ projectId, summary, workforceCount: Number(workforce || 0) }),
    });
    setSummary("");
    await load();
  };

  const submitRfi = async (e: React.FormEvent) => {
    e.preventDefault();
    await aecFetch("/api/erp/aec/rfis", {
      method: "POST",
      body: JSON.stringify({ projectId, subject: rfiSubject, question: rfiQuestion }),
    });
    setRfiSubject("");
    setRfiQuestion("");
    await load();
  };

  const submitSubmittal = async (e: React.FormEvent) => {
    e.preventDefault();
    await aecFetch("/api/erp/aec/submittals", {
      method: "POST",
      body: JSON.stringify({ projectId, title: subTitle }),
    });
    setSubTitle("");
    await load();
  };

  const submitInstruction = async (e: React.FormEvent) => {
    e.preventDefault();
    await aecFetch("/api/erp/aec/instructions", {
      method: "POST",
      body: JSON.stringify({ projectId, subject: instSubject }),
    });
    setInstSubject("");
    await load();
  };

  const submitSnag = async (e: React.FormEvent) => {
    e.preventDefault();
    await aecFetch("/api/erp/aec/snags", {
      method: "POST",
      body: JSON.stringify({ projectId, location: snagLocation, description: snagDesc }),
    });
    setSnagLocation("");
    setSnagDesc("");
    await load();
  };

  return (
    <ErpAdminShell activeModule="aec" title="Site Supervision & Contract Administration">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          {(["reports", "rfis", "submittals", "instructions", "snags"] as const).map((t) => (
            <NexaButton key={t} variant={tab === t ? "primary" : "secondary"} size="sm" onClick={() => setTab(t)}>
              {t === "reports" ? "Site Reports" : t === "rfis" ? "RFIs" : t === "submittals" ? "Submittals" : t === "instructions" ? "AI / EI" : "Snag List"}
            </NexaButton>
          ))}
        </div>

        {tab === "reports" && (
          <NexaCard className="p-5 space-y-4">
            <form onSubmit={submitReport} className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm">
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
              </select>
              <input required value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Site inspection summary" className="md:col-span-2 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <div className="flex gap-2">
                <input type="number" value={workforce} onChange={(e) => setWorkforce(e.target.value)} placeholder="Headcount" className="w-24 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
                <NexaButton type="submit" variant="primary" size="sm"><Plus className="w-4 h-4 mr-1" /> Log</NexaButton>
              </div>
            </form>
            <div className="space-y-2">
              {reports.map((r) => (
                <div key={r.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#0D9488] mr-2">{r.report_no}</span>
                    <span className="font-semibold">{r.summary}</span> · {r.workforce_count} workers
                  </div>
                  <NexaButton
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      exportSiteReportPdf({
                        reportNo: r.report_no,
                        projectCode: r.project_code || "AEC",
                        projectTitle: r.project_title || "",
                        visitDate: String(r.visit_date || "").slice(0, 10),
                        weather: r.weather || "Clear",
                        workforceCount: Number(r.workforce_count || 0),
                        summary: r.summary,
                        observations: r.observations || "",
                        preparedBy: r.prepared_by || "Site Architect",
                      })
                    }
                  >
                    <Download className="w-3.5 h-3.5" />
                  </NexaButton>
                </div>
              ))}
            </div>
          </NexaCard>
        )}

        {tab === "rfis" && (
          <NexaCard className="p-5 space-y-4">
            <form onSubmit={submitRfi} className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm">
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
              </select>
              <input required value={rfiSubject} onChange={(e) => setRfiSubject(e.target.value)} placeholder="RFI Subject" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <input required value={rfiQuestion} onChange={(e) => setRfiQuestion(e.target.value)} placeholder="Technical query" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <NexaButton type="submit" variant="primary" size="sm">Log RFI</NexaButton>
            </form>
            <div className="space-y-2">
              {rfis.map((r) => (
                <div key={r.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#0D9488] mr-2">{r.rfi_no}</span>
                    <span className="font-semibold">{r.subject}</span> — {r.question}
                  </div>
                  <NexaBadge variant={r.status === "closed" || r.status === "answered" ? "success" : "warning"}>{r.status}</NexaBadge>
                </div>
              ))}
            </div>
          </NexaCard>
        )}

        {tab === "submittals" && (
          <NexaCard className="p-5 space-y-4">
            <form onSubmit={submitSubmittal} className="flex gap-3">
              <input required value={subTitle} onChange={(e) => setSubTitle(e.target.value)} placeholder="Submittal / Shop Drawing / Material Sample" className="flex-1 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <NexaButton type="submit" variant="primary" size="sm">Log Submittal</NexaButton>
            </form>
            <div className="space-y-2">
              {submittals.map((s) => (
                <div key={s.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#0D9488] mr-2">{s.submittal_no}</span>
                    <span className="font-semibold">{s.title}</span>
                  </div>
                  <NexaBadge variant={s.review_action === "approved" ? "success" : "neutral"}>{s.review_action}</NexaBadge>
                </div>
              ))}
            </div>
          </NexaCard>
        )}

        {tab === "instructions" && (
          <NexaCard className="p-5 space-y-4">
            <form onSubmit={submitInstruction} className="flex gap-3">
              <input required value={instSubject} onChange={(e) => setInstSubject(e.target.value)} placeholder="Architect's / Engineer's Instruction subject" className="flex-1 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <NexaButton type="submit" variant="primary" size="sm">Issue AI/EI</NexaButton>
            </form>
            <div className="space-y-2">
              {instructions.map((i) => (
                <div key={i.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#0D9488] mr-2">{i.instruction_no}</span>
                    <span className="font-semibold">{i.subject}</span>
                  </div>
                  <NexaBadge variant="brand">{i.status}</NexaBadge>
                </div>
              ))}
            </div>
          </NexaCard>
        )}

        {tab === "snags" && (
          <NexaCard className="p-5 space-y-4">
            <form onSubmit={submitSnag} className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input required value={snagLocation} onChange={(e) => setSnagLocation(e.target.value)} placeholder="Location (e.g. Level 3 Lobby)" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <input required value={snagDesc} onChange={(e) => setSnagDesc(e.target.value)} placeholder="Defect description" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
              <NexaButton type="submit" variant="primary" size="sm">Log Snag</NexaButton>
            </form>
            <div className="space-y-2">
              {snags.map((s) => (
                <div key={s.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#0D9488] mr-2">{s.snag_no}</span>
                    <span className="font-semibold">{s.location}</span> — {s.description}
                  </div>
                  <NexaBadge variant={s.status === "verified_closed" ? "success" : "warning"}>{s.status}</NexaBadge>
                </div>
              ))}
            </div>
          </NexaCard>
        )}
      </div>
    </ErpAdminShell>
  );
}
