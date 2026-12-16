"use client";

import React, { useState, useEffect, useCallback } from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaInput } from "@/components/nexa/NexaInput";
import { useERPStore } from "@/lib/erp-store";
import { useActiveTenant } from "@/lib/tenant-context";
import { useAuth } from "@/components/nexa/AuthContext";
import { hrCalendarFetch, useSignedInERPUser } from "@/lib/hr-calendar-client";
import { Cake, CheckCircle2, XCircle, Mail, Send, History } from "lucide-react";

export default function HrBirthdaysPage() {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);
  const { users } = useERPStore();
  const actor = useSignedInERPUser(users);

  const [records, setRecords] = useState<any[]>([]);
  const [changeLogs, setChangeLogs] = useState<any[]>([]);
  const [companyName, setCompanyName] = useState("");
  const [subjectTemplate, setSubjectTemplate] = useState("");
  const [bodyTemplate, setBodyTemplate] = useState("");
  const [testDate, setTestDate] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [editDobById, setEditDobById] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrCalendarFetch("/api/erp/hr-calendar/birthdays", {
        tenantSlug: activeTenant?.slug,
        actor,
      });
      setRecords(res.records || []);
      setChangeLogs(res.changeLogs || []);
      if (res.template) {
        setCompanyName(res.template.companyName || "");
        setSubjectTemplate(res.template.subjectTemplate || "");
        setBodyTemplate(res.template.bodyTemplate || "");
      }
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.slug, actor?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleVerify = async (employeeId: string, decision: "approved" | "rejected", customDob?: string) => {
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/birthdays", {
        method: "PATCH",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { employeeId, decision, dateOfBirth: customDob },
      });
      setFeedback({ type: "ok", msg: `Birthday record ${decision}.` });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/birthdays", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { action: "save_template", companyName, subjectTemplate, bodyTemplate },
      });
      setFeedback({ type: "ok", msg: "Birthday email template saved." });
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleDryRunTest = async () => {
    setFeedback(null);
    try {
      const res = await hrCalendarFetch("/api/erp/hr-calendar/cron", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { testDate, dryRun: true },
      });
      setFeedback({
        type: "ok",
        msg: `Dry-run for ${res.targetDate}: ${res.celebrantsFound} approved celebrant(s) detected.`,
      });
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const currentMonthBirthdays = records.filter((r) => r.isCurrentMonth && r.birthdayStatus === "approved");
  const pendingQueue = records.filter((r) => r.birthdayStatus === "pending_verification");

  return (
    <BusinessShell
      title="Birthday Management & Verification"
      subtitle="Verify employee date-of-birth submissions, view monthly birthdays, and customize company birthday emails."
    >
      {feedback && (
        <div className={`mb-4 p-3 rounded-lg text-sm font-medium border ${feedback.type === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"}`}>
          {feedback.msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Verification Queue */}
          <NexaCard className="p-5">
            <h3 className="text-base font-bold mb-3 flex items-center gap-2">
              <Cake className="w-4 h-4 text-rose-500" /> Pending Verification Queue ({pendingQueue.length})
            </h3>
            {loading ? (
              <p className="text-sm text-[var(--nexa-text-secondary)]">Loading...</p>
            ) : pendingQueue.length === 0 ? (
              <p className="text-sm text-[var(--nexa-text-secondary)]">No pending birthday submissions.</p>
            ) : (
              <div className="space-y-2">
                {pendingQueue.map((r) => (
                  <div key={r.id} className="p-3 rounded-lg border border-[var(--nexa-border)] flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm">{r.name}</div>
                      <div className="text-xs text-[var(--nexa-text-secondary)]">{r.department} · Submitted DOB: <strong>{r.dateOfBirth}</strong></div>
                    </div>
                    <div className="flex gap-2">
                      <NexaButton size="sm" variant="primary" onClick={() => handleVerify(r.id, "approved")}>
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve
                      </NexaButton>
                      <NexaButton size="sm" variant="outline" onClick={() => handleVerify(r.id, "rejected")}>
                        <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                      </NexaButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </NexaCard>

          {/* Current Month & Full Employee Birthday Directory (HR Only) */}
          <NexaCard className="p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold">This Month&apos;s Approved Birthdays ({currentMonthBirthdays.length})</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-6">
              {currentMonthBirthdays.map((r) => (
                <div key={r.id} className="p-3 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm">{r.name}</div>
                    <div className="text-xs text-[var(--nexa-text-secondary)]">{r.department}</div>
                  </div>
                  <NexaBadge variant="success">{r.dateOfBirth}</NexaBadge>
                </div>
              ))}
            </div>

            <h4 className="text-sm font-bold mb-2">All Staff Birthday Records ({records.length})</h4>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {records.map((r) => (
                <div key={r.id} className="p-2.5 rounded border border-[var(--nexa-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold">{r.name}</span> · <span className="text-[var(--nexa-text-secondary)]">{r.department}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <NexaBadge variant={r.birthdayStatus === "approved" ? "success" : r.birthdayStatus === "pending_verification" ? "warning" : "default"}>
                      {r.birthdayStatus}
                    </NexaBadge>
                    <NexaInput
                      type="date"
                      value={editDobById[r.id] ?? r.dateOfBirth ?? ""}
                      onChange={(e) => setEditDobById({ ...editDobById, [r.id]: e.target.value })}
                      className="w-36 h-8 text-xs"
                    />
                    <NexaButton size="sm" variant="outline" onClick={() => handleVerify(r.id, "approved", editDobById[r.id] ?? r.dateOfBirth)}>
                      Save
                    </NexaButton>
                  </div>
                </div>
              ))}
            </div>
          </NexaCard>
        </div>

        {/* Email Template & Safe Test */}
        <div className="space-y-6">
          <NexaCard className="p-5">
            <h3 className="text-base font-bold mb-3 flex items-center gap-2">
              <Mail className="w-4 h-4 text-blue-600" /> Official Birthday Email Template
            </h3>
            <form onSubmit={handleSaveTemplate} className="space-y-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Company Identity Name</label>
                <NexaInput value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Subject Template</label>
                <NexaInput value={subjectTemplate} onChange={(e) => setSubjectTemplate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Message Body</label>
                <textarea
                  value={bodyTemplate}
                  onChange={(e) => setBodyTemplate(e.target.value)}
                  rows={5}
                  className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] p-2.5 text-xs"
                />
              </div>
              <NexaButton type="submit" variant="primary" className="w-full">Save Template</NexaButton>
            </form>

            <div className="mt-5 pt-4 border-t border-[var(--nexa-border)] space-y-2">
              <label className="text-xs font-semibold block">Safe Birthday Cron Dry-Run (No Emails Sent)</label>
              <div className="flex gap-2">
                <NexaInput type="date" value={testDate} onChange={(e) => setTestDate(e.target.value)} />
                <NexaButton type="button" variant="outline" onClick={handleDryRunTest}>
                  <Send className="w-3.5 h-3.5 mr-1" /> Dry Run
                </NexaButton>
              </div>
            </div>
          </NexaCard>

          <NexaCard className="p-5">
            <h3 className="text-sm font-bold mb-2 flex items-center gap-2">
              <History className="w-4 h-4" /> DOB Audit History ({changeLogs.length})
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              {changeLogs.map((l) => (
                <div key={l.id} className="p-2 rounded border border-[var(--nexa-border)]">
                  <div className="font-semibold">{l.employee_name} ({l.new_status})</div>
                  <div className="text-[var(--nexa-text-secondary)]">By {l.actor_name} · {l.notes}</div>
                </div>
              ))}
            </div>
          </NexaCard>
        </div>
      </div>
    </BusinessShell>
  );
}
