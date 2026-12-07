"use client";

import React from "react";
import { ChevronLeft, ChevronRight, Edit3, Trash2 } from "lucide-react";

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
  category?: string;
  categoryLabel?: string;
  categoryColor?: string;
  tags?: string[];
  resolvedTags?: { name: string; color: string }[];
  status?: string;
  visibility?: string;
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
}: HrCalendarGridProps) {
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
                  <div className="space-y-1">
                    {dayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          borderLeft: `3px solid ${ev.categoryColor || "#2563EB"}`,
                          backgroundColor: ev.status === "draft" ? "#FEF3C7" : `${ev.categoryColor || "#2563EB"}18`,
                        }}
                        className="px-1.5 py-0.5 rounded text-[11px] font-medium flex items-center justify-between gap-1 text-slate-900"
                        title={ev.title}
                      >
                        <span className="truncate flex items-center gap-1">
                          {ev.resolvedTags && ev.resolvedTags.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              {ev.resolvedTags.slice(0, 3).map((t) => (
                                <span
                                  key={t.name}
                                  style={{ backgroundColor: t.color }}
                                  className="w-1.5 h-1.5 rounded-full inline-block"
                                  title={t.name}
                                />
                              ))}
                            </span>
                          )}
                          <span className="truncate">{ev.title}</span>
                        </span>
                        {canManage && (
                          <span className="flex items-center gap-0.5 shrink-0">
                            {onEditEvent && (
                              <button type="button" onClick={() => onEditEvent(ev)} className="hover:text-blue-700">
                                <Edit3 className="w-2.5 h-2.5" />
                              </button>
                            )}
                            {onDeleteEvent && (
                              <button type="button" onClick={() => onDeleteEvent(ev.id)} className="hover:text-rose-700">
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </span>
                        )}
                      </div>
                    ))}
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
    </div>
  );
}
