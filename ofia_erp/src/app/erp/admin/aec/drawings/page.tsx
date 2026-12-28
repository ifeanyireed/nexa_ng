"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, type AecProject } from "@/lib/aec-client";
import { exportTransmittalPdf } from "@/lib/aec-pdf";
import { getClientTenantSlug } from "@/lib/accounting-client";
import { Plus, QrCode, Send, Download, CheckCircle2 } from "lucide-react";

export default function AecDrawingsPage() {
  const [projects, setProjects] = useState<AecProject[]>([]);
  const [drawings, setDrawings] = useState<any[]>([]);
  const [transmittals, setTransmittals] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [drawingNo, setDrawingNo] = useState("");
  const [title, setTitle] = useState("");
  const [discipline, setDiscipline] = useState("architecture");
  const [revCode, setRevCode] = useState("P01");
  const [fileUrl, setFileUrl] = useState("");

  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [purpose, setPurpose] = useState("for_approval");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [pRes, dRes, tRes] = await Promise.all([
      aecFetch("/api/erp/aec/projects"),
      aecFetch("/api/erp/aec/drawings"),
      aecFetch("/api/erp/aec/transmittals"),
    ]);
    const [pJson, dJson, tJson] = await Promise.all([pRes.json(), dRes.json(), tRes.json()]);
    if (pJson.success) {
      setProjects(pJson.projects || []);
      if (!projectId && pJson.projects?.[0]?.id) setProjectId(pJson.projects[0].id);
    }
    if (dJson.success) setDrawings(dJson.drawings || []);
    if (tJson.success) setTransmittals(tJson.transmittals || []);
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const addDrawing = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await aecFetch("/api/erp/aec/drawings", {
      method: "POST",
      body: JSON.stringify({ projectId, drawingNo, title, discipline, revCode, fileUrl }),
    });
    const json = await res.json();
    if (json.success) {
      setDrawingNo("");
      setTitle("");
      setFileUrl("");
      setMsg("Drawing added to register.");
      await load();
    } else {
      setMsg(json.error || "Failed to add drawing.");
    }
  };

  const issueAfc = async (id: string) => {
    await aecFetch("/api/erp/aec/drawings", {
      method: "PATCH",
      body: JSON.stringify({ id, status: "afc" }),
    });
    await load();
  };

  const sendTransmittal = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const projectDrawings = drawings.filter((d) => d.project_id === projectId);
    const res = await aecFetch("/api/erp/aec/transmittals", {
      method: "POST",
      body: JSON.stringify({
        projectId,
        recipientName,
        recipientEmail,
        purpose,
        drawingRevisionIds: projectDrawings.map((d) => d.id),
      }),
    });
    const json = await res.json();
    if (json.success) {
      setRecipientName("");
      setRecipientEmail("");
      setMsg(`Transmittal ${json.transmittal?.transmittal_no} issued & emailed.`);
      await load();
    }
  };

  const tenantSlug = getClientTenantSlug();

  return (
    <ErpAdminShell activeModule="aec" title="Drawing Register, Revisions & Transmittals">
      <div className="space-y-6">
        {msg && <NexaCard className="p-4 bg-[#0D9488]/10 border-[#0D9488]/30 text-sm font-semibold">{msg}</NexaCard>}

        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-3">Register Drawing / Sheet</h2>
          <form onSubmit={addDrawing} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.title}</option>
              ))}
            </select>
            <input
              required
              value={drawingNo}
              onChange={(e) => setDrawingNo(e.target.value)}
              placeholder="Drawing No. (e.g. ARC-GF-101)"
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            />
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Sheet Title (e.g. Ground Floor Plan)"
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            />
            <select
              value={discipline}
              onChange={(e) => setDiscipline(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            >
              <option value="architecture">Architecture</option>
              <option value="structural">Structural</option>
              <option value="mep">MEP</option>
              <option value="civil">Civil</option>
            </select>
            <input
              value={revCode}
              onChange={(e) => setRevCode(e.target.value)}
              placeholder="Rev (P01 / C01)"
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            />
            <input
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="Cloudinary PDF/DWG URL"
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            />
            <div className="md:col-span-3 flex justify-end">
              <NexaButton type="submit" variant="primary" size="sm">
                <Plus className="w-4 h-4 mr-1" /> Add to Drawing Register
              </NexaButton>
            </div>
          </form>
        </NexaCard>

        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-4">Drawing Register (CDE-Lite)</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--nexa-border)] text-left text-xs uppercase text-[var(--nexa-text-muted)]">
                  <th className="py-2 pr-3">Sheet No.</th>
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Discipline</th>
                  <th className="py-2 pr-3">Rev</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {drawings.map((d) => (
                  <tr key={d.id} className="border-b border-[var(--nexa-border)]/50">
                    <td className="py-2.5 pr-3 font-mono text-xs font-bold">{d.drawing_no}</td>
                    <td className="py-2.5 pr-3 font-semibold">{d.title}</td>
                    <td className="py-2.5 pr-3 capitalize">{d.discipline}</td>
                    <td className="py-2.5 pr-3 font-mono text-xs">{d.current_revision}</td>
                    <td className="py-2.5 pr-3">
                      <NexaBadge variant={d.status === "afc" || d.status === "as_built" ? "success" : "neutral"}>
                        {String(d.status).toUpperCase()}
                      </NexaBadge>
                    </td>
                    <td className="py-2.5 flex items-center gap-2">
                      {d.status !== "afc" && (
                        <NexaButton variant="primary" size="sm" onClick={() => issueAfc(d.id)}>
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Issue AFC
                        </NexaButton>
                      )}
                      {d.latest_qr_token && (
                        <a
                          href={`/aec/verify/${d.latest_qr_token}?tenant=${encodeURIComponent(tenantSlug)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-bold text-[#0D9488] flex items-center gap-1 hover:underline"
                        >
                          <QrCode className="w-3.5 h-3.5" /> Verify QR
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </NexaCard>

        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-3">Issue Formal Drawing Transmittal</h2>
          <form onSubmit={sendTransmittal} className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
            <input
              required
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Recipient Name"
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            />
            <input
              required
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="Recipient Email"
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            />
            <select
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
            >
              <option value="for_approval">For Approval</option>
              <option value="for_construction">For Construction (AFC)</option>
              <option value="for_comment">For Comment</option>
              <option value="for_information">For Information</option>
            </select>
            <NexaButton type="submit" variant="primary" size="sm">
              <Send className="w-4 h-4 mr-1" /> Issue Transmittal
            </NexaButton>
          </form>
          <div className="space-y-2">
            {transmittals.map((t) => (
              <div key={t.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-bold text-[#0D9488] mr-2">{t.transmittal_no}</span>
                  <span className="font-semibold">{t.recipient_name}</span> ({t.recipient_email}) · {String(t.purpose).replace(/_/g, " ")}
                </div>
                <NexaButton
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    exportTransmittalPdf({
                      transmittalNo: t.transmittal_no,
                      projectCode: t.project_code || "AEC",
                      projectTitle: t.project_title || "",
                      recipientName: t.recipient_name,
                      recipientEmail: t.recipient_email,
                      purpose: t.purpose,
                      drawings: drawings
                        .filter((d) => d.project_id === t.project_id)
                        .map((d) => ({
                          drawingNo: d.drawing_no,
                          title: d.title,
                          revCode: d.current_revision,
                          status: d.status,
                        })),
                    })
                  }
                >
                  <Download className="w-3.5 h-3.5" />
                </NexaButton>
              </div>
            ))}
          </div>
        </NexaCard>
      </div>
    </ErpAdminShell>
  );
}
