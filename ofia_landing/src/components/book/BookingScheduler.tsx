"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ArrowRight,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaCard } from "@/components/nexa/NexaCard";
import {
  AvailableSlot,
  COMMON_TIMEZONES,
  DEMO_SESSION_TYPES,
  DemoSessionType,
  INDUSTRY_OPTIONS,
  MEETING_CHANNEL_OPTIONS,
  PRODUCT_INTEREST_OPTIONS,
  TEAM_SIZE_OPTIONS,
  formatFullDateTimeInTimeZone,
  formatTimeInTimeZone,
  getDateKeyInTimeZone,
  isValidTimeZone,
} from "@/lib/booking-config";

interface ConfirmedBookingResponse {
  booking: {
    id: string;
    bookingRef: string;
    sessionType: string;
    sessionTitle: string;
    durationMinutes: number;
    startUtc: string;
    endUtc: string;
    timezone: string;
    fullName: string;
    email: string;
    phone: string;
    companyName: string;
    industry: string;
    teamSize: string;
    meetingChannel: string;
    productsInterest: string;
    guestEmails: string[];
    notes: string;
    salesNotified: boolean;
    leadNotified: boolean;
  };
  calendarLinks: {
    google: string;
    outlook: string;
    office365: string;
    yahoo: string;
    icsUrl: string;
  };
  icsContent: string;
  emailNotification?: {
    salesSent: boolean;
    leadSent: boolean;
    warning?: string;
  };
}

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

function shiftMonth(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 15, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatReadableDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export function BookingScheduler() {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Calendar & Slot Selection
  const [selectedSession, setSelectedSession] = useState<DemoSessionType>(
    DEMO_SESSION_TYPES[0]
  );
  const [timezone, setTimezone] = useState<string>("Africa/Lagos");
  const [use24h, setUse24h] = useState<boolean>(false);
  const [liveClock, setLiveClock] = useState<string>("");

  const [currentMonth, setCurrentMonth] = useState<string>(() =>
    getDateKeyInTimeZone(new Date(), "Africa/Lagos").slice(0, 7)
  );
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [loadingMonth, setLoadingMonth] = useState<boolean>(true);

  const [selectedDate, setSelectedDate] = useState<string>("");
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);
  const [pendingSlot, setPendingSlot] = useState<AvailableSlot | null>(null);
  const [confirmedSlot, setConfirmedSlot] = useState<AvailableSlot | null>(null);

  // Step 2: Lead Details Form
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [industry, setIndustry] = useState(INDUSTRY_OPTIONS[0]);
  const [teamSize, setTeamSize] = useState(TEAM_SIZE_OPTIONS[1]);
  const [meetingChannel, setMeetingChannel] = useState<string>(
    MEETING_CHANNEL_OPTIONS[0]
  );
  const [productsInterest, setProductsInterest] = useState<string[]>([
    "Commerce & Storefronts",
    "Enterprise ERP & Accounting",
  ]);
  const [guestEmailsText, setGuestEmailsText] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Step 3: Confirmation
  const [confirmation, setConfirmation] =
    useState<ConfirmedBookingResponse | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Detect browser timezone & optional ?session= / ?package= pre-selection on mount
  useEffect(() => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected && isValidTimeZone(detected)) {
        setTimezone(detected);
        setCurrentMonth(getDateKeyInTimeZone(new Date(), detected).slice(0, 7));
      }
    } catch {
      // keep Africa/Lagos default
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const sessionParam = params.get("session")?.trim();
      if (sessionParam) {
        const matched = DEMO_SESSION_TYPES.find((s) => s.id === sessionParam);
        if (matched) {
          setSelectedSession(matched);
          if (matched.id === "agency-consultation") {
            setProductsInterest((prev) =>
              prev.includes("Agency & Managed Services (Done-For-You)")
                ? prev
                : [...prev, "Agency & Managed Services (Done-For-You)"]
            );
          }
        }
      }

      const pkgParam = params.get("package")?.trim();
      if (pkgParam) {
        const pkgLabel = pkgParam.replace(/[-_]+/g, " ").trim();
        setNotes((prev) =>
          prev ? prev : `Interested in Agency Package: ${pkgLabel}`
        );
      }
    } catch {
      // ignore query parsing errors
    }
  }, []);

  // Live clock for selected timezone
  useEffect(() => {
    const updateClock = () => {
      setLiveClock(formatTimeInTimeZone(new Date(), timezone, use24h));
    };
    updateClock();
    const id = setInterval(updateClock, 30_000);
    return () => clearInterval(id);
  }, [timezone, use24h]);

  const timezoneOptions = useMemo(() => {
    const exists = COMMON_TIMEZONES.some((t) => t.value === timezone);
    if (exists) return COMMON_TIMEZONES;
    return [{ value: timezone, label: `${timezone} (Local)` }, ...COMMON_TIMEZONES];
  }, [timezone]);

  const minMonth = useMemo(
    () => getDateKeyInTimeZone(new Date(), timezone).slice(0, 7),
    [timezone]
  );
  const maxMonth = useMemo(
    () =>
      getDateKeyInTimeZone(
        new Date(Date.now() + 60 * 86_400_000),
        timezone
      ).slice(0, 7),
    [timezone]
  );

  const todayKey = useMemo(
    () => getDateKeyInTimeZone(new Date(), timezone),
    [timezone]
  );

  const fetchSlotsForDate = useCallback(
    async (dateKey: string, duration: number, tz: string) => {
      if (!dateKey) {
        setSlots([]);
        return;
      }
      setLoadingSlots(true);
      try {
        const params = new URLSearchParams({
          date: dateKey,
          duration: String(duration),
          tz,
        });
        const res = await fetch(`/api/book/availability?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        setSlots(Array.isArray(data.slots) ? data.slots : []);
      } catch {
        setSlots([]);
      } finally {
        setLoadingSlots(false);
      }
    },
    []
  );

  // Fetch available dates whenever month, session duration, or timezone changes
  useEffect(() => {
    let active = true;
    const loadMonth = async () => {
      setLoadingMonth(true);
      setPendingSlot(null);
      try {
        const params = new URLSearchParams({
          month: currentMonth,
          duration: String(selectedSession.durationMinutes),
          tz: timezone,
        });
        const res = await fetch(`/api/book/availability?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!active) return;

        const dates: string[] = Array.isArray(data.availableDates)
          ? data.availableDates
          : [];
        setAvailableDates(dates);

        // Keep selectedDate if still valid in this month, otherwise pick earliest available
        setSelectedDate((prev) => {
          const nextDate =
            prev && dates.includes(prev) ? prev : dates[0] || "";
          if (nextDate) {
            fetchSlotsForDate(
              nextDate,
              selectedSession.durationMinutes,
              timezone
            );
          } else {
            setSlots([]);
          }
          return nextDate;
        });
      } catch {
        if (active) {
          setAvailableDates([]);
          setSlots([]);
        }
      } finally {
        if (active) setLoadingMonth(false);
      }
    };

    loadMonth();
    return () => {
      active = false;
    };
  }, [currentMonth, selectedSession.durationMinutes, timezone, fetchSlotsForDate]);

  const handleSelectDate = (dateKey: string) => {
    setSelectedDate(dateKey);
    setPendingSlot(null);
    fetchSlotsForDate(dateKey, selectedSession.durationMinutes, timezone);
  };

  const handleSessionChange = (session: DemoSessionType) => {
    setSelectedSession(session);
    setPendingSlot(null);
    setConfirmedSlot(null);
  };

  const handleProceedToDetails = (slot: AvailableSlot) => {
    setConfirmedSlot(slot);
    setSubmitError(null);
    setStep(2);
  };

  const toggleProductInterest = (product: string) => {
    setProductsInterest((prev) =>
      prev.includes(product)
        ? prev.filter((p) => p !== product)
        : [...prev, product]
    );
  };

  const calendarCells = useMemo(() => {
    const [y, m] = currentMonth.split("-").map(Number);
    const firstWeekday = new Date(Date.UTC(y, m - 1, 1, 12, 0, 0)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

    const cells: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, dateKey: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${currentMonth}-${String(day).padStart(2, "0")}`;
      cells.push({ day, dateKey });
    }
    return cells;
  }, [currentMonth]);

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedSlot) return;

    setSubmitError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionType: selectedSession.id,
          startUtc: confirmedSlot.startUtc,
          timezone,
          fullName,
          email,
          phone,
          companyName,
          industry,
          teamSize,
          meetingChannel,
          productsInterest,
          guestEmails: guestEmailsText,
          notes,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          // Refresh slots so user sees updated availability
          fetchSlotsForDate(
            selectedDate,
            selectedSession.durationMinutes,
            timezone
          );
        }
        throw new Error(data.error || "Unable to confirm booking.");
      }

      setConfirmation(data);
      setStep(3);
      try {
        confetti({
          particleCount: 70,
          spread: 65,
          origin: { y: 0.65 },
        });
      } catch {
        // ignore confetti error in headless environments
      }
    } catch (err: any) {
      setSubmitError(err?.message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadIcs = () => {
    if (!confirmation) return;
    if (confirmation.icsContent) {
      const blob = new Blob([confirmation.icsContent], {
        type: "text/calendar;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ofia-demo-${confirmation.booking.bookingRef}.ics`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }
    window.open(confirmation.calendarLinks.icsUrl, "_blank", "noopener");
  };

  const handleCopySummary = () => {
    if (!confirmation) return;
    const b = confirmation.booking;
    const summary = [
      `Ofia Demo Booking Confirmed (${b.bookingRef})`,
      `Session: ${b.sessionTitle} (${b.durationMinutes} mins)`,
      `When: ${formatFullDateTimeInTimeZone(b.startUtc, b.timezone)}`,
      `Channel: ${b.meetingChannel}`,
      `Host: Ofia Sales Team (sales@ofia.ng)`,
    ].join("\n");
    navigator.clipboard.writeText(summary);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  const handleResetFlow = () => {
    setConfirmation(null);
    setConfirmedSlot(null);
    setPendingSlot(null);
    setSubmitError(null);
    setStep(1);
    if (selectedDate) {
      fetchSlotsForDate(
        selectedDate,
        selectedSession.durationMinutes,
        timezone
      );
    }
  };

  return (
    <main className="relative min-h-screen pt-28 pb-24 px-4 sm:px-6 lg:px-8 bg-[var(--nexa-bg-base)] overflow-hidden">
      {/* Atmospheric background */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[820px] h-[360px] bg-gradient-to-tr from-[#0069FF]/12 via-blue-400/10 to-transparent blur-[120px] rounded-full pointer-events-none -z-10" />

      <div className="max-w-6xl mx-auto">
        {/* Page Header */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center max-w-3xl mx-auto mb-10"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0069FF]/10 border border-[#0069FF]/20 text-[#0069FF] text-xs font-bold uppercase tracking-wider mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Live Product Walkthrough</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-display tracking-tight text-[var(--nexa-text-primary)] mb-4 leading-[1.1]">
            Book a Live{" "}
            <span className="text-[#0069FF]">Ofia Platform Demo</span>
          </h1>
          <p className="text-sm sm:text-base text-[var(--nexa-text-secondary)] max-w-2xl mx-auto">
            Pick a timeslot below. Both you and{" "}
            <span className="font-semibold text-[var(--nexa-text-primary)]">
              sales@ofia.ng
            </span>{" "}
            receive instant confirmation with one-click invites for Google
            Calendar, Outlook, Microsoft 365, and Apple Calendar.
          </p>
        </motion.div>

        {/* Main Calendly-Style Scheduler Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.08 }}
          className="bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] rounded-3xl shadow-xl overflow-hidden"
        >
          <AnimatePresence mode="wait">
            {/* ==============================================================
                STEP 1: 3-PANEL CALENDLY DATE & TIMESLOT PICKER
               ============================================================== */}
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
                className="grid grid-cols-1 lg:grid-cols-12"
              >
                {/* LEFT SIDEBAR: Host & Session Type */}
                <div className="lg:col-span-4 p-6 sm:p-8 border-b lg:border-b-0 lg:border-r border-[var(--nexa-border)] bg-slate-50/70 dark:bg-slate-900/40 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-3 mb-6">
                      <div className="w-11 h-11 rounded-2xl bg-white dark:bg-slate-800 border border-[var(--nexa-border)] flex items-center justify-center shadow-xs">
                        <img
                          src="https://res.cloudinary.com/ihfqdysu/image/upload/v1790686487/ofia_ng_assets/bzilvzajdn8pxlx2m0bb.png"
                          alt="Ofia"
                          className="w-7 h-7 object-contain"
                        />
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[var(--nexa-text-muted)]">
                          Ofia Solutions Team
                        </p>
                        <p className="text-sm font-bold text-[var(--nexa-text-primary)]">
                          sales@ofia.ng
                        </p>
                      </div>
                    </div>

                    <h2 className="text-xl font-extrabold text-display text-[var(--nexa-text-primary)] mb-2">
                      Choose your session
                    </h2>
                    <p className="text-xs text-[var(--nexa-text-secondary)] mb-5 leading-relaxed">
                      Select a call format tailored to your business size and
                      deployment goals.
                    </p>

                    <div className="space-y-2.5">
                      {DEMO_SESSION_TYPES.map((session) => {
                        const isSelected = session.id === selectedSession.id;
                        return (
                          <button
                            key={session.id}
                            type="button"
                            onClick={() => handleSessionChange(session)}
                            className={cn(
                              "w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer",
                              isSelected
                                ? "bg-white dark:bg-slate-800 border-[#0069FF] ring-2 ring-[#0069FF]/15 shadow-sm"
                                : "bg-white/60 dark:bg-slate-800/40 border-[var(--nexa-border)] hover:border-[#0069FF]/40"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-sm font-bold text-[var(--nexa-text-primary)]">
                                {session.title}
                              </span>
                              <span
                                className={cn(
                                  "text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0",
                                  isSelected
                                    ? "bg-[#0069FF] text-white"
                                    : "bg-slate-100 dark:bg-slate-700 text-[var(--nexa-text-secondary)]"
                                )}
                              >
                                {session.durationMinutes}m
                              </span>
                            </div>
                            <p className="text-xs text-[var(--nexa-text-muted)] leading-relaxed">
                              {session.summary}
                            </p>
                            {session.badge && (
                              <span className="inline-block mt-2 text-[10px] font-bold uppercase tracking-wider text-[#0069FF]">
                                ★ {session.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-6 pt-5 border-t border-[var(--nexa-border)] space-y-2.5 text-xs text-[var(--nexa-text-secondary)]">
                    <div className="flex items-center gap-2.5">
                      <Clock className="w-4 h-4 text-[#0069FF] shrink-0" />
                      <span>{selectedSession.durationMinutes} minutes</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Video className="w-4 h-4 text-[#0069FF] shrink-0" />
                      <span>Google Meet, Zoom, WhatsApp Video, or Phone</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <CalendarIcon className="w-4 h-4 text-[#0069FF] shrink-0" />
                      <span>
                        Syncs with Google, Outlook, Apple &amp; Yahoo Calendars
                      </span>
                    </div>
                  </div>
                </div>

                {/* CENTER PANEL: Month Calendar + Timezone */}
                <div className="lg:col-span-5 p-6 sm:p-8 border-b lg:border-b-0 lg:border-r border-[var(--nexa-border)]">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-base font-extrabold text-[var(--nexa-text-primary)]">
                      Select a Date
                    </h3>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentMonth((m) => shiftMonth(m, -1))
                        }
                        disabled={currentMonth <= minMonth}
                        aria-label="Previous month"
                        className="w-8 h-8 rounded-full flex items-center justify-center border border-[var(--nexa-border)] text-[var(--nexa-text-secondary)] hover:bg-[#EBF3FF] hover:text-[#0069FF] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-sm font-bold text-[var(--nexa-text-primary)] min-w-[130px] text-center">
                        {getMonthLabel(currentMonth)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentMonth((m) => shiftMonth(m, 1))
                        }
                        disabled={currentMonth >= maxMonth}
                        aria-label="Next month"
                        className="w-8 h-8 rounded-full flex items-center justify-center border border-[var(--nexa-border)] text-[var(--nexa-text-secondary)] hover:bg-[#EBF3FF] hover:text-[#0069FF] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Weekday Headers */}
                  <div className="grid grid-cols-7 gap-1 mb-2">
                    {WEEKDAY_HEADERS.map((wd) => (
                      <div
                        key={wd}
                        className="text-center text-[11px] font-bold uppercase tracking-wider text-[var(--nexa-text-muted)] py-1"
                      >
                        {wd}
                      </div>
                    ))}
                  </div>

                  {/* Month Grid */}
                  {loadingMonth ? (
                    <div className="grid grid-cols-7 gap-2 py-4">
                      {Array.from({ length: 35 }).map((_, i) => (
                        <div
                          key={i}
                          className="h-10 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-7 gap-1.5">
                      {calendarCells.map((cell, idx) => {
                        if (!cell.day || !cell.dateKey) {
                          return <div key={`empty-${idx}`} className="h-10" />;
                        }
                        const isAvailable = availableDates.includes(
                          cell.dateKey
                        );
                        const isSelected = selectedDate === cell.dateKey;
                        const isToday = todayKey === cell.dateKey;

                        return (
                          <button
                            key={cell.dateKey}
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => handleSelectDate(cell.dateKey!)}
                            className={cn(
                              "relative h-10 w-10 mx-auto rounded-full text-sm flex items-center justify-center transition-all",
                              isSelected
                                ? "bg-[#0069FF] text-white font-extrabold shadow-md shadow-[#0069FF]/25 cursor-pointer"
                                : isAvailable
                                ? "bg-[#EBF3FF] dark:bg-[#0069FF]/15 text-[#0069FF] font-bold hover:bg-[#0069FF] hover:text-white cursor-pointer"
                                : "text-[var(--nexa-text-faint)] opacity-45 cursor-not-allowed"
                            )}
                          >
                            <span>{cell.day}</span>
                            {isToday && (
                              <span
                                className={cn(
                                  "absolute bottom-1 w-1 h-1 rounded-full",
                                  isSelected ? "bg-white" : "bg-[#0069FF]"
                                )}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Timezone & 12h/24h Toggle */}
                  <div className="mt-7 pt-5 border-t border-[var(--nexa-border)] space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--nexa-text-primary)]">
                        <Globe className="w-3.5 h-3.5 text-[#0069FF]" />
                        <span>Time zone</span>
                      </label>
                      <div className="inline-flex rounded-full border border-[var(--nexa-border)] p-0.5 bg-slate-50 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setUse24h(false)}
                          className={cn(
                            "px-2.5 py-0.5 text-[11px] font-bold rounded-full transition-colors cursor-pointer",
                            !use24h
                              ? "bg-[#0069FF] text-white"
                              : "text-[var(--nexa-text-muted)]"
                          )}
                        >
                          12h
                        </button>
                        <button
                          type="button"
                          onClick={() => setUse24h(true)}
                          className={cn(
                            "px-2.5 py-0.5 text-[11px] font-bold rounded-full transition-colors cursor-pointer",
                            use24h
                              ? "bg-[#0069FF] text-white"
                              : "text-[var(--nexa-text-muted)]"
                          )}
                        >
                          24h
                        </button>
                      </div>
                    </div>

                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full h-10 px-3.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-medium text-[var(--nexa-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0069FF]/25 focus:border-[#0069FF]"
                    >
                      {timezoneOptions.map((tz) => (
                        <option key={tz.value} value={tz.value}>
                          {tz.label}
                        </option>
                      ))}
                    </select>

                    {liveClock && (
                      <p className="text-[11px] text-[var(--nexa-text-muted)]">
                        Local time: <span className="font-semibold">{liveClock}</span>{" "}
                        · Sales hours: Mon–Fri, 9:00 AM – 5:00 PM WAT
                      </p>
                    )}
                  </div>
                </div>

                {/* RIGHT PANEL: Available Timeslots */}
                <div className="lg:col-span-3 p-6 sm:p-8 flex flex-col">
                  <div className="mb-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--nexa-text-muted)]">
                      Available Times
                    </p>
                    <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)] mt-0.5">
                      {selectedDate
                        ? formatReadableDateKey(selectedDate)
                        : "Pick an available date"}
                    </h3>
                  </div>

                  <div className="flex-1 max-h-[390px] overflow-y-auto pr-1 space-y-2.5">
                    {loadingSlots ? (
                      <div className="space-y-2.5">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <div
                            key={i}
                            className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse"
                          />
                        ))}
                      </div>
                    ) : slots.length === 0 ? (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-[var(--nexa-border)] text-xs text-[var(--nexa-text-muted)] text-center">
                        No open timeslots on this date. Please select another
                        highlighted date on the calendar.
                      </div>
                    ) : (
                      slots.map((slot) => {
                        const isPending =
                          pendingSlot?.startUtc === slot.startUtc;
                        const label = use24h ? slot.label24h : slot.label12h;

                        return (
                          <div
                            key={slot.startUtc}
                            className="flex items-center gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => setPendingSlot(slot)}
                              className={cn(
                                "h-11 rounded-xl text-sm font-bold transition-all cursor-pointer border",
                                isPending
                                  ? "w-1/2 bg-slate-800 text-white border-slate-800"
                                  : "w-full bg-white dark:bg-slate-900 text-[#0069FF] border-[#0069FF]/35 hover:border-[#0069FF] hover:bg-[#EBF3FF]/60"
                              )}
                            >
                              {label}
                            </button>
                            {isPending && (
                              <motion.button
                                initial={{ opacity: 0, x: 8 }}
                                animate={{ opacity: 1, x: 0 }}
                                type="button"
                                onClick={() => handleProceedToDetails(slot)}
                                className="w-1/2 h-11 rounded-xl bg-[#0069FF] hover:bg-[#0055D4] text-white text-sm font-bold transition-colors cursor-pointer shadow-sm"
                              >
                                Next
                              </motion.button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* ==============================================================
                STEP 2: ENTER LEAD DETAILS
               ============================================================== */}
            {step === 2 && confirmedSlot && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22 }}
                className="grid grid-cols-1 lg:grid-cols-12"
              >
                {/* LEFT SUMMARY SIDEBAR */}
                <div className="lg:col-span-4 p-6 sm:p-8 border-b lg:border-b-0 lg:border-r border-[var(--nexa-border)] bg-slate-50/70 dark:bg-slate-900/40 flex flex-col justify-between">
                  <div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0069FF] hover:underline mb-6 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Change date &amp; time</span>
                    </button>

                    <div className="flex items-center gap-3 mb-5">
                      <img
                        src="https://res.cloudinary.com/ihfqdysu/image/upload/v1790686487/ofia_ng_assets/bzilvzajdn8pxlx2m0bb.png"
                        alt="Ofia"
                        className="w-8 h-8 object-contain"
                      />
                      <div>
                        <p className="text-xs font-bold text-[var(--nexa-text-muted)] uppercase">
                          Ofia Solutions Team
                        </p>
                        <h2 className="text-lg font-extrabold text-[var(--nexa-text-primary)]">
                          {selectedSession.title}
                        </h2>
                      </div>
                    </div>

                    <div className="space-y-3 p-4 rounded-2xl bg-white dark:bg-slate-800 border border-[var(--nexa-border)] text-xs">
                      <div className="flex items-start gap-2.5">
                        <CalendarIcon className="w-4 h-4 text-[#0069FF] shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-[var(--nexa-text-primary)]">
                            {formatFullDateTimeInTimeZone(
                              confirmedSlot.startUtc,
                              timezone
                            )}
                          </p>
                          {timezone !== "Africa/Lagos" && (
                            <p className="text-[11px] text-[var(--nexa-text-muted)] mt-0.5">
                              {confirmedSlot.watLabel} (Nigeria Time)
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Clock className="w-4 h-4 text-[#0069FF] shrink-0" />
                        <span className="text-[var(--nexa-text-secondary)]">
                          {selectedSession.durationMinutes} minutes
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Globe className="w-4 h-4 text-[#0069FF] shrink-0" />
                        <span className="text-[var(--nexa-text-secondary)]">
                          {timezone}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <Mail className="w-4 h-4 text-[#0069FF] shrink-0" />
                        <span className="text-[var(--nexa-text-secondary)]">
                          Notifies sales@ofia.ng &amp; your inbox
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="mt-6 text-[11px] text-[var(--nexa-text-muted)] leading-relaxed">
                    You will receive an instant calendar invite (.ics) and
                    one-click links for Google Calendar, Outlook, Microsoft 365,
                    and Apple Calendar.
                  </p>
                </div>

                {/* RIGHT LEAD FORM */}
                <div className="lg:col-span-8 p-6 sm:p-8">
                  <h3 className="text-xl font-extrabold text-display text-[var(--nexa-text-primary)] mb-1">
                    Enter your details
                  </h3>
                  <p className="text-xs text-[var(--nexa-text-secondary)] mb-6">
                    Tell us a bit about your business so our team can tailor the
                    demo to your workflow.
                  </p>

                  {submitError && (
                    <div className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                      {submitError}
                    </div>
                  )}

                  <form onSubmit={handleSubmitBooking} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-1.5">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Chinedu Okafor"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full h-11 px-4 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-sm text-[var(--nexa-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0069FF]/25 focus:border-[#0069FF]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-1.5">
                          Work Email *
                        </label>
                        <input
                          type="email"
                          required
                          placeholder="you@company.ng"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full h-11 px-4 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-sm text-[var(--nexa-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0069FF]/25 focus:border-[#0069FF]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-1.5">
                          Phone / WhatsApp *
                        </label>
                        <input
                          type="tel"
                          required
                          placeholder="+234 800 000 0000"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="w-full h-11 px-4 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-sm text-[var(--nexa-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0069FF]/25 focus:border-[#0069FF]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-1.5">
                          Company / Business Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Horizon Retail Ltd"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          className="w-full h-11 px-4 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-sm text-[var(--nexa-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0069FF]/25 focus:border-[#0069FF]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-1.5">
                          Industry
                        </label>
                        <select
                          value={industry}
                          onChange={(e) => setIndustry(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-sm text-[var(--nexa-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0069FF]/25 focus:border-[#0069FF]"
                        >
                          {INDUSTRY_OPTIONS.map((ind) => (
                            <option key={ind} value={ind}>
                              {ind}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-1.5">
                          Team Size
                        </label>
                        <select
                          value={teamSize}
                          onChange={(e) => setTeamSize(e.target.value)}
                          className="w-full h-11 px-3.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-sm text-[var(--nexa-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0069FF]/25 focus:border-[#0069FF]"
                        >
                          {TEAM_SIZE_OPTIONS.map((ts) => (
                            <option key={ts} value={ts}>
                              {ts}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Preferred Meeting Channel */}
                    <div>
                      <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-2">
                        Preferred Meeting Channel
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {MEETING_CHANNEL_OPTIONS.map((ch) => {
                          const active = meetingChannel === ch;
                          return (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => setMeetingChannel(ch)}
                              className={cn(
                                "px-3.5 py-2 rounded-full text-xs font-bold border transition-all cursor-pointer",
                                active
                                  ? "bg-[#0069FF] text-white border-[#0069FF]"
                                  : "bg-[var(--nexa-bg-base)] text-[var(--nexa-text-secondary)] border-[var(--nexa-border)] hover:border-[#0069FF]/40"
                              )}
                            >
                              {ch}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Products of Interest */}
                    <div>
                      <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-2">
                        Products You Want to See
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {PRODUCT_INTEREST_OPTIONS.map((prod) => {
                          const active = productsInterest.includes(prod);
                          return (
                            <button
                              key={prod}
                              type="button"
                              onClick={() => toggleProductInterest(prod)}
                              className={cn(
                                "px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5",
                                active
                                  ? "bg-[#EBF3FF] text-[#0069FF] border-[#0069FF]/40"
                                  : "bg-[var(--nexa-bg-base)] text-[var(--nexa-text-secondary)] border-[var(--nexa-border)] hover:border-[#0069FF]/30"
                              )}
                            >
                              {active && <Check className="w-3 h-3" />}
                              <span>{prod}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-1.5">
                          Add Guests (Optional)
                        </label>
                        <input
                          type="text"
                          placeholder="colleague@company.ng, cto@company.ng"
                          value={guestEmailsText}
                          onChange={(e) => setGuestEmailsText(e.target.value)}
                          className="w-full h-11 px-4 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-sm text-[var(--nexa-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0069FF]/25 focus:border-[#0069FF]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--nexa-text-primary)] mb-1.5">
                          Agenda or Key Questions (Optional)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Multi-branch POS & FIRS VAT setup"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className="w-full h-11 px-4 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-sm text-[var(--nexa-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#0069FF]/25 focus:border-[#0069FF]"
                        />
                      </div>
                    </div>

                    <div className="pt-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <p className="text-[11px] text-[var(--nexa-text-muted)]">
                        By scheduling, an invite will be dispatched to{" "}
                        <strong>sales@ofia.ng</strong> and your email.
                      </p>
                      <NexaButton
                        type="submit"
                        size="lg"
                        isLoading={submitting}
                        rightIcon={<ArrowRight className="w-4 h-4" />}
                        className="w-full sm:w-auto px-8 rounded-full"
                      >
                        {submitting ? "Booking..." : "Confirm Demo Booking"}
                      </NexaButton>
                    </div>
                  </form>
                </div>
              </motion.div>
            )}

            {/* ==============================================================
                STEP 3: CONFIRMATION + CALENDAR APP INTEGRATIONS
               ============================================================== */}
            {step === 3 && confirmation && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3 }}
                className="p-6 sm:p-10 max-w-4xl mx-auto"
              >
                <div className="text-center mb-8">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <NexaBadge variant="success" size="md" className="mb-3">
                    Confirmed · {confirmation.booking.bookingRef}
                  </NexaBadge>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-display text-[var(--nexa-text-primary)]">
                    Your Ofia Demo is Scheduled
                  </h2>
                  <p className="text-sm text-[var(--nexa-text-secondary)] mt-2 max-w-xl mx-auto">
                    {confirmation.emailNotification?.salesSent
                      ? "We have notified sales@ofia.ng and sent a calendar invitation (.ics) to "
                      : "Your slot is reserved and ready. Download or add the calendar event below for "}
                    <strong className="text-[var(--nexa-text-primary)]">
                      {confirmation.booking.email}
                    </strong>
                    .
                  </p>
                </div>

                {/* Meeting Summary Card */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-[var(--nexa-border)] mb-8 text-sm">
                  <div className="space-y-2.5">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--nexa-text-muted)] block">
                        Session
                      </span>
                      <span className="font-bold text-[var(--nexa-text-primary)]">
                        {confirmation.booking.sessionTitle} (
                        {confirmation.booking.durationMinutes} min)
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--nexa-text-muted)] block">
                        Date &amp; Time
                      </span>
                      <span className="font-bold text-[#0069FF]">
                        {formatFullDateTimeInTimeZone(
                          confirmation.booking.startUtc,
                          confirmation.booking.timezone
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--nexa-text-muted)] block">
                        Attendee &amp; Company
                      </span>
                      <span className="font-bold text-[var(--nexa-text-primary)]">
                        {confirmation.booking.fullName} ·{" "}
                        {confirmation.booking.companyName}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--nexa-text-muted)] block">
                        Channel &amp; Host
                      </span>
                      <span className="font-medium text-[var(--nexa-text-secondary)]">
                        {confirmation.booking.meetingChannel} · Ofia Sales Team
                        (sales@ofia.ng)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Major Calendar App Integrations */}
                <div className="mb-8">
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-[var(--nexa-text-primary)] mb-3 text-center">
                    Add to Your Calendar App
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <a
                      href={confirmation.calendarLinks.google}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 h-12 px-4 rounded-xl bg-[#0069FF] hover:bg-[#0055D4] text-white text-xs font-bold transition-colors shadow-sm"
                    >
                      <CalendarIcon className="w-4 h-4" />
                      <span>Google Calendar</span>
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>

                    <a
                      href={confirmation.calendarLinks.outlook}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 h-12 px-4 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold transition-colors shadow-sm"
                    >
                      <CalendarIcon className="w-4 h-4" />
                      <span>Outlook.com</span>
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>

                    <a
                      href={confirmation.calendarLinks.office365}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 h-12 px-4 rounded-xl bg-[#1E293B] hover:bg-slate-700 text-white text-xs font-bold transition-colors shadow-sm"
                    >
                      <CalendarIcon className="w-4 h-4" />
                      <span>Microsoft 365</span>
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>

                    <button
                      type="button"
                      onClick={handleDownloadIcs}
                      className="flex items-center justify-center gap-2 h-12 px-4 rounded-xl bg-white dark:bg-slate-800 border border-[var(--nexa-border)] hover:border-[#0069FF] text-[var(--nexa-text-primary)] text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-[#0069FF]" />
                      <span>Apple / .ICS</span>
                    </button>

                    <a
                      href={confirmation.calendarLinks.yahoo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 h-12 px-4 rounded-xl bg-[#6001D2] hover:bg-[#5000B0] text-white text-xs font-bold transition-colors shadow-sm"
                    >
                      <CalendarIcon className="w-4 h-4" />
                      <span>Yahoo Calendar</span>
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4 border-t border-[var(--nexa-border)]">
                  <NexaButton
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={handleCopySummary}
                    leftIcon={<Copy className="w-4 h-4" />}
                  >
                    {copiedSummary ? "Copied Summary" : "Copy Booking Details"}
                  </NexaButton>

                  <NexaButton
                    type="button"
                    variant="ghost"
                    size="md"
                    onClick={handleResetFlow}
                  >
                    Schedule Another Demo
                  </NexaButton>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Bottom Value Strip: What Happens on Your Demo Call */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-12">
          <NexaCard variant="glass" padding="md">
            <div className="w-9 h-9 rounded-xl bg-[#0069FF]/10 text-[#0069FF] flex items-center justify-center mb-3">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)] mb-1">
              1. Workflow &amp; Stack Audit
            </h3>
            <p className="text-xs text-[var(--nexa-text-secondary)] leading-relaxed">
              We map your current storefront, POS, inventory, accounting, or
              fleet bottlenecks in 10 minutes.
            </p>
          </NexaCard>

          <NexaCard variant="glass" padding="md">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-3">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)] mb-1">
              2. Live Tenant Walkthrough
            </h3>
            <p className="text-xs text-[var(--nexa-text-secondary)] leading-relaxed">
              See real-time order-to-ledger sync, FIRS 7.5% VAT automation, and
              dedicated database isolation in action.
            </p>
          </NexaCard>

          <NexaCard variant="glass" padding="md">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center mb-3">
              <Phone className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)] mb-1">
              3. Rollout &amp; Founding Offer
            </h3>
            <p className="text-xs text-[var(--nexa-text-secondary)] leading-relaxed">
              Leave with a tailored deployment plan, migration timeline, and
              Founding Cohort pricing for your team.
            </p>
          </NexaCard>
        </div>
      </div>
    </main>
  );
}
