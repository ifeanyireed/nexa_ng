"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, type AecProject } from "@/lib/aec-client";
import { Clock, Plus } from "lucide-react";

export default function EmployeeAecTimesheetsPage() {
  const [projects, setProjects] = useState<AecProject[]>([]);
  const [timesheets, setTimesheets] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [hours, setHours] = useState("4");
  const [description, setDescription] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [pRes, tRes] = await Promise.all([
      aecFetch("/api/erp/aec/projects"),
      aecFetch("/api/erp/aec/timesheets?mine=true"),
    ]);
    const [pJson, tJson] = await Promise.all([pRes.json(), tRes.json()]);
    if (pJson.success) {
      setProjects(pJson.projects || []);
      if (!projectId && pJson.projects?.[0]?.id) setProjectId(pJson.projects[0].id);
    }
    if (tJson.success) setTimesheets(tJson.timesheets || []);
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await aecFetch("/api/erp/aec/timesheets", {
      method: "POST",
      body: JSON.stringify({ projectId, hours: Number(hours || 0), description }),
    });
    const json = await res.json();
    if (json.success) {
      setDescription("");
      setMsg("Project timesheet submitted for Lead Architect / Manager approval.");
      await load();
    } else {
      setMsg(json.error || "Failed to log timesheet.");
    }
  };

  return (
    <ErpAdminShell activeModule="employee" title="My AEC Project Timesheets">
      <div className="space-y-6">
        {msg && <NexaCard className="p-4 bg-[#0D9488]/10 border-[#0D9488]/30 text-sm font-semibold">{msg}</NexaCard>}

        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-3 flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0D9488]" /> Log Billable Studio / Site Hours
          </h2>
          <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm">
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.title}</option>)}
            </select>
            <input type="number" step="0.5" min="0.5" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="Hours" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
            <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Drawing / supervision task" className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm" />
            <NexaButton type="submit" variant="primary" size="sm">
              <Plus className="w-4 h-4 mr-1" /> Submit Hours
            </NexaButton>
          </form>
        </NexaCard>

        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-3">My Logged Hours</h2>
          <div className="space-y-2">
            {timesheets.map((t) => (
              <div key={t.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-bold text-[#0D9488] mr-2">{t.project_code}</span>
                  <span className="font-semibold">{t.hours}h</span> — {t.description || "Project work"}
                </div>
                <NexaBadge variant={t.status === "approved" ? "success" : "warning"}>{t.status}</NexaBadge>
              </div>
            ))}
          </div>
        </NexaCard>
      </div>
    </ErpAdminShell>
  );
}
