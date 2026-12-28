"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { aecFetch, formatNgn, type AecProject } from "@/lib/aec-client";
import { exportStudioPnlPdf } from "@/lib/aec-pdf";
import { CheckCircle2, Download, Plus, Send } from "lucide-react";

export default function AecUtilizationPage() {
  const [projects, setProjects] = useState<AecProject[]>([]);
  const [timesheets, setTimesheets] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [pnlRows, setPnlRows] = useState<any[]>([]);
  const [projectId, setProjectId] = useState("");
  const [hours, setHours] = useState("8");
  const [desc, setDesc] = useState("");
  const [expCategory, setExpCategory] = useState("site_travel");
  const [expAmount, setExpAmount] = useState("");
  const [expDesc, setExpDesc] = useState("");

  const load = useCallback(async () => {
    const [pRes, tRes, eRes, pnlRes] = await Promise.all([
      aecFetch("/api/erp/aec/projects"),
      aecFetch("/api/erp/aec/timesheets"),
      aecFetch("/api/erp/aec/expenses"),
      aecFetch("/api/erp/aec/profitability"),
    ]);
    const [pJson, tJson, eJson, pnlJson] = await Promise.all([
      pRes.json(),
      tRes.json(),
      eRes.json(),
      pnlRes.json(),
    ]);
    if (pJson.success) {
      setProjects(pJson.projects || []);
      if (!projectId && pJson.projects?.[0]?.id) setProjectId(pJson.projects[0].id);
    }
    if (tJson.success) setTimesheets(tJson.timesheets || []);
    if (eJson.success) setExpenses(eJson.expenses || []);
    if (pnlJson.success) setPnlRows(pnlJson.rows || []);
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const submitHours = async (e: React.FormEvent) => {
    e.preventDefault();
    await aecFetch("/api/erp/aec/timesheets", {
      method: "POST",
      body: JSON.stringify({ projectId, hours: Number(hours || 0), description: desc }),
    });
    setDesc("");
    await load();
  };

  const approveTs = async (id: string) => {
    await aecFetch("/api/erp/aec/timesheets", {
      method: "PATCH",
      body: JSON.stringify({ id, status: "approved" }),
    });
    await load();
  };

  const submitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await aecFetch("/api/erp/aec/expenses", {
      method: "POST",
      body: JSON.stringify({ projectId, category: expCategory, amount: Number(expAmount || 0), description: expDesc }),
    });
    setExpAmount("");
    setExpDesc("");
    await load();
  };

  const syncExpenseAp = async (id: string) => {
    await aecFetch("/api/erp/aec/expenses", {
      method: "PATCH",
      body: JSON.stringify({ id, action: "sync_ap" }),
    });
    await load();
  };

  return (
    <ErpAdminShell
      activeModule="aec"
      title="Timesheets, Expenses & Project P&L"
      action={
        <NexaButton
          variant="secondary"
          size="sm"
          onClick={() =>
            exportStudioPnlPdf({
              tenantSlug: projects[0]?.tenantSlug || "studio",
              rows: pnlRows,
            })
          }
        >
          <Download className="w-4 h-4 mr-1.5" /> Export Studio P&amp;L PDF
        </NexaButton>
      }
    >
      <div className="space-y-6">
        <NexaCard className="p-5">
          <h2 className="text-base font-bold mb-4">Real-Time Project P&amp;L</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--nexa-border)] text-left text-xs uppercase text-[var(--nexa-text-muted)]">
                  <th className="py-2 pr-3">Project</th>
                  <th className="py-2 pr-3">Invoiced Revenue</th>
                  <th className="py-2 pr-3">Hours</th>
                  <th className="py-2 pr-3">Labor Cost</th>
                  <th className="py-2 pr-3">Expenses</th>
                  <th className="py-2 pr-3">Sub-Consultants</th>
                  <th className="py-2 pr-3">Net Margin</th>
                </tr>
              </thead>
              <tbody>
                {pnlRows.map((r) => (
                  <tr key={r.projectId} className="border-b border-[var(--nexa-border)]/50">
                    <td className="py-2.5 pr-3 font-semibold">{r.code} — {r.title}</td>
                    <td className="py-2.5 pr-3 font-bold text-[#0D9488]">{formatNgn(r.invoicedRevenue)}</td>
                    <td className="py-2.5 pr-3">{r.loggedHours}h</td>
                    <td className="py-2.5 pr-3">{formatNgn(r.laborCost)}</td>
                    <td className="py-2.5 pr-3">{formatNgn(r.expensesCost)}</td>
                    <td className="py-2.5 pr-3">{formatNgn(r.subconsultantCost)}</td>
                    <td className={`py-2.5 pr-3 font-bold ${r.netMargin >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {formatNgn(r.netMargin)} ({r.marginPct}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </NexaCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <NexaCard className="p-5 space-y-4">
            <h2 className="text-base font-bold">Project Timesheets</h2>
            <form onSubmit={submitHours} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code}</option>
                ))}
              </select>
              <input
                type="number"
                step="0.5"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                placeholder="Hours"
                className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
              />
              <NexaButton type="submit" variant="primary" size="sm">
                <Plus className="w-4 h-4 mr-1" /> Log Hours
              </NexaButton>
              <input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Deliverable / drawing task note"
                className="sm:col-span-3 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
              />
            </form>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {timesheets.map((t) => (
                <div key={t.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold">{t.employee_name}</span> · <span className="font-mono">{t.project_code}</span> · {t.hours}h
                    <p className="text-[var(--nexa-text-muted)]">{t.description || "Studio work"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <NexaBadge variant={t.status === "approved" ? "success" : "warning"}>{t.status}</NexaBadge>
                    {t.status !== "approved" && (
                      <NexaButton variant="ghost" size="sm" onClick={() => approveTs(t.id)}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </NexaButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </NexaCard>

          <NexaCard className="p-5 space-y-4">
            <h2 className="text-base font-bold">Reimbursable Site &amp; Project Expenses</h2>
            <form onSubmit={submitExpense} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
              >
                <option value="site_travel">Site Travel</option>
                <option value="printing">A1/A0 Plotting</option>
                <option value="survey">Site Survey</option>
                <option value="lab_test">Concrete/Soil Lab Test</option>
                <option value="permit_fee">Permit Processing</option>
              </select>
              <input
                required
                type="number"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Amount (NGN)"
                className="px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
              />
              <NexaButton type="submit" variant="primary" size="sm">
                <Plus className="w-4 h-4 mr-1" /> Log Expense
              </NexaButton>
              <input
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="Receipt description"
                className="sm:col-span-3 px-3 py-2 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-sm"
              />
            </form>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {expenses.map((e) => (
                <div key={e.id} className="p-3 rounded-xl border border-[var(--nexa-border)] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold capitalize">{String(e.category).replace(/_/g, " ")}</span> · {formatNgn(Number(e.amount || 0))}
                    <p className="text-[var(--nexa-text-muted)]">{e.description || e.project_code}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <NexaBadge variant={e.status === "synced_ap" ? "success" : "neutral"}>{e.status}</NexaBadge>
                    {!e.accounting_expense_id && (
                      <NexaButton variant="secondary" size="sm" onClick={() => syncExpenseAp(e.id)}>
                        <Send className="w-3 h-3 mr-1" /> AP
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
