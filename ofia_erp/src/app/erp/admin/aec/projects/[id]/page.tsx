"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, formatNgn, type AecProject, type AecProjectStage } from "@/lib/aec-client";
import { CheckCircle2, Link2, Loader2, ArrowLeft } from "lucide-react";

export default function AecProjectDetailPage() {
  const params = useParams();
  const id = String(params?.id || "");
  const [project, setProject] = useState<AecProject | null>(null);
  const [stages, setStages] = useState<AecProjectStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [collabName, setCollabName] = useState("");
  const [collabEmail, setCollabEmail] = useState("");
  const [collabType, setCollabType] = useState("contractor");
  const [generatedUrl, setGeneratedUrl] = useState("");

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await aecFetch(`/api/erp/aec/projects/${id}`);
      const json = await res.json();
      if (json.success) {
        setProject(json.project);
        setStages(json.stages || []);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const approveStage = async (stageId: string) => {
    await aecFetch(`/api/erp/aec/projects/${id}/stages`, {
      method: "PATCH",
      body: JSON.stringify({ stageId, signoffStatus: "approved" }),
    });
    await load();
  };

  const createCollaboratorLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await aecFetch("/api/erp/aec/collaborators", {
      method: "POST",
      body: JSON.stringify({
        projectId: id,
        collaboratorName: collabName,
        collaboratorEmail: collabEmail,
        collaboratorType: collabType,
      }),
    });
    const json = await res.json();
    if (json.success && json.collaboratePath) {
      setGeneratedUrl(`${window.location.origin}${json.collaboratePath}`);
      setCollabName("");
      setCollabEmail("");
    }
  };

  return (
    <ErpAdminShell
      activeModule="aec"
      title={project ? `${project.code} — ${project.title}` : "Project Workspace"}
      action={
        <Link href="/erp/admin/aec/projects">
          <NexaButton variant="secondary" size="sm">
            <ArrowLeft className="w-4 h-4 mr-1" /> All Projects
          </NexaButton>
        </Link>
      }
    >
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[var(--nexa-text-muted)] py-8">
          <Loader2 className="w-4 h-4 animate-spin text-[#0D9488]" /> Loading project workspace...
        </div>
      ) : !project ? (
        <NexaCard className="p-6 text-sm text-rose-600">Project not found.</NexaCard>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <NexaCard className="p-4">
              <span className="text-xs text-[var(--nexa-text-muted)]">Client</span>
              <p className="font-bold mt-1">{project.clientName || "—"}</p>
            </NexaCard>
            <NexaCard className="p-4">
              <span className="text-xs text-[var(--nexa-text-muted)]">Contract Fee</span>
              <p className="font-bold text-[#0D9488] mt-1">{formatNgn(project.contractValue)}</p>
            </NexaCard>
            <NexaCard className="p-4">
              <span className="text-xs text-[var(--nexa-text-muted)]">Current Stage</span>
              <p className="font-bold font-mono mt-1">{project.currentStage}</p>
            </NexaCard>
            <NexaCard className="p-4">
              <span className="text-xs text-[var(--nexa-text-muted)]">Quick Workspaces</span>
              <div className="flex flex-wrap gap-2 mt-1 text-xs font-bold text-[#0D9488]">
                <Link href="/erp/admin/aec/drawings" className="hover:underline">Drawings</Link>
                <span>·</span>
                <Link href="/erp/admin/aec/fees" className="hover:underline">Fees</Link>
                <span>·</span>
                <Link href="/erp/admin/aec/site" className="hover:underline">Site</Link>
                <span>·</span>
                <Link href="/erp/admin/aec/ipcs" className="hover:underline">IPCs</Link>
              </div>
            </NexaCard>
          </div>

          <NexaCard className="p-5">
            <h2 className="text-base font-bold mb-4">Stage-Gate Delivery &amp; Sign-Off</h2>
            <div className="space-y-3">
              {stages.map((s) => (
                <div key={s.id} className="p-4 rounded-xl border border-[var(--nexa-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0D9488]">{s.templateCode}</span>
                      <span className="font-bold text-sm">{s.name}</span>
                      <NexaBadge variant={s.signoffStatus === "approved" ? "success" : "neutral"}>
                        {s.signoffStatus}
                      </NexaBadge>
                    </div>
                    <p className="text-xs text-[var(--nexa-text-muted)] mt-1">
                      Weight: {s.weightPct}% · Stage Fee: {formatNgn(s.feeAmount)} · Logged Hours: {s.loggedHours || 0}h
                      {s.signedBy ? ` · Signed by ${s.signedBy}` : ""}
                    </p>
                  </div>
                  {s.signoffStatus !== "approved" && (
                    <NexaButton variant="primary" size="sm" onClick={() => approveStage(s.id)}>
                      <CheckCircle2 className="w-4 h-4 mr-1" /> Approve Stage
                    </NexaButton>
                  )}
                </div>
              ))}
            </div>
          </NexaCard>

          <NexaCard className="p-5">
            <h2 className="text-base font-bold mb-3 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#0D9488]" /> External Contractor / Sub-Consultant Portal Link
            </h2>
            <form onSubmit={createCollaboratorLink} className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                required
                value={collabName}
                onChange={(e) => setCollabName(e.target.value)}
                placeholder="Contractor / Firm Name"
                className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
              />
              <input
                required
                type="email"
                value={collabEmail}
                onChange={(e) => setCollabEmail(e.target.value)}
                placeholder="Email address"
                className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
              />
              <select
                value={collabType}
                onChange={(e) => setCollabType(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
              >
                <option value="contractor">Main Contractor</option>
                <option value="subconsultant">Sub-Consultant</option>
              </select>
              <NexaButton type="submit" variant="primary" size="sm">
                Generate Collaborator Link
              </NexaButton>
            </form>
            {generatedUrl && (
              <div className="mt-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs">
                <span className="font-bold block mb-1">Shareable Collaborator URL (save now):</span>
                <code className="break-all">{generatedUrl}</code>
              </div>
            )}
          </NexaCard>
        </div>
      )}
    </ErpAdminShell>
  );
}
