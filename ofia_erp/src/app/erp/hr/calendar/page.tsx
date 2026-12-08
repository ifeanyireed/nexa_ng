"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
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
import { Plus, Copy, CheckCircle2, Clock, Users, Tag, Sliders, Trash2, X, Edit3 } from "lucide-react";

export default function HrCalendarAdminPage() {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);
  const { users } = useERPStore();
  const actor = useSignedInERPUser(users);

  const now = new Date();
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth());
  const [calMode, setCalMode] = useState<"month" | "annual">("month");
  const [showConfig, setShowConfig] = useState(false);
  const [showAllEvents, setShowAllEvents] = useState(false);
  const [filterCategory, setFilterCategory] = useState("ALL");
  const [filterTag, setFilterTag] = useState("ALL");

  const [events, setEvents] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [tags, setTags] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    id: string;
    title: string;
    description: string;
    startDate: string;
    endDate: string;
    startTime: string;
    endTime: string;
    category: string;
    tags: string[];
    visibility: string;
    targetDepartment: string;
    recurrence: string;
    reminderDaysBefore: number;
    status: string;
  } | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState(now.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(now.toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [category, setCategory] = useState("company_event");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [visibility, setVisibility] = useState("company_wide");
  const [targetDepartment, setTargetDepartment] = useState("");
  const [recurrence, setRecurrence] = useState("none");
  const [reminderDaysBefore, setReminderDaysBefore] = useState(1);
  const [status, setStatus] = useState("published");

  // Config form state
  const [newCatLabel, setNewCatLabel] = useState("");
  const [newCatColor, setNewCatColor] = useState("#2563EB");
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#7C3AED");

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrCalendarFetch(`/api/erp/hr-calendar/events?year=${year}`, {
        tenantSlug: activeTenant?.slug,
        actor,
      });
      setEvents(res.events || []);
      setCategories(res.categories || []);
      setTags(res.tags || []);
      if (res.categories?.length && !res.categories.some((c: any) => c.key === category)) {
        setCategory(res.categories[0].key);
      }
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
    setCategory(categories[0]?.key || "company_event");
    setSelectedTags([]);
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
        tags: selectedTags,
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

  const handleUpdateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft) return;
    setFeedback(null);
    setIsSavingEdit(true);
    try {
      const payload = {
        id: editDraft.id,
        title: editDraft.title,
        description: editDraft.description,
        startDate: editDraft.startDate,
        endDate: editDraft.endDate,
        startTime: editDraft.startTime,
        endTime: editDraft.endTime,
        category: editDraft.category,
        tags: editDraft.tags,
        visibility: editDraft.visibility,
        targetDepartment: editDraft.visibility === "department" ? editDraft.targetDepartment : "",
        recurrence: editDraft.recurrence,
        reminderDaysBefore: Number(editDraft.reminderDaysBefore),
        status: editDraft.status,
        planYear: Number(editDraft.startDate.slice(0, 4)) || year,
      };
      await hrCalendarFetch("/api/erp/hr-calendar/events", {
        method: "PATCH",
        tenantSlug: activeTenant?.slug,
        actor,
        body: payload,
      });
      setFeedback({ type: "ok", msg: "Calendar event updated." });
      setEditDraft(null);
      setEditingId(null);
      await loadEvents();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/events/config", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { action: "save_category", label: newCatLabel, color: newCatColor },
      });
      setNewCatLabel("");
      setFeedback({ type: "ok", msg: "Event category saved." });
      await loadEvents();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await hrCalendarFetch("/api/erp/hr-calendar/events/config", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { action: "save_tag", name: newTagName, color: newTagColor },
      });
      setNewTagName("");
      setFeedback({ type: "ok", msg: "Event tag saved." });
      await loadEvents();
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    }
  };

  const handleDeleteConfig = async (type: "category" | "tag", id: string) => {
    try {
      await hrCalendarFetch(`/api/erp/hr-calendar/events/config?type=${type}&id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        tenantSlug: activeTenant?.slug,
        actor,
      });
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

  const handleToggleStatus = async (ev: any) => {
    try {
      const nextStatus = ev.status === "published" ? "draft" : "published";
      await hrCalendarFetch("/api/erp/hr-calendar/events", {
        method: "PATCH",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { id: ev.id, status: nextStatus },
      });
      setFeedback({ type: "ok", msg: `Event "${ev.title}" marked as ${nextStatus}.` });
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
    setEditDraft({
      id: ev.id,
      title: ev.title || "",
      description: ev.description || "",
      startDate: ev.startDate || "",
      endDate: ev.endDate || ev.startDate || "",
      startTime: ev.startTime || "09:00",
      endTime: ev.endTime || "17:00",
      category: ev.category || categories[0]?.key || "company_event",
      tags: Array.isArray(ev.tags) ? ev.tags : [],
      visibility: ev.visibility || "company_wide",
      targetDepartment: ev.targetDepartment || "",
      recurrence: ev.recurrence || "none",
      reminderDaysBefore: ev.reminderDaysBefore ?? 1,
      status: ev.status || "published",
    });
  };

  const toggleEditTag = (name: string) => {
    setEditDraft((prev) => {
      if (!prev) return prev;
      const exists = prev.tags.includes(name);
      return {
        ...prev,
        tags: exists ? prev.tags.filter((t) => t !== name) : [...prev.tags, name],
      };
    });
  };

  const toggleTag = (name: string) => {
    setSelectedTags((prev) =>
      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]
    );
  };

  const selectedMonthLabel = useMemo(
    () => new Date(year, month, 1).toLocaleString("en-US", { month: "long", year: "numeric" }),
    [year, month]
  );

  const filteredEvents = useMemo(() => {
    const mm = String(month + 1).padStart(2, "0");
    const monthStart = `${year}-${mm}-01`;
    const lastDay = new Date(year, month + 1, 0).getDate();
    const monthEnd = `${year}-${mm}-${String(lastDay).padStart(2, "0")}`;

    return events.filter((ev) => {
      if (!showAllEvents) {
        const evStart = ev.startDate || "";
        const evEnd = ev.endDate || evStart;
        if (!(evStart <= monthEnd && evEnd >= monthStart)) {
          return false;
        }
      }
      if (filterCategory !== "ALL" && ev.category !== filterCategory) {
        return false;
      }
      if (filterTag !== "ALL") {
        const hasTag =
          (Array.isArray(ev.tags) && ev.tags.includes(filterTag)) ||
          (Array.isArray(ev.resolvedTags) && ev.resolvedTags.some((t: any) => t.name === filterTag));
        if (!hasTag) {
          return false;
        }
      }
      return true;
    });
  }, [events, year, month, showAllEvents, filterCategory, filterTag]);

  return (
    <BusinessShell
      title="HR Calendar & Annual Programme"
      subtitle="Plan, schedule, and publish company-wide HR events, categories, colour-coded tags, and public holidays."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <NexaButton variant={showConfig ? "primary" : "outline"} size="sm" onClick={() => setShowConfig(!showConfig)}>
            <Sliders className="w-3.5 h-3.5 mr-1.5" /> Categories &amp; Tags
          </NexaButton>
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

      {showConfig && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <NexaCard className="p-4 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Sliders className="w-4 h-4 text-blue-600" /> Configurable Event Categories
            </h3>
            <form onSubmit={handleSaveCategory} className="flex items-center gap-2">
              <NexaInput value={newCatLabel} onChange={(e) => setNewCatLabel(e.target.value)} placeholder="New category label..." required />
              <input type="color" value={newCatColor} onChange={(e) => setNewCatColor(e.target.value)} className="w-10 h-9 rounded border border-[var(--nexa-border)] cursor-pointer" />
              <NexaButton type="submit" size="sm" variant="primary">Add</NexaButton>
            </form>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <div
                  key={c.id}
                  style={{ borderColor: c.color, backgroundColor: `${c.color}15` }}
                  className="px-2.5 py-1 rounded-full border text-xs font-semibold flex items-center gap-1.5"
                >
                  <span style={{ backgroundColor: c.color }} className="w-2.5 h-2.5 rounded-full inline-block" />
                  <span>{c.label}</span>
                  <button type="button" onClick={() => handleDeleteConfig("category", c.id)} className="text-slate-500 hover:text-rose-600">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </NexaCard>

          <NexaCard className="p-4 space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Tag className="w-4 h-4 text-purple-600" /> Configurable Colour-Coded Tags
            </h3>
            <form onSubmit={handleSaveTag} className="flex items-center gap-2">
              <NexaInput value={newTagName} onChange={(e) => setNewTagName(e.target.value)} placeholder="New tag name..." required />
              <input type="color" value={newTagColor} onChange={(e) => setNewTagColor(e.target.value)} className="w-10 h-9 rounded border border-[var(--nexa-border)] cursor-pointer" />
              <NexaButton type="submit" size="sm" variant="primary">Add</NexaButton>
            </form>
            <div className="flex flex-wrap gap-2">
              {tags.map((t) => (
                <div
                  key={t.id}
                  style={{ borderColor: t.color, backgroundColor: `${t.color}15` }}
                  className="px-2.5 py-1 rounded-full border text-xs font-semibold flex items-center gap-1.5"
                >
                  <span style={{ backgroundColor: t.color }} className="w-2.5 h-2.5 rounded-full inline-block" />
                  <span>{t.name}</span>
                  <button type="button" onClick={() => handleDeleteConfig("tag", t.id)} className="text-slate-500 hover:text-rose-600">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </NexaCard>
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
                  {categories.map((c) => (
                    <option key={c.key} value={c.key}>{c.label}</option>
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
            {tags.length > 0 && (
              <div>
                <label className="text-xs font-semibold block mb-1">Tags</label>
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => {
                    const active = selectedTags.includes(t.name);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTag(t.name)}
                        style={{
                          backgroundColor: active ? t.color : `${t.color}15`,
                          color: active ? "#ffffff" : t.color,
                          borderColor: t.color,
                        }}
                        className="px-2 py-0.5 rounded-full border text-[11px] font-bold transition-colors"
                      >
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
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
            onToggleStatus={handleToggleStatus}
          />

          <NexaCard className="divide-y divide-[var(--nexa-border)]">
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold">Upcoming &amp; Planned Events ({filteredEvents.length})</h4>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-[var(--nexa-text-secondary)]">
                  {showAllEvents ? `All ${year}` : selectedMonthLabel}
                </span>
                {loading && <span className="text-xs text-[var(--nexa-text-secondary)]">Syncing...</span>}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  aria-label="Filter by category"
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-card)] text-xs font-medium"
                >
                  <option value="ALL">All Categories</option>
                  {categories.map((c: any) => (
                    <option key={c.key} value={c.key}>{c.label}</option>
                  ))}
                </select>

                <select
                  value={filterTag}
                  onChange={(e) => setFilterTag(e.target.value)}
                  aria-label="Filter by tag"
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-card)] text-xs font-medium"
                >
                  <option value="ALL">All Tags</option>
                  {tags.map((t: any) => (
                    <option key={t.id || t.name} value={t.name}>{t.name}</option>
                  ))}
                </select>

                {(filterCategory !== "ALL" || filterTag !== "ALL") && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterCategory("ALL");
                      setFilterTag("ALL");
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--nexa-border)] text-xs font-semibold text-[var(--nexa-text-secondary)] hover:bg-[var(--nexa-bg-surface)]"
                  >
                    Clear Filters
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowAllEvents((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    showAllEvents
                      ? "bg-blue-600 text-white border-blue-600"
                      : "border-[var(--nexa-border)] hover:bg-[var(--nexa-bg-surface)]"
                  }`}
                >
                  {showAllEvents ? "Selected Month Only" : `View All (${events.length})`}
                </button>
              </div>
            </div>
            {filteredEvents.length === 0 ? (
              <div className="p-4 text-xs text-[var(--nexa-text-secondary)]">
                {events.length === 0
                  ? `No events scheduled for ${year}. Click any date on the calendar above to schedule one.`
                  : `No events match the selected filters${showAllEvents ? ` in ${year}` : ` for ${selectedMonthLabel}`}.`}
              </div>
            ) : (
              filteredEvents.map((ev) => (
                <div key={ev.id} className="p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm">{ev.title}</span>
                      <NexaBadge variant={ev.status === "published" ? "success" : "warning"}>{ev.status}</NexaBadge>
                      <span
                        style={{ backgroundColor: `${ev.categoryColor || "#2563EB"}1A`, color: ev.categoryColor || "#2563EB", borderColor: `${ev.categoryColor || "#2563EB"}40` }}
                        className="px-2 py-0.5 rounded-full text-[11px] font-bold border"
                      >
                        {ev.categoryLabel || ev.category}
                      </span>
                      {(ev.resolvedTags || []).map((t: any) => (
                        <span
                          key={t.name}
                          style={{ backgroundColor: `${t.color}20`, color: t.color, borderColor: `${t.color}40` }}
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold border"
                        >
                          {t.name}
                        </span>
                      ))}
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

      {/* Edit Event Modal */}
      {editDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setEditDraft(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-blue-600" />
                Edit Calendar Event
              </h3>
              <button
                type="button"
                onClick={() => setEditDraft(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateEvent} className="p-5 space-y-3 overflow-y-auto bg-white text-slate-900">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Event Title</label>
                <input
                  type="text"
                  value={editDraft.title}
                  onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Description</label>
                <textarea
                  value={editDraft.description}
                  onChange={(e) => setEditDraft({ ...editDraft, description: e.target.value })}
                  rows={2}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  placeholder="Details, venue, or instructions..."
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Start Date</label>
                  <input
                    type="date"
                    value={editDraft.startDate}
                    onChange={(e) => setEditDraft({ ...editDraft, startDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">End Date</label>
                  <input
                    type="date"
                    value={editDraft.endDate}
                    onChange={(e) => setEditDraft({ ...editDraft, endDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Category</label>
                  <select
                    value={editDraft.category}
                    onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  >
                    {categories.map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Visibility</label>
                  <select
                    value={editDraft.visibility}
                    onChange={(e) => setEditDraft({ ...editDraft, visibility: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  >
                    <option value="company_wide">Company-Wide</option>
                    <option value="public_holiday">Public Holiday</option>
                    <option value="department">Specific Department</option>
                    <option value="hr_only">HR Only</option>
                  </select>
                </div>
              </div>
              {tags.length > 0 && (
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Tags</label>
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((t) => {
                      const active = editDraft.tags.includes(t.name);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => toggleEditTag(t.name)}
                          style={{
                            backgroundColor: active ? t.color : `${t.color}15`,
                            color: active ? "#ffffff" : t.color,
                            borderColor: t.color,
                          }}
                          className="px-2 py-0.5 rounded-full border text-[11px] font-bold transition-colors"
                        >
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {editDraft.visibility === "department" && (
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Target Department</label>
                  <select
                    value={editDraft.targetDepartment}
                    onChange={(e) => setEditDraft({ ...editDraft, targetDepartment: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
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
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Recurrence</label>
                  <select
                    value={editDraft.recurrence}
                    onChange={(e) => setEditDraft({ ...editDraft, recurrence: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  >
                    <option value="none">None</option>
                    <option value="annual">Annual</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Remind (Days)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={editDraft.reminderDaysBefore}
                    onChange={(e) => setEditDraft({ ...editDraft, reminderDaysBefore: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Status</label>
                  <select
                    value={editDraft.status}
                    onChange={(e) => setEditDraft({ ...editDraft, status: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditDraft(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                >
                  {isSavingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </BusinessShell>
  );
}
