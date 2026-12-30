"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { ScheduleActivityModal } from "@/components/crm/ScheduleActivityModal";
import { WhatsAppReminderSettingsModal } from "@/components/crm/WhatsAppReminderSettingsModal";
import {
  ACTIVITY_TYPE_META,
  CrmCalendarEvent,
  CrmCalendarOverlay,
  CrmCalendarPickers,
  CrmCalendarReminder,
  buildWhatsAppQuickLink,
  crmCalendarFetch,
  formatReminderOffset,
  getActiveCrmTenantSlug,
} from "@/lib/crm-calendar-client";
import { getSignedInERPUser } from "@/lib/erp-store";

type ViewMode = "month" | "week" | "day" | "agenda";

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toDateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatTimeShort(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" });
}

function formatDateHeading(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-NG", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

function isManagerRole(role?: string): boolean {
  const r = (role || "").toLowerCase();
  return ["admin", "super_admin", "md", "general_manager", "gm", "manager", "marketer"].includes(r);
}

export default function CrmCalendarPage() {
  const [actor, setActor] = useState<{ id?: string; name?: string; email?: string; role?: string } | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());

  const [events, setEvents] = useState<CrmCalendarEvent[]>([]);
  const [overlays, setOverlays] = useState<CrmCalendarOverlay[]>([]);
  const [reminders, setReminders] = useState<CrmCalendarReminder[]>([]);
  const [pickers, setPickers] = useState<CrmCalendarPickers | undefined>(undefined);
  const [whatsappConfigured, setWhatsappConfigured] = useState(false);

  const [unreadCount, setUnreadCount] = useState(0);
  const [overdueCount, setOverdueCount] = useState(0);
  const [todayCount, setTodayCount] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [isRunningCron, setIsRunningCron] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Filters
  const [scope, setScope] = useState<"all" | "mine">("all");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showBlastsOverlay, setShowBlastsOverlay] = useState(true);
  const [showDealsOverlay, setShowDealsOverlay] = useState(true);

  // Inspector & Modals
  const [sideTab, setSideTab] = useState<"reminders" | "details">("reminders");
  const [selectedEvent, setSelectedEvent] = useState<CrmCalendarEvent | null>(null);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CrmCalendarEvent | null>(null);
  const [scheduleDefaultDate, setScheduleDefaultDate] = useState<string | undefined>(undefined);
  const [isWaModalOpen, setIsWaModalOpen] = useState(false);
  const [outcomeNotes, setOutcomeNotes] = useState("");

  useEffect(() => {
    try {
      const u = getSignedInERPUser([]);
      if (u) {
        setActor({ id: u.id, name: u.name, email: u.email, role: u.role });
        if (!isManagerRole(u.role)) setScope("mine");
      }
    } catch {}
  }, []);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  }, []);

  const loadCalendar = useCallback(async () => {
    setIsLoading(true);
    try {
      const [calRes, remRes] = await Promise.all([
        crmCalendarFetch<{
          events: CrmCalendarEvent[];
          overlays: CrmCalendarOverlay[];
          pickers?: CrmCalendarPickers;
          whatsappConfigured?: boolean;
        }>("/api/erp/crm/calendar?includeOverlays=true&includePickers=true", { actor }),
        crmCalendarFetch<{
          reminders: CrmCalendarReminder[];
          unreadCount: number;
          overdueCount: number;
          upcomingTodayCount: number;
        }>("/api/erp/crm/calendar/reminders", { actor }),
      ]);

      setEvents(calRes?.events || []);
      setOverlays(calRes?.overlays || []);
      if (calRes?.pickers) setPickers(calRes.pickers);
      setWhatsappConfigured(Boolean(calRes?.whatsappConfigured));

      setReminders(remRes?.reminders || []);
      setUnreadCount(Number(remRes?.unreadCount || 0));
      setOverdueCount(Number(remRes?.overdueCount || 0));
      setTodayCount(Number(remRes?.upcomingTodayCount || 0));
    } catch (err: any) {
      showToast("err", err?.message || "Failed to load sales calendar");
    } finally {
      setIsLoading(false);
    }
  }, [actor, showToast]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  const canManage = isManagerRole(actor?.role);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const myId = (actor?.id || "").toLowerCase();
    const myEmail = (actor?.email || "").toLowerCase();

    return events.filter((ev) => {
      if (scope === "mine" && (myId || myEmail)) {
        const isMine =
          (myId && ev.ownerId.toLowerCase() === myId) ||
          (myEmail && ev.ownerEmail.toLowerCase() === myEmail);
        if (!isMine) return false;
      }
      if (ownerFilter !== "all" && ev.ownerId.toLowerCase() !== ownerFilter.toLowerCase()) {
        return false;
      }
      if (typeFilter !== "all" && ev.activityType !== typeFilter) return false;
      if (statusFilter !== "all" && ev.status !== statusFilter) return false;
      if (q) {
        const hay = [ev.title, ev.description, ev.companyName, ev.contactName, ev.ownerName, ev.location]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, scope, ownerFilter, typeFilter, statusFilter, searchQuery, actor]);

  const visibleOverlays = useMemo(() => {
    return overlays.filter((o) => {
      if (o.type === "email_blast" && !showBlastsOverlay) return false;
      if (o.type === "deal_close" && !showDealsOverlay) return false;
      return true;
    });
  }, [overlays, showBlastsOverlay, showDealsOverlay]);

  const upcoming7DaysCount = useMemo(() => {
    const now = Date.now();
    const next7 = now + 7 * 86400_000;
    return events.filter((e) => {
      const t = new Date(e.startAt).getTime();
      return t >= now && t <= next7 && !["completed", "cancelled"].includes(e.status);
    }).length;
  }, [events]);

  // Month Grid Cells
  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: { date: Date; inMonth: boolean }[] = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      cells.push({ date: new Date(year, month, -i), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: new Date(year, month, d), inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const nextIdx = cells.length - startWeekday - daysInMonth + 1;
      cells.push({ date: new Date(year, month + 1, nextIdx), inMonth: false });
    }
    return cells;
  }, [cursorDate]);

  // Week Days
  const weekDays = useMemo(() => {
    const d = new Date(cursorDate);
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
    return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [cursorDate]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CrmCalendarEvent[]>();
    for (const ev of filteredEvents) {
      const key = toDateKey(new Date(ev.startAt));
      const list = map.get(key) || [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [filteredEvents]);

  const overlaysByDay = useMemo(() => {
    const map = new Map<string, CrmCalendarOverlay[]>();
    for (const ov of visibleOverlays) {
      const key = toDateKey(new Date(ov.date));
      const list = map.get(key) || [];
      list.push(ov);
      map.set(key, list);
    }
    return map;
  }, [visibleOverlays]);

  const todayKey = toDateKey(new Date());

  const navigateCursor = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === "month") next.setMonth(next.getMonth() + dir);
    else if (viewMode === "week") next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setCursorDate(next);
  };

  const openNewEvent = (dateKey?: string) => {
    setEditingEvent(null);
    setScheduleDefaultDate(dateKey);
    setIsScheduleOpen(true);
  };

  const handleSelectEvent = (ev: CrmCalendarEvent) => {
    setSelectedEvent(ev);
    setOutcomeNotes(ev.outcomeNotes || "");
    setSideTab("details");
  };

  const handleCompleteEvent = async (ev: CrmCalendarEvent) => {
    try {
      await crmCalendarFetch("/api/erp/crm/calendar", {
        method: "PATCH",
        actor,
        body: { id: ev.id, action: "complete", outcomeNotes },
      });
      showToast("ok", `Marked "${ev.title}" as completed.`);
      await loadCalendar();
      if (selectedEvent?.id === ev.id) {
        setSelectedEvent({ ...ev, status: "completed", outcomeNotes });
      }
    } catch (err: any) {
      showToast("err", err?.message || "Failed to complete activity");
    }
  };

  const handleSnoozeEvent = async (ev: CrmCalendarEvent, minutes: number) => {
    try {
      await crmCalendarFetch("/api/erp/crm/calendar", {
        method: "PATCH",
        actor,
        body: { id: ev.id, action: "snooze", snoozeMinutes: minutes },
      });
      showToast("ok", `Snoozed reminder by ${minutes >= 60 ? `${minutes / 60}h` : `${minutes}m`}.`);
      await loadCalendar();
    } catch (err: any) {
      showToast("err", err?.message || "Failed to snooze reminder");
    }
  };

  const handleDeleteEvent = async (ev: CrmCalendarEvent) => {
    if (!confirm(`Delete "${ev.title}" and all its reminders?`)) return;
    try {
      await crmCalendarFetch(`/api/erp/crm/calendar?id=${encodeURIComponent(ev.id)}`, {
        method: "DELETE",
        actor,
      });
      showToast("ok", "Activity deleted.");
      if (selectedEvent?.id === ev.id) {
        setSelectedEvent(null);
        setSideTab("reminders");
      }
      await loadCalendar();
    } catch (err: any) {
      showToast("err", err?.message || "Failed to delete activity");
    }
  };

  const handleMarkReminderRead = async (reminderId: string) => {
    try {
      await crmCalendarFetch("/api/erp/crm/calendar/reminders", {
        method: "PATCH",
        actor,
        body: { reminderId, action: "read" },
      });
      await loadCalendar();
    } catch {}
  };

  const handleMarkAllRead = async () => {
    try {
      await crmCalendarFetch("/api/erp/crm/calendar/reminders", {
        method: "PATCH",
        actor,
        body: { action: "read_all" },
      });
      showToast("ok", "All in-app reminders marked as read.");
      await loadCalendar();
    } catch {}
  };

  const handleRunCronNow = async () => {
    setIsRunningCron(true);
    try {
      const res = await crmCalendarFetch<{
        overdueFlagged: number;
        inAppActivated: number;
        emailsSent: number;
        whatsappsSent: number;
        failed: number;
      }>("/api/erp/crm/calendar/cron", { method: "POST", actor });
      showToast(
        "ok",
        `Processed reminders: ${res.inAppActivated} in-app, ${res.emailsSent} email, ${res.whatsappsSent} WhatsApp (${res.overdueFlagged} overdue flagged${res.failed ? `, ${res.failed} failed` : ""}).`
      );
      await loadCalendar();
    } catch (err: any) {
      showToast("err", err?.message || "Reminder dispatch failed");
    } finally {
      setIsRunningCron(false);
    }
  };

  const downloadIcs = (eventId: string) => {
    const slug = getActiveCrmTenantSlug();
    const url = `/api/erp/crm/calendar/ics?id=${encodeURIComponent(eventId)}${slug ? `&tenant=${encodeURIComponent(slug)}` : ""}`;
    window.open(url, "_blank");
  };

  const headerPeriodLabel = useMemo(() => {
    if (viewMode === "month") {
      return cursorDate.toLocaleDateString("en-NG", { month: "long", year: "numeric" });
    }
    if (viewMode === "week") {
      const s = weekDays[0];
      const e = weekDays[6];
      return `${s.toLocaleDateString("en-NG", { month: "short", day: "numeric" })} – ${e.toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}`;
    }
    return cursorDate.toLocaleDateString("en-NG", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  }, [viewMode, cursorDate, weekDays]);

  return (
    <ErpAdminShell
      title="Sales Activity Calendar"
      subtitle="Plan sales calls, demos, follow-ups, and automated In-App, Email & WhatsApp reminders."
    >
      <div className="space-y-5">
        {/* Toast */}
        {toastMsg && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
              toastMsg.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            <span>{toastMsg.text}</span>
            <button onClick={() => setToastMsg(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Header Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <NexaButton variant="primary" size="sm" onClick={() => openNewEvent()}>
              <Plus className="w-4 h-4 mr-1.5" /> Schedule Activity
            </NexaButton>
            {canManage && (
              <NexaButton variant="secondary" size="sm" onClick={() => setIsWaModalOpen(true)}>
                <MessageSquare className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                WhatsApp Setup
                <span
                  className={`ml-2 w-2 h-2 rounded-full ${
                    whatsappConfigured ? "bg-emerald-500" : "bg-amber-400"
                  }`}
                />
              </NexaButton>
            )}
            <NexaButton variant="secondary" size="sm" onClick={handleRunCronNow} disabled={isRunningCron}>
              <Play className={`w-3.5 h-3.5 mr-1.5 ${isRunningCron ? "animate-spin" : ""}`} />
              {isRunningCron ? "Running..." : "Run Due Reminders"}
            </NexaButton>
          </div>

          <button
            type="button"
            onClick={loadCalendar}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <NexaCard padding="md" className="border-slate-200">
            <p className="text-[11px] font-semibold text-slate-500">Today&apos;s Activities</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{todayCount}</p>
          </NexaCard>
          <NexaCard padding="md" className="border-slate-200">
            <p className="text-[11px] font-semibold text-slate-500">Next 7 Days</p>
            <p className="text-2xl font-extrabold text-[#1A56DB] mt-1">{upcoming7DaysCount}</p>
          </NexaCard>
          <NexaCard padding="md" className="border-slate-200">
            <p className="text-[11px] font-semibold text-slate-500">Overdue</p>
            <p className="text-2xl font-extrabold text-rose-600 mt-1">{overdueCount}</p>
          </NexaCard>
          <NexaCard padding="md" className="border-slate-200">
            <p className="text-[11px] font-semibold text-slate-500">Unread Reminders</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{unreadCount}</p>
          </NexaCard>
        </div>

        {/* Main Layout: Calendar + Inspector */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT: Calendar Workspace */}
          <div className="xl:col-span-8 space-y-4">
            <NexaCard padding="md" className="space-y-4">
              {/* Navigation & View Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigateCursor(-1)}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCursorDate(new Date())}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateCursor(1)}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 ml-2">
                    {headerPeriodLabel}
                  </h2>
                </div>

                <div className="flex items-center bg-slate-100 p-1 rounded-xl">
                  {(["month", "week", "day", "agenda"] as ViewMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setViewMode(mode)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold capitalize cursor-pointer transition-all ${
                        viewMode === mode
                          ? "bg-white text-[#1A56DB] shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filters Row */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search activities, company, contact..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                </div>

                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as "all" | "mine")}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="all">All Sales Team</option>
                  <option value="mine">My Schedule</option>
                </select>

                {canManage && pickers?.reps && pickers.reps.length > 0 && (
                  <select
                    value={ownerFilter}
                    onChange={(e) => setOwnerFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold max-w-[150px]"
                  >
                    <option value="all">All Reps</option>
                    {pickers.reps.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="all">All Types</option>
                  {Object.entries(ACTIVITY_TYPE_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="all">All Statuses</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="rescheduled">Rescheduled</option>
                  <option value="overdue">Overdue</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>

                <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600 ml-auto">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showBlastsOverlay}
                      onChange={(e) => setShowBlastsOverlay(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Email Blasts
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showDealsOverlay}
                      onChange={(e) => setShowDealsOverlay(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Deal Close Dates
                  </label>
                </div>
              </div>

              {/* MONTH VIEW */}
              {viewMode === "month" && (
                <div>
                  <div className="grid grid-cols-7 gap-1 mb-1">
                    {DAYS_OF_WEEK.map((d) => (
                      <div key={d} className="text-center text-[11px] font-bold text-slate-500 py-1.5">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {monthCells.map((cell, idx) => {
                      const key = toDateKey(cell.date);
                      const isToday = key === todayKey;
                      const dayEvents = eventsByDay.get(key) || [];
                      const dayOverlays = overlaysByDay.get(key) || [];
                      return (
                        <div
                          key={idx}
                          onClick={() => openNewEvent(key)}
                          className={`min-h-[100px] p-1.5 rounded-xl border transition-colors cursor-pointer flex flex-col gap-1 ${
                            cell.inMonth
                              ? isToday
                                ? "bg-blue-50/60 border-[#1A56DB]/50"
                                : "bg-white border-slate-200 hover:border-slate-300"
                              : "bg-slate-50/60 border-slate-100 text-slate-400"
                          }`}
                        >
                          <div className="flex items-center justify-between px-0.5">
                            <span
                              className={`text-[11px] font-bold w-5 h-5 flex items-center justify-center rounded-full ${
                                isToday ? "bg-[#1A56DB] text-white" : ""
                              }`}
                            >
                              {cell.date.getDate()}
                            </span>
                            {(dayEvents.length > 0 || dayOverlays.length > 0) && (
                              <span className="text-[10px] font-semibold text-slate-400">
                                {dayEvents.length + dayOverlays.length}
                              </span>
                            )}
                          </div>

                          <div className="space-y-1 overflow-hidden">
                            {dayEvents.slice(0, 3).map((ev) => {
                              const meta = ACTIVITY_TYPE_META[ev.activityType] || ACTIVITY_TYPE_META.task;
                              return (
                                <button
                                  key={ev.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectEvent(ev);
                                  }}
                                  className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] font-semibold truncate cursor-pointer ${
                                    ev.status === "overdue"
                                      ? "bg-rose-50 text-rose-700 border border-rose-200"
                                      : ev.status === "completed"
                                      ? "bg-slate-100 text-slate-500 line-through"
                                      : meta.chipClass
                                  }`}
                                >
                                  {!ev.allDay && `${formatTimeShort(ev.startAt)} `}
                                  {ev.title}
                                </button>
                              );
                            })}
                            {dayOverlays.slice(0, 1).map((ov) => (
                              <Link
                                key={ov.id}
                                href={ov.href}
                                onClick={(e) => e.stopPropagation()}
                                className={`block px-1.5 py-0.5 rounded text-[10px] font-semibold truncate ${
                                  ov.type === "email_blast"
                                    ? "bg-pink-50 text-pink-700 border border-dashed border-pink-300"
                                    : "bg-amber-50 text-amber-800 border border-dashed border-amber-300"
                                }`}
                              >
                                {ov.type === "email_blast" ? "✉ " : "★ "}
                                {ov.title}
                              </Link>
                            ))}
                            {dayEvents.length > 3 && (
                              <div className="text-[10px] font-bold text-slate-500 pl-1">
                                +{dayEvents.length - 3} more
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* WEEK VIEW */}
              {viewMode === "week" && (
                <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
                  {weekDays.map((day) => {
                    const key = toDateKey(day);
                    const isToday = key === todayKey;
                    const dayEvents = eventsByDay.get(key) || [];
                    return (
                      <div
                        key={key}
                        className={`rounded-xl border p-2 min-h-[240px] flex flex-col gap-2 ${
                          isToday ? "bg-blue-50/50 border-[#1A56DB]/50" : "bg-white border-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                          <div>
                            <p className="text-[10px] font-bold uppercase text-slate-500">
                              {DAYS_OF_WEEK[day.getDay()]}
                            </p>
                            <p className={`text-sm font-extrabold ${isToday ? "text-[#1A56DB]" : "text-slate-900"}`}>
                              {day.getDate()}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openNewEvent(key)}
                            className="p-1 rounded-md hover:bg-slate-100 text-slate-500 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {dayEvents.map((ev) => {
                            const meta = ACTIVITY_TYPE_META[ev.activityType] || ACTIVITY_TYPE_META.task;
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => handleSelectEvent(ev)}
                                className={`w-full text-left p-2 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                  ev.status === "overdue"
                                    ? "bg-rose-50 text-rose-700 border border-rose-200"
                                    : meta.chipClass
                                }`}
                              >
                                <p className="text-[10px] opacity-80">{ev.allDay ? "All day" : formatTimeShort(ev.startAt)}</p>
                                <p className="leading-snug mt-0.5">{ev.title}</p>
                              </button>
                            );
                          })}
                          {dayEvents.length === 0 && (
                            <p className="text-[10px] text-slate-400 text-center py-6">No activities</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* DAY VIEW */}
              {viewMode === "day" && (
                <div className="space-y-2">
                  {(eventsByDay.get(toDateKey(cursorDate)) || []).map((ev) => {
                    const meta = ACTIVITY_TYPE_META[ev.activityType] || ACTIVITY_TYPE_META.task;
                    return (
                      <div
                        key={ev.id}
                        onClick={() => handleSelectEvent(ev)}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-[#1A56DB] transition-all cursor-pointer flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                            <span className="text-xs font-bold text-slate-500">
                              {ev.allDay ? "All day" : `${formatTimeShort(ev.startAt)} – ${formatTimeShort(ev.endAt)}`}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900">{ev.title}</h4>
                          <p className="text-xs text-slate-500">
                            {[ev.companyName, ev.contactName, ev.ownerName].filter(Boolean).join(" • ")}
                          </p>
                        </div>
                        <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-lg bg-slate-100 text-slate-700">
                          {ev.status}
                        </span>
                      </div>
                    );
                  })}
                  {(eventsByDay.get(toDateKey(cursorDate)) || []).length === 0 && (
                    <div className="py-14 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                      No activities scheduled for this day.
                      <div className="mt-3">
                        <NexaButton variant="primary" size="sm" onClick={() => openNewEvent(toDateKey(cursorDate))}>
                          <Plus className="w-3.5 h-3.5 mr-1" /> Schedule Activity
                        </NexaButton>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* AGENDA VIEW */}
              {viewMode === "agenda" && (
                <div className="space-y-2.5">
                  {filteredEvents.map((ev) => {
                    const meta = ACTIVITY_TYPE_META[ev.activityType] || ACTIVITY_TYPE_META.task;
                    return (
                      <div
                        key={ev.id}
                        onClick={() => handleSelectEvent(ev)}
                        className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-[#1A56DB] transition-all cursor-pointer flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                ev.status === "overdue"
                                  ? "bg-rose-100 text-rose-700"
                                  : ev.status === "completed"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {ev.status}
                            </span>
                            <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                              <CalendarIcon className="w-3 h-3" /> {formatDateHeading(ev.startAt)} •{" "}
                              {ev.allDay ? "All day" : formatTimeShort(ev.startAt)}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900">{ev.title}</h4>
                          <p className="text-xs text-slate-500">
                            {[ev.companyName, ev.contactName, ev.ownerName].filter(Boolean).join(" • ")}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-semibold">
                          {ev.reminderChannels.includes("in_app") && <Bell className="w-3.5 h-3.5 text-blue-600" />}
                          {ev.reminderChannels.includes("email") && <Mail className="w-3.5 h-3.5 text-indigo-600" />}
                          {ev.reminderChannels.includes("whatsapp") && <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />}
                        </div>
                      </div>
                    );
                  })}
                  {filteredEvents.length === 0 && (
                    <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                      No matching sales activities found.
                    </div>
                  )}
                </div>
              )}
            </NexaCard>
          </div>

          {/* RIGHT: Reminders & Selected Activity Inspector */}
          <div className="xl:col-span-4 space-y-4">
            <NexaCard padding="md" className="space-y-4">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSideTab("reminders")}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 ${
                    sideTab === "reminders" ? "bg-white text-[#1A56DB] shadow-xs" : "text-slate-600"
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" /> Reminders
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
                      {unreadCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab("details")}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    sideTab === "details" ? "bg-white text-[#1A56DB] shadow-xs" : "text-slate-600"
                  }`}
                >
                  Selected Activity
                </button>
              </div>

              {sideTab === "reminders" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-800">Due &amp; Upcoming Queue</p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-bold text-[#1A56DB] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                    {reminders.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500">
                        <Bell className="w-7 h-7 mx-auto mb-2 opacity-20" />
                        No scheduled reminders yet.
                      </div>
                    ) : (
                      reminders.map((rem) => (
                        <div
                          key={rem.id}
                          className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                            rem.status === "failed"
                              ? "bg-rose-50 border-rose-200"
                              : rem.channel === "in_app" && rem.status === "sent"
                              ? "bg-blue-50/60 border-blue-200"
                              : "bg-white border-slate-200"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="uppercase text-[10px] font-extrabold tracking-wider text-slate-600">
                              {rem.channel.replace("_", " ")} • {rem.status}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {formatTimeShort(rem.scheduledFor)}
                            </span>
                          </div>
                          <p className="font-bold text-slate-900 leading-snug">{rem.eventTitle}</p>
                          <p className="text-[11px] text-slate-600">
                            {rem.companyName || rem.contactName || formatReminderOffset(rem.offsetMinutes)}
                          </p>
                          {rem.errorMessage && (
                            <p className="text-[10px] text-rose-700 font-medium flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" /> {rem.errorMessage}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {rem.channel === "in_app" && rem.status === "sent" && (
                              <button
                                type="button"
                                onClick={() => handleMarkReminderRead(rem.id)}
                                className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-700 hover:border-[#1A56DB] cursor-pointer"
                              >
                                Mark Read
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const found = events.find((e) => e.id === rem.eventId);
                                if (found) handleSelectEvent(found);
                              }}
                              className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-[#1A56DB] hover:bg-blue-50 cursor-pointer"
                            >
                              Open
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : selectedEvent ? (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          (ACTIVITY_TYPE_META[selectedEvent.activityType] || ACTIVITY_TYPE_META.task).badgeClass
                        }`}
                      >
                        {(ACTIVITY_TYPE_META[selectedEvent.activityType] || ACTIVITY_TYPE_META.task).label}
                      </span>
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {selectedEvent.status}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900">{selectedEvent.title}</h3>
                    <p className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#1A56DB]" />
                      {formatDateHeading(selectedEvent.startAt)} •{" "}
                      {selectedEvent.allDay
                        ? "All day"
                        : `${formatTimeShort(selectedEvent.startAt)} – ${formatTimeShort(selectedEvent.endAt)}`}
                    </p>
                  </div>

                  <div className="space-y-2 text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200">
                    {(selectedEvent.companyName || selectedEvent.contactName) && (
                      <p>
                        <span className="font-bold">Account / Contact:</span>{" "}
                        {[selectedEvent.companyName, selectedEvent.contactName].filter(Boolean).join(" — ")}
                      </p>
                    )}
                    <p className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      {selectedEvent.ownerName || "Unassigned"}
                    </p>
                    {selectedEvent.location && (
                      <p className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {selectedEvent.location}
                      </p>
                    )}
                    {selectedEvent.meetingLink && (
                      <a
                        href={selectedEvent.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-[#1A56DB] font-semibold hover:underline"
                      >
                        <Video className="w-3.5 h-3.5" /> Join Meeting <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <p className="text-[11px] text-slate-500 pt-1">
                      Reminders: {selectedEvent.reminderOffsets.map(formatReminderOffset).join(", ")} via{" "}
                      {selectedEvent.reminderChannels.map((c) => c.replace("_", " ")).join(", ")}
                    </p>
                  </div>

                  {selectedEvent.description && (
                    <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {selectedEvent.description}
                    </div>
                  )}

                  {selectedEvent.status !== "completed" && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Outcome Notes (on completion)
                      </label>
                      <textarea
                        value={outcomeNotes}
                        onChange={(e) => setOutcomeNotes(e.target.value)}
                        rows={2}
                        placeholder="Summary of call/meeting outcome & next step..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs resize-none"
                      />
                      <NexaButton
                        variant="primary"
                        size="sm"
                        className="w-full"
                        onClick={() => handleCompleteEvent(selectedEvent)}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Mark Completed
                      </NexaButton>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold text-slate-500">Snooze:</span>
                        <button
                          type="button"
                          onClick={() => handleSnoozeEvent(selectedEvent, 15)}
                          className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[10px] font-bold hover:border-[#1A56DB] cursor-pointer"
                        >
                          +15m
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSnoozeEvent(selectedEvent, 60)}
                          className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[10px] font-bold hover:border-[#1A56DB] cursor-pointer"
                        >
                          +1h
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSnoozeEvent(selectedEvent, 1440)}
                          className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[10px] font-bold hover:border-[#1A56DB] cursor-pointer"
                        >
                          +1d
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Quick Actions */}
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEvent(selectedEvent);
                        setIsScheduleOpen(true);
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadIcs(selectedEvent.id)}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> .ics
                    </button>
                    <a
                      href={buildWhatsAppQuickLink(selectedEvent)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-700 hover:bg-emerald-100 flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(selectedEvent)}
                      className="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  Click any activity on the calendar to inspect details, complete, snooze, export `.ics`, or send on WhatsApp.
                </div>
              )}
            </NexaCard>
          </div>
        </div>
      </div>

      {/* Schedule / Edit Modal */}
      <ScheduleActivityModal
        isOpen={isScheduleOpen}
        onClose={() => {
          setIsScheduleOpen(false);
          setEditingEvent(null);
        }}
        onSaved={(ev) => {
          showToast("ok", editingEvent ? `Updated "${ev.title}".` : `Scheduled "${ev.title}".`);
          setSelectedEvent(ev);
          setSideTab("details");
          loadCalendar();
        }}
        initialEvent={editingEvent}
        defaultDate={scheduleDefaultDate}
        pickers={pickers}
        actor={actor}
        whatsappConfigured={whatsappConfigured}
      />

      {/* WhatsApp Cloud API Setup Modal */}
      <WhatsAppReminderSettingsModal
        isOpen={isWaModalOpen}
        onClose={() => setIsWaModalOpen(false)}
        onSaved={(configured) => setWhatsappConfigured(configured)}
        actor={actor}
      />
    </ErpAdminShell>
  );
}
