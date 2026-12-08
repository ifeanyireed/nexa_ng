"use client";

import React, { useState } from "react";
import { ChevronLeft, ChevronRight, X, Clock, Users, Bell, Repeat, Edit3, Trash2, CheckCircle2 } from "lucide-react";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_SHORT = ["S", "M", "T", "W", "T", "F", "S"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export interface CalendarGridEvent {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  category?: string;
  categoryLabel?: string;
  categoryColor?: string;
  tags?: string[];
  resolvedTags?: { name: string; color: string }[];
  status?: string;
  visibility?: string;
  targetDepartment?: string;
  recurrence?: string;
  reminderDaysBefore?: number;
  description?: string;
}

interface HrCalendarGridProps {
  year: number;
  month: number; // 0-11
  mode: "month" | "annual";
  events: CalendarGridEvent[];
  canManage?: boolean;
  onMonthChange: (year: number, month: number) => void;
  onModeChange: (mode: "month" | "annual") => void;
  onSelectDate?: (isoDate: string) => void;
  onEditEvent?: (ev: CalendarGridEvent) => void;
  onDeleteEvent?: (id: string) => void;
  onToggleStatus?: (ev: CalendarGridEvent) => void;
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function toIso(y: number, m: number, d: number) {
  return `${y}-${pad2(m + 1)}-${pad2(d)}`;
}

function buildMonthCells(year: number, month: number) {
  const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const cells: { date: string; day: number; inMonth: boolean }[] = [];

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const prevM = month === 0 ? 11 : month - 1;
    const prevY = month === 0 ? year - 1 : year;
    cells.push({ date: toIso(prevY, prevM, d), day: d, inMonth: false });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: toIso(year, month, d), day: d, inMonth: true });
  }

  const remaining = (7 - (cells.length % 7)) % 7;
  for (let d = 1; d <= remaining; d++) {
    const nextM = month === 11 ? 0 : month + 1;
    const nextY = month === 11 ? year + 1 : year;
    cells.push({ date: toIso(nextY, nextM, d), day: d, inMonth: false });
  }

  return cells;
}

export function HrCalendarGrid({
  year,
  month,
  mode,
  events,
  canManage = false,
  onMonthChange,
  onModeChange,
  onSelectDate,
  onEditEvent,
  onDeleteEvent,
  onToggleStatus,
}: HrCalendarGridProps) {
  const [activeEvent, setActiveEvent] = useState<CalendarGridEvent | null>(null);
  const todayIso = new Date().toISOString().slice(0, 10);

  const eventsOnDate = (iso: string) =>
    events.filter((ev) => ev.startDate <= iso && (ev.endDate || ev.startDate) >= iso);

  const goPrev = () => {
    if (mode === "annual") {
      onMonthChange(year - 1, month);
    } else if (month === 0) {
      onMonthChange(year - 1, 11);
    } else {
      onMonthChange(year, month - 1);
    }
  };

  const goNext = () => {
    if (mode === "annual") {
      onMonthChange(year + 1, month);
    } else if (month === 11) {
      onMonthChange(year + 1, 0);
    } else {
      onMonthChange(year, month + 1);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-card)] overflow-hidden">
      {/* Calendar Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrev}
            className="p-1.5 rounded-lg border border-[var(--nexa-border)] hover:bg-[var(--nexa-bg-card)]"
            aria-label="Previous"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h3 className="text-sm font-bold min-w-[150px] text-center">
            {mode === "annual" ? `${year} Annual Calendar` : `${MONTHS[month]} ${year}`}
          </h3>
          <button
            type="button"
            onClick={goNext}
            className="p-1.5 rounded-lg border border-[var(--nexa-border)] hover:bg-[var(--nexa-bg-card)]"
            aria-label="Next"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              onMonthChange(now.getFullYear(), now.getMonth());
            }}
            className="px-2.5 py-1 rounded-lg border border-[var(--nexa-border)] text-xs font-semibold hover:bg-[var(--nexa-bg-card)]"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onModeChange("month")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              mode === "month"
                ? "bg-blue-600 text-white border-blue-600"
                : "border-[var(--nexa-border)] hover:bg-[var(--nexa-bg-card)]"
            }`}
          >
            Month View
          </button>
          <button
            type="button"
            onClick={() => onModeChange("annual")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              mode === "annual"
                ? "bg-blue-600 text-white border-blue-600"
                : "border-[var(--nexa-border)] hover:bg-[var(--nexa-bg-card)]"
            }`}
          >
            Annual View (12 Months)
          </button>
        </div>
      </div>

      {mode === "month" ? (
        <div>
          {/* Weekday Row */}
          <div className="grid grid-cols-7 border-b border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)]">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="py-2 text-center text-[11px] font-bold uppercase tracking-wider text-[var(--nexa-text-secondary)]">
                {wd}
              </div>
            ))}
          </div>

          {/* Month Days Grid (Weeks x 7 Days) */}
          <div className="grid grid-cols-7">
            {buildMonthCells(year, month).map((cell, idx) => {
              const dayEvents = eventsOnDate(cell.date);
              const isToday = cell.date === todayIso;
              return (
                <div
                  key={`${cell.date}-${idx}`}
                  onClick={() => onSelectDate?.(cell.date)}
                  className={`min-h-[96px] p-1.5 border-b border-r border-[var(--nexa-border)] transition-colors ${
                    cell.inMonth ? "bg-[var(--nexa-bg-card)]" : "bg-[var(--nexa-bg-surface)]/50 opacity-55"
                  } ${onSelectDate ? "cursor-pointer hover:bg-blue-50/40" : ""}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                        isToday
                          ? "bg-blue-600 text-white"
                          : cell.inMonth
                          ? "text-[var(--nexa-text-primary)]"
                          : "text-[var(--nexa-text-secondary)]"
                      }`}
                    >
                      {cell.day}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {dayEvents.map((ev) => {
                      const baseColor = ev.status === "draft" ? "#F59E0B" : ev.categoryColor || "#2563EB";
                      return (
                        <div
                          key={ev.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveEvent(ev);
                          }}
                          style={{
                            background: `linear-gradient(155deg, ${baseColor}10 0%, ${baseColor}2E 100%)`,
                            borderColor: `${baseColor}33`,
                          }}
                          className="p-2 rounded-lg border shadow-xs text-[11px] leading-snug text-slate-900 space-y-1.5 cursor-pointer hover:shadow-sm transition-shadow"
                        >
                          <div className="font-semibold break-words whitespace-normal">
                            {ev.title}
                          </div>
                          {ev.resolvedTags && ev.resolvedTags.length > 0 && (
                            <div className="flex items-center -space-x-1">
                              {ev.resolvedTags.map((t) => (
                                <span
                                  key={t.name}
                                  style={{ backgroundColor: t.color }}
                                  className="w-3.5 h-3.5 rounded-full ring-2 ring-white inline-block"
                                  title={t.name}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Annual 12-Month Mini-Calendar Grid */
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {MONTHS.map((mName, mIdx) => {
            const cells = buildMonthCells(year, mIdx);
            const monthPrefix = `${year}-${pad2(mIdx + 1)}`;
            const monthEventCount = events.filter(
              (ev) => ev.startDate.startsWith(monthPrefix) || (ev.endDate || "").startsWith(monthPrefix)
            ).length;

            return (
              <div
                key={mName}
                className="rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] p-3"
              >
                <div className="flex items-center justify-between mb-2">
                  <button
                    type="button"
                    onClick={() => {
                      onMonthChange(year, mIdx);
                      onModeChange("month");
                    }}
                    className="text-xs font-bold uppercase tracking-wider text-blue-600 hover:underline"
                  >
                    {mName} {year}
                  </button>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--nexa-bg-card)] border border-[var(--nexa-border)]">
                    {monthEventCount} {monthEventCount === 1 ? "event" : "events"}
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-0.5 mb-1">
                  {WEEKDAYS_SHORT.map((w, i) => (
                    <div key={i} className="text-center text-[10px] font-bold text-[var(--nexa-text-secondary)]">
                      {w}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-0.5">
                  {cells.map((cell, cIdx) => {
                    const dayEvents = cell.inMonth ? eventsOnDate(cell.date) : [];
                    const isToday = cell.date === todayIso;
                    return (
                      <button
                        key={`${cell.date}-${cIdx}`}
                        type="button"
                        onClick={() => {
                          if (cell.inMonth) {
                            onMonthChange(year, mIdx);
                            onSelectDate?.(cell.date);
                          }
                        }}
                        title={dayEvents.map((e) => e.title).join(", ") || cell.date}
                        className={`h-7 rounded flex flex-col items-center justify-center text-[11px] font-medium relative ${
                          !cell.inMonth
                            ? "opacity-25 cursor-default"
                            : isToday
                            ? "bg-blue-600 text-white font-bold"
                            : dayEvents.length > 0
                            ? "bg-blue-100 text-blue-900 font-bold hover:bg-blue-200"
                            : "hover:bg-[var(--nexa-bg-card)]"
                        }`}
                      >
                        <span>{cell.day}</span>
                        {dayEvents.length > 0 && !isToday && (
                          <span className="w-1 h-1 rounded-full bg-blue-600 absolute bottom-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Event Detail & Config Modal */}
      {activeEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setActiveEvent(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    style={{
                      backgroundColor: `${activeEvent.categoryColor || "#2563EB"}1A`,
                      color: activeEvent.categoryColor || "#2563EB",
                      borderColor: `${activeEvent.categoryColor || "#2563EB"}40`,
                    }}
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                  >
                    {activeEvent.categoryLabel || activeEvent.category || "Event"}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-slate-100 text-slate-700">
                    {activeEvent.status || "published"}
                  </span>
                </div>
                <h3 className="text-base font-extrabold text-[var(--nexa-text-primary)]">{activeEvent.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveEvent(null)}
                className="p-1.5 rounded-lg hover:bg-[var(--nexa-bg-card)] text-[var(--nexa-text-secondary)]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              {activeEvent.description ? (
                <p className="text-xs text-[var(--nexa-text-secondary)] leading-relaxed whitespace-pre-wrap">
                  {activeEvent.description}
                </p>
              ) : (
                <p className="text-xs italic text-[var(--nexa-text-secondary)]">No description provided.</p>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded-lg bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[var(--nexa-text-secondary)]">Date &amp; Time</div>
                    <div className="font-semibold">
                      {activeEvent.startDate}{activeEvent.endDate && activeEvent.endDate !== activeEvent.startDate ? ` → ${activeEvent.endDate}` : ""}
                    </div>
                    {(activeEvent.startTime || activeEvent.endTime) && (
                      <div className="text-[11px] text-[var(--nexa-text-secondary)]">{activeEvent.startTime} – {activeEvent.endTime}</div>
                    )}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[var(--nexa-text-secondary)]">Visibility</div>
                    <div className="font-semibold capitalize">{(activeEvent.visibility || "company_wide").replace(/_/g, " ")}</div>
                    {activeEvent.targetDepartment && (
                      <div className="text-[11px] text-[var(--nexa-text-secondary)]">{activeEvent.targetDepartment}</div>
                    )}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-purple-600 shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[var(--nexa-text-secondary)]">Recurrence</div>
                    <div className="font-semibold capitalize">{activeEvent.recurrence || "none"}</div>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[var(--nexa-text-secondary)]">Reminder</div>
                    <div className="font-semibold">{activeEvent.reminderDaysBefore ?? 1} day(s) before</div>
                  </div>
                </div>
              </div>

              {activeEvent.resolvedTags && activeEvent.resolvedTags.length > 0 && (
                <div>
                  <div className="text-[10px] font-bold uppercase text-[var(--nexa-text-secondary)] mb-1.5">Tags</div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeEvent.resolvedTags.map((t) => (
                      <span
                        key={t.name}
                        style={{
                          backgroundColor: `${t.color}20`,
                          color: t.color,
                          borderColor: `${t.color}40`,
                        }}
                        className="px-2.5 py-0.5 rounded-full text-xs font-bold border inline-flex items-center gap-1.5"
                      >
                        <span style={{ backgroundColor: t.color }} className="w-2 h-2 rounded-full" />
                        {t.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50">
              {canManage && onToggleStatus && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleStatus(activeEvent);
                    setActiveEvent(null);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[var(--nexa-border)] text-xs font-semibold hover:bg-[var(--nexa-bg-card)] inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  {activeEvent.status === "published" ? "Move to Draft" : "Publish"}
                </button>
              )}
              {canManage && onEditEvent && (
                <button
                  type="button"
                  onClick={() => {
                    onEditEvent(activeEvent);
                    setActiveEvent(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 inline-flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit Event
                </button>
              )}
              {canManage && onDeleteEvent && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEvent(activeEvent.id);
                    setActiveEvent(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveEvent(null)}
                className="px-3 py-1.5 rounded-lg border border-[var(--nexa-border)] text-xs font-semibold hover:bg-[var(--nexa-bg-card)]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
