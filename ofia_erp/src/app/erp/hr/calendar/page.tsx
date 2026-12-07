"use client";

import React, { useState, useEffect, useCallback } from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaInput } from "@/components/nexa/NexaInput";
import { HrCalendarGrid } from "@/components/erp/HrCalendarGrid";
import { useERPStore, DEPARTMENTS } from "@/lib/erp-store";
import { useActiveTenant } from "@/lib/tenant-context";
import { useAuth } from "@/components/nexa/AuthContext";
import { hrCalendarFetch, useSignedInERPUser } from "@/lib/hr-calendar-client";
import { Plus, Copy, CheckCircle2, Clock, Users } from "lucide-react";

const CATEGORIES = [
  { value: "company_event", label: "Company Event" },
  { value: "staff_welfare", label: "Staff Welfare" },
  { value: "employee_engagement", label: "Employee Engagement" },
  { value: "public_holiday", label: "Public Holiday" },
  { value: "staff_recognition", label: "Staff Recognition" },
  { value: "hr_announcement", label: "HR Announcement" },
  { value: "other", label: "Other HR Activity" },
];

export default function HrCalendarAdminPage() {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);
  const { users } = useERPStore();
  const actor = useSignedInERPUser(users);

  const now = new Date();
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth());
  const [calMode, setCalMode] = useState<"month" | "annual">("month");
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState(now.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(now.toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [category, setCategory] = useState("company_event");
  const [visibility, setVisibility] = useState("company_wide");
  const [targetDepartment, setTargetDepartment] = useState("");
  const [recurrence, setRecurrence] = useState("none");
  const [reminderDaysBefore, setReminderDaysBefore] = useState(1);
  const [status, setStatus] = useState("published");

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrCalendarFetch(`/api/erp/hr-calendar/events?year=${year}`, {
        tenantSlug: activeTenant?.slug,
        actor,
      });
      setEvents(res.events || []);
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    } finally {
      setLoading(false);
    }
  }, [year, activeTenant?.slug, actor?.id]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setStartDate(`${year}-${String(month + 1).padStart(2, "0")}-15`);
    setEndDate(`${year}-${String(month + 1).padStart(2, "0")}-15`);
    setCategory("company_event");
    setVisibility("company_wide");
    setTargetDepartment("");
    setRecurrence("none");
    setReminderDaysBefore(1);
    setStatus("published");
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const payload = {
        id: editingId || undefined,
        title,
        description,
        startDate,
        endDate,
        startTime,
        endTime,
        category,
        visibility,
        targetDepartment: visibility === "department" ? targetDepartment : "",
        recurrence,
        reminderDaysBefore: Number(reminderDaysBefore),
        status,
        planYear: Number(startDate.slice(0, 4)) || year,
      };
      await hrCalendarFetch("/api/erp/hr-calendar/events", {
        method: editingId ? "PATCH" : "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: payload,
      });
      setFeedback({ type: "ok", msg: editingId ? "Calendar event updated." : "Calendar event created." });
      resetForm();
      await loadEvents();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleClonePreviousYear = async () => {
    setFeedback(null);
    try {
      const res = await hrCalendarFetch("/api/erp/hr-calendar/events", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { action: "clone_year", sourceYear: year - 1, targetYear: year },
      });
      setFeedback({ type: "ok", msg: `Cloned ${res.clonedCount} events from ${year - 1} as drafts.` });
      await loadEvents();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handlePublishYear = async () => {
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/events", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { action: "publish_year", planYear: year },
      });
      setFeedback({ type: "ok", msg: `Published all planned draft events for ${year}.` });
      await loadEvents();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await hrCalendarFetch(`/api/erp/hr-calendar/events?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        tenantSlug: activeTenant?.slug,
        actor,
      });
      await loadEvents();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const startEdit = (ev: any) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setDescription(ev.description || "");
    setStartDate(ev.startDate);
    setEndDate(ev.endDate);
    setStartTime(ev.startTime || "09:00");
    setEndTime(ev.endTime || "17:00");
    setCategory(ev.category || "company_event");
    setVisibility(ev.visibility || "company_wide");
    setTargetDepartment(ev.targetDepartment || "");
    setRecurrence(ev.recurrence || "none");
    setReminderDaysBefore(ev.reminderDaysBefore ?? 1);
    setStatus(ev.status || "published");
  };

  return (
    <BusinessShell
      title="HR Calendar & Annual Programme"
      subtitle="Plan, schedule, and publish company-wide HR events, public holidays, and departmental activities."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <NexaButton variant="outline" size="sm" onClick={handleClonePreviousYear}>
            <Copy className="w-3.5 h-3.5 mr-1.5" /> Clone {year - 1}
          </NexaButton>
          <NexaButton variant="primary" size="sm" onClick={handlePublishYear}>
            <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Publish {year}
          </NexaButton>
        </div>
      }
    >
      {feedback && (
        <div
          className={`mb-4 p-3 rounded-lg text-sm font-medium border ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Create / Edit Event Form */}
        <NexaCard className="p-5 h-fit">
          <h3 className="text-base font-bold mb-4 flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-600" />
            {editingId ? "Edit Calendar Event" : "Schedule HR Event"}
          </h3>
          <form onSubmit={handleSaveEvent} className="space-y-3">
            <div>
              <label className="text-xs font-semibold block mb-1">Event Title</label>
              <NexaInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Q2 Town Hall & Welfare Day" required />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-3 py-2 text-sm"
                placeholder="Details, venue, or instructions..."
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold block mb-1">Start Date</label>
                <NexaInput type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">End Date</label>
                <NexaInput type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold block mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-2.5 py-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Visibility</label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-2.5 py-2 text-sm"
                >
                  <option value="company_wide">Company-Wide</option>
                  <option value="public_holiday">Public Holiday</option>
                  <option value="department">Specific Department</option>
                  <option value="hr_only">HR Only</option>
                </select>
              </div>
            </div>
            {visibility === "department" && (
              <div>
                <label className="text-xs font-semibold block mb-1">Target Department</label>
                <select
                  value={targetDepartment}
                  onChange={(e) => setTargetDepartment(e.target.value)}
                  className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-2.5 py-2 text-sm"
                >
                  <option value="">Select department...</option>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs font-semibold block mb-1">Recurrence</label>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value)}
                  className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-2 py-2 text-xs"
                >
                  <option value="none">None</option>
                  <option value="annual">Annual</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Remind (Days)</label>
                <NexaInput type="number" min={0} max={30} value={reminderDaysBefore} onChange={(e) => setReminderDaysBefore(Number(e.target.value))} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] px-2 py-2 text-xs"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <NexaButton type="submit" variant="primary" className="flex-1">
                {editingId ? "Save Changes" : "Create Event"}
              </NexaButton>
              {editingId && (
                <NexaButton type="button" variant="outline" onClick={resetForm}>
                  Cancel
                </NexaButton>
              )}
            </div>
          </form>
        </NexaCard>

        {/* Full Monthly / Annual Calendar Grid + Event Summary */}
        <div className="lg:col-span-3 space-y-4">
          <HrCalendarGrid
            year={year}
            month={month}
            mode={calMode}
            events={events}
            canManage={true}
            onMonthChange={(y, m) => {
              setYear(y);
              setMonth(m);
            }}
            onModeChange={setCalMode}
            onSelectDate={(iso) => {
              setStartDate(iso);
              setEndDate(iso);
            }}
            onEditEvent={startEdit}
            onDeleteEvent={handleDelete}
          />

          <NexaCard className="divide-y divide-[var(--nexa-border)]">
            <div className="px-4 py-3 flex items-center justify-between">
              <h4 className="text-sm font-bold">Upcoming & Planned Events ({events.length})</h4>
              {loading && <span className="text-xs text-[var(--nexa-text-secondary)]">Syncing...</span>}
            </div>
            {events.length === 0 ? (
              <div className="p-4 text-xs text-[var(--nexa-text-secondary)]">
                No events scheduled for {year}. Click any date on the calendar above to schedule one.
              </div>
            ) : (
              events.map((ev) => (
                <div key={ev.id} className="p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{ev.title}</span>
                      <NexaBadge variant={ev.status === "published" ? "success" : "warning"}>{ev.status}</NexaBadge>
                      <NexaBadge variant="info">{ev.category.replace(/_/g, " ")}</NexaBadge>
                    </div>
                    <div className="text-xs text-[var(--nexa-text-secondary)] mt-1 flex items-center gap-3">
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {ev.startDate} → {ev.endDate}</span>
                      <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {ev.visibility}{ev.targetDepartment ? ` (${ev.targetDepartment})` : ""}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <NexaButton size="sm" variant="outline" onClick={() => startEdit(ev)}>Edit</NexaButton>
                    <NexaButton size="sm" variant="outline" onClick={() => handleDelete(ev.id)}>Delete</NexaButton>
                  </div>
                </div>
              ))
            )}
          </NexaCard>
        </div>
      </div>
    </BusinessShell>
  );
}
