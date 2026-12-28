export interface DemoSessionType {
  id:
    | "full-demo"
    | "agency-consultation"
    | "enterprise-deep-dive"
    | "quick-discovery";
  title: string;
  durationMinutes: number;
  badge?: string;
  summary: string;
}

export const DEMO_SESSION_TYPES: DemoSessionType[] = [
  {
    id: "full-demo",
    title: "Full Platform Demo",
    durationMinutes: 30,
    badge: "Most Popular",
    summary:
      "Live walkthrough of Storefronts, Enterprise ERP, offline-edge POS, and Logistics dispatch.",
  },
  {
    id: "agency-consultation",
    title: "Agency & Managed Services Consultation",
    durationMinutes: 45,
    badge: "Done-For-You",
    summary:
      "Done-for-you storefront launch, social commerce & DM-to-Order growth, ERP/POS migration, and Voice AI deployment.",
  },
  {
    id: "enterprise-deep-dive",
    title: "Enterprise Architecture & Custom SLA",
    durationMinutes: 45,
    summary:
      "Multi-branch rollout, dedicated Neon DB isolation, API integrations, and migration planning.",
  },
  {
    id: "quick-discovery",
    title: "Quick Discovery Call",
    durationMinutes: 15,
    summary:
      "Rapid Q&A on pricing, vertical fit, and founding cohort onboarding.",
  },
];

export const BOOKING_BUSINESS_HOURS = {
  // Nigeria (Africa/Lagos, WAT) is permanently UTC+1 (no DST)
  watOffsetMinutes: 60,
  startHourWat: 9,
  endHourWat: 17,
  workingDays: [1, 2, 3, 4, 5] as number[], // Mon-Fri
  minNoticeMinutes: 120,
  maxDaysAhead: 60,
};

export interface TimezoneOption {
  value: string;
  label: string;
}

export const COMMON_TIMEZONES: TimezoneOption[] = [
  { value: "Africa/Lagos", label: "West Africa Time — Lagos (WAT, UTC+1)" },
  { value: "Africa/Accra", label: "Greenwich Mean Time — Accra (GMT, UTC+0)" },
  { value: "Africa/Nairobi", label: "East Africa Time — Nairobi (EAT, UTC+3)" },
  { value: "Africa/Johannesburg", label: "South Africa Time — Johannesburg (SAST, UTC+2)" },
  { value: "Europe/London", label: "United Kingdom — London (GMT/BST)" },
  { value: "Europe/Paris", label: "Central European Time — Paris / Berlin" },
  { value: "Asia/Dubai", label: "Gulf Standard Time — Dubai (GST, UTC+4)" },
  { value: "America/New_York", label: "Eastern Time — New York (ET)" },
  { value: "America/Chicago", label: "Central Time — Chicago (CT)" },
  { value: "America/Los_Angeles", label: "Pacific Time — Los Angeles (PT)" },
  { value: "UTC", label: "Coordinated Universal Time (UTC)" },
];

export const INDUSTRY_OPTIONS = [
  "Retail Store / Supermarket",
  "Fashion & Apparel",
  "Solar & Renewable Energy",
  "Automotive & Spare Parts",
  "Pharmacy & Healthcare",
  "Logistics & Transport",
  "Restaurant & Hospitality",
  "Real Estate & Construction",
  "Professional & Legal Services",
  "Technology & Software",
  "Education & Training",
  "Manufacturing & Distribution",
  "Other",
];

export const TEAM_SIZE_OPTIONS = [
  "1–5 staff",
  "6–20 staff",
  "21–50 staff",
  "51–200 staff",
  "200+ staff",
];

export const MEETING_CHANNEL_OPTIONS = [
  "Google Meet",
  "Zoom",
  "WhatsApp Video",
  "Phone Call",
] as const;

export const PRODUCT_INTEREST_OPTIONS = [
  "Commerce & Storefronts",
  "Enterprise ERP & Accounting",
  "Offline-Edge POS & IMS",
  "Mobility & Transport OS",
  "Logistics & Dispatch",
  "Ofia AI Voice Agent",
  "HR & Payroll",
  "CRM & Marketing",
  "Agency & Managed Services (Done-For-You)",
];

export interface BusyInterval {
  startMs: number;
  endMs: number;
}

export interface AvailableSlot {
  startUtc: string;
  endUtc: string;
  label12h: string;
  label24h: string;
  watLabel: string;
}

export function getSessionType(id?: string): DemoSessionType {
  return (
    DEMO_SESSION_TYPES.find((s) => s.id === id) || DEMO_SESSION_TYPES[0]
  );
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz || typeof tz !== "string") return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function getDateKeyInTimeZone(date: Date, timeZone: string): string {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : "Africa/Lagos";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value || "1970";
  const month = parts.find((p) => p.type === "month")?.value || "01";
  const day = parts.find((p) => p.type === "day")?.value || "01";
  return `${year}-${month}-${day}`;
}

export function formatTimeInTimeZone(
  isoOrDate: string | Date,
  timeZone: string,
  use24h = false
): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const safeTz = isValidTimeZone(timeZone) ? timeZone : "Africa/Lagos";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    hour: "numeric",
    minute: "2-digit",
    hour12: !use24h,
  }).format(date);
}

export function formatFullDateTimeInTimeZone(
  isoOrDate: string | Date,
  timeZone: string
): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const safeTz = isValidTimeZone(timeZone) ? timeZone : "Africa/Lagos";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).format(date);
}

export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function getSlotStepMinutes(durationMinutes: number): number {
  return durationMinutes === 15 ? 15 : 30;
}

function generateWatCandidateStartsForWatDate(
  watDateKey: string,
  durationMinutes: number
): number[] {
  const [y, m, d] = watDateKey.split("-").map(Number);
  if (!y || !m || !d) return [];

  // Noon UTC on watDateKey is always the same calendar weekday in WAT (UTC+1)
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
  if (!BOOKING_BUSINESS_HOURS.workingDays.includes(dayOfWeek)) {
    return [];
  }

  const step = getSlotStepMinutes(durationMinutes);
  const startTotalMin = BOOKING_BUSINESS_HOURS.startHourWat * 60;
  const endTotalMin = BOOKING_BUSINESS_HOURS.endHourWat * 60;
  const watOffsetMs = BOOKING_BUSINESS_HOURS.watOffsetMinutes * 60_000;

  const starts: number[] = [];
  for (
    let minOfDay = startTotalMin;
    minOfDay + durationMinutes <= endTotalMin;
    minOfDay += step
  ) {
    // Convert WAT wall-clock time to UTC epoch ms: WAT = UTC + 1h => UTC = WAT - 1h
    const watWallUtcMs = Date.UTC(y, m - 1, d, 0, minOfDay, 0, 0);
    const utcMs = watWallUtcMs - watOffsetMs;
    starts.push(utcMs);
  }
  return starts;
}

export function generateSlotsForLocalDate(
  localDateKey: string,
  durationMinutes: number,
  timeZone: string,
  busyIntervals: BusyInterval[],
  nowMs: number = Date.now()
): AvailableSlot[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDateKey)) return [];
  const safeTz = isValidTimeZone(timeZone) ? timeZone : "Africa/Lagos";

  const minStartMs = nowMs + BOOKING_BUSINESS_HOURS.minNoticeMinutes * 60_000;
  const maxStartMs = nowMs + BOOKING_BUSINESS_HOURS.maxDaysAhead * 86_400_000;
  const durationMs = durationMinutes * 60_000;

  // Check [localDate - 1, localDate, localDate + 1] in WAT to handle any global timezone offset
  const watDatesToCheck = [
    addDaysToDateKey(localDateKey, -1),
    localDateKey,
    addDaysToDateKey(localDateKey, 1),
  ];

  const candidateStarts = new Set<number>();
  for (const watDate of watDatesToCheck) {
    for (const startMs of generateWatCandidateStartsForWatDate(
      watDate,
      durationMinutes
    )) {
      candidateStarts.add(startMs);
    }
  }

  const slots: AvailableSlot[] = [];
  const sortedStarts = Array.from(candidateStarts).sort((a, b) => a - b);

  for (const startMs of sortedStarts) {
    if (startMs < minStartMs || startMs > maxStartMs) continue;
    const endMs = startMs + durationMs;

    const startDate = new Date(startMs);
    if (getDateKeyInTimeZone(startDate, safeTz) !== localDateKey) {
      continue;
    }

    const hasConflict = busyIntervals.some((busy) =>
      intervalsOverlap(startMs, endMs, busy.startMs, busy.endMs)
    );
    if (hasConflict) continue;

    slots.push({
      startUtc: startDate.toISOString(),
      endUtc: new Date(endMs).toISOString(),
      label12h: formatTimeInTimeZone(startDate, safeTz, false),
      label24h: formatTimeInTimeZone(startDate, safeTz, true),
      watLabel: `${formatTimeInTimeZone(startDate, "Africa/Lagos", false)} WAT`,
    });
  }

  return slots;
}

export function getAvailableDatesForMonth(
  yearMonth: string,
  durationMinutes: number,
  timeZone: string,
  busyIntervals: BusyInterval[],
  nowMs: number = Date.now()
): string[] {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return [];
  const [y, m] = yearMonth.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const safeTz = isValidTimeZone(timeZone) ? timeZone : "Africa/Lagos";

  const availableDates: string[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${yearMonth}-${String(day).padStart(2, "0")}`;
    const slots = generateSlotsForLocalDate(
      dateKey,
      durationMinutes,
      safeTz,
      busyIntervals,
      nowMs
    );
    if (slots.length > 0) {
      availableDates.push(dateKey);
    }
  }
  return availableDates;
}

export function isValidWatBusinessSlot(
  startUtc: Date,
  durationMinutes: number,
  nowMs: number = Date.now()
): { valid: boolean; reason?: string } {
  const startMs = startUtc.getTime();
  if (Number.isNaN(startMs)) {
    return { valid: false, reason: "Invalid start timestamp." };
  }

  const minStartMs = nowMs + BOOKING_BUSINESS_HOURS.minNoticeMinutes * 60_000;
  const maxStartMs = nowMs + BOOKING_BUSINESS_HOURS.maxDaysAhead * 86_400_000;

  if (startMs < minStartMs) {
    return {
      valid: false,
      reason: "Demo calls require at least 2 hours advance notice.",
    };
  }
  if (startMs > maxStartMs) {
    return {
      valid: false,
      reason: "Demo calls can only be booked up to 60 days in advance.",
    };
  }

  const watDate = new Date(
    startMs + BOOKING_BUSINESS_HOURS.watOffsetMinutes * 60_000
  );
  const dayOfWeek = watDate.getUTCDay();
  if (!BOOKING_BUSINESS_HOURS.workingDays.includes(dayOfWeek)) {
    return {
      valid: false,
      reason: "Demo calls are available Monday through Friday (WAT).",
    };
  }

  const minutesInWatDay =
    watDate.getUTCHours() * 60 + watDate.getUTCMinutes();
  const startBoundary = BOOKING_BUSINESS_HOURS.startHourWat * 60;
  const endBoundary = BOOKING_BUSINESS_HOURS.endHourWat * 60;

  if (
    minutesInWatDay < startBoundary ||
    minutesInWatDay + durationMinutes > endBoundary
  ) {
    return {
      valid: false,
      reason: "Selected time falls outside 09:00–17:00 WAT business hours.",
    };
  }

  const step = getSlotStepMinutes(durationMinutes);
  if (minutesInWatDay % step !== 0 || watDate.getUTCSeconds() !== 0) {
    return {
      valid: false,
      reason: "Selected time must align to an available slot boundary.",
    };
  }

  return { valid: true };
}
