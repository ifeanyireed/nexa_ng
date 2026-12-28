import { BusyInterval, intervalsOverlap } from "./booking-config";

export interface BookingCalendarPayload {
  id: string;
  bookingRef: string;
  sessionTitle: string;
  durationMinutes: number;
  startUtc: string;
  endUtc: string;
  timezone: string;
  fullName: string;
  email: string;
  phone: string;
  companyName: string;
  meetingChannel: string;
  meetingLink?: string;
  productsInterest?: string;
  guestEmails?: string[];
  notes?: string;
}

export interface CalendarLinks {
  google: string;
  outlook: string;
  office365: string;
  yahoo: string;
  icsUrl: string;
}

function toIcsUtcTimestamp(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return `${yyyy}${mm}${dd}T${hh}${mi}${ss}Z`;
}

function toYahooUtcTimestamp(isoOrDate: string | Date): string {
  return toIcsUtcTimestamp(isoOrDate);
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function foldIcsLine(line: string): string {
  // RFC 5545 75-octet soft limit; fold conservatively at 72 characters
  if (line.length <= 72) return line;
  const chunks: string[] = [];
  let remaining = line;
  chunks.push(remaining.slice(0, 72));
  remaining = remaining.slice(72);
  while (remaining.length > 0) {
    chunks.push(` ${remaining.slice(0, 71)}`);
    remaining = remaining.slice(71);
  }
  return chunks.join("\r\n");
}

function buildEventSummary(payload: BookingCalendarPayload): string {
  return `Ofia Demo: ${payload.companyName} (${payload.sessionTitle})`;
}

function buildEventLocation(payload: BookingCalendarPayload): string {
  if (payload.meetingLink) return payload.meetingLink;
  return `${payload.meetingChannel} — Ofia Solutions Team (sales@ofia.ng)`;
}

function buildEventDescription(payload: BookingCalendarPayload): string {
  const lines = [
    `Booking Reference: ${payload.bookingRef}`,
    `Session: ${payload.sessionTitle} (${payload.durationMinutes} min)`,
    `Lead: ${payload.fullName} (${payload.email})`,
    `Company: ${payload.companyName}`,
    `Phone / WhatsApp: ${payload.phone}`,
    `Channel: ${payload.meetingChannel}`,
  ];
  if (payload.productsInterest) {
    lines.push(`Products of Interest: ${payload.productsInterest}`);
  }
  if (payload.notes) {
    lines.push(`Agenda / Notes: ${payload.notes}`);
  }
  lines.push("Host: Ofia Sales Team (sales@ofia.ng) | https://www.ofia.ng/book");
  return lines.join("\n");
}

export function generateBookingIcs(
  payload: BookingCalendarPayload,
  method: "REQUEST" | "PUBLISH" = "REQUEST"
): string {
  const summary = escapeIcsText(buildEventSummary(payload));
  const description = escapeIcsText(buildEventDescription(payload));
  const location = escapeIcsText(buildEventLocation(payload));
  const dtStamp = toIcsUtcTimestamp(new Date());
  const dtStart = toIcsUtcTimestamp(payload.startUtc);
  const dtEnd = toIcsUtcTimestamp(payload.endUtc);
  const uid = `${payload.bookingRef || payload.id}@ofia.ng`;

  const attendeeLines: string[] = [
    `ATTENDEE;CN="${escapeIcsText(payload.fullName)}";ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:${payload.email}`,
    `ATTENDEE;CN="Ofia Sales Team";ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=TRUE:mailto:sales@ofia.ng`,
  ];

  if (payload.guestEmails && payload.guestEmails.length > 0) {
    for (const guest of payload.guestEmails) {
      const clean = guest.trim().toLowerCase();
      if (clean && clean.includes("@")) {
        attendeeLines.push(
          `ATTENDEE;ROLE=OPT-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${clean}`
        );
      }
    }
  }

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ofia Technologies Ltd//Ofia Demo Scheduler//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    `LOCATION:${location}`,
    "ORGANIZER;CN=\"Ofia Sales Team\":mailto:sales@ofia.ng",
    ...attendeeLines,
    "STATUS:CONFIRMED",
    "SEQUENCE:0",
    "BEGIN:VALARM",
    "TRIGGER:-PT24H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Reminder: Ofia Demo Call tomorrow",
    "END:VALARM",
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Reminder: Ofia Demo Call starts in 15 minutes",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

export function buildCalendarLinks(
  payload: BookingCalendarPayload,
  baseOrigin: string = "https://www.ofia.ng"
): CalendarLinks {
  const title = buildEventSummary(payload);
  const details = buildEventDescription(payload);
  const location = buildEventLocation(payload);
  const startIso = new Date(payload.startUtc).toISOString();
  const endIso = new Date(payload.endUtc).toISOString();
  const startCompact = toYahooUtcTimestamp(startIso);
  const endCompact = toYahooUtcTimestamp(endIso);

  const googleParams = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${startCompact}/${endCompact}`,
    details,
    location,
    add: "sales@ofia.ng",
  });

  const outlookParams = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: title,
    startdt: startIso,
    enddt: endIso,
    body: details,
    location,
  });

  const yahooParams = new URLSearchParams({
    v: "60",
    title,
    st: startCompact,
    et: endCompact,
    desc: details,
    in_loc: location,
  });

  const cleanOrigin = baseOrigin.replace(/\/+$/, "");

  return {
    google: `https://calendar.google.com/calendar/render?${googleParams.toString()}`,
    outlook: `https://outlook.live.com/calendar/0/deeplink/compose?${outlookParams.toString()}`,
    office365: `https://outlook.office.com/calendar/0/deeplink/compose?${outlookParams.toString()}`,
    yahoo: `https://calendar.yahoo.com/?${yahooParams.toString()}`,
    icsUrl: `${cleanOrigin}/api/book/ics?id=${encodeURIComponent(payload.id)}`,
  };
}

// Optional inbound ICS feed free/busy sync (set SALES_CALENDAR_ICS_URL in env)
interface IcsCacheEntry {
  url: string;
  fetchedAtMs: number;
  events: BusyInterval[];
}

let icsCache: IcsCacheEntry | null = null;
const ICS_CACHE_TTL_MS = 5 * 60_000;

function parseIcsDateValue(rawValue: string): number | null {
  const val = rawValue.trim();
  // Format: YYYYMMDDTHHMMSSZ
  const utcMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (utcMatch) {
    const [, y, m, d, hh, mi, ss] = utcMatch;
    return Date.UTC(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mi),
      Number(ss)
    );
  }
  // Format: YYYYMMDDTHHMMSS (floating/local -> interpret as WAT UTC+1)
  const localMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/);
  if (localMatch) {
    const [, y, m, d, hh, mi, ss] = localMatch;
    return (
      Date.UTC(
        Number(y),
        Number(m) - 1,
        Number(d),
        Number(hh),
        Number(mi),
        Number(ss)
      ) -
      60 * 60_000
    );
  }
  // All-day format: YYYYMMDD
  const dateOnlyMatch = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return Date.UTC(Number(y), Number(m) - 1, Number(d), 0, 0, 0) - 60 * 60_000;
  }
  return null;
}

function parseIcsEvents(icsText: string): BusyInterval[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const events: BusyInterval[] = [];
  let inEvent = false;
  let dtStartMs: number | null = null;
  let dtEndMs: number | null = null;
  let status = "";
  let transp = "";

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      dtStartMs = null;
      dtEndMs = null;
      status = "";
      transp = "";
      continue;
    }
    if (line === "END:VEVENT") {
      if (
        inEvent &&
        dtStartMs !== null &&
        status.toUpperCase() !== "CANCELLED" &&
        transp.toUpperCase() !== "TRANSPARENT"
      ) {
        const endMs =
          dtEndMs !== null && dtEndMs > dtStartMs
            ? dtEndMs
            : dtStartMs + 30 * 60_000;
        events.push({ startMs: dtStartMs, endMs });
      }
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const valPart = line.slice(colonIdx + 1);

    if (keyPart.startsWith("DTSTART")) {
      dtStartMs = parseIcsDateValue(valPart);
    } else if (keyPart.startsWith("DTEND")) {
      dtEndMs = parseIcsDateValue(valPart);
    } else if (keyPart === "STATUS") {
      status = valPart.trim();
    } else if (keyPart === "TRANSP") {
      transp = valPart.trim();
    }
  }

  return events;
}

export async function fetchExternalBusyIntervals(
  rangeStartMs: number,
  rangeEndMs: number
): Promise<BusyInterval[]> {
  const icsUrl = (process.env.SALES_CALENDAR_ICS_URL || "").trim();
  if (!icsUrl) return [];

  try {
    const now = Date.now();
    if (
      !icsCache ||
      icsCache.url !== icsUrl ||
      now - icsCache.fetchedAtMs > ICS_CACHE_TTL_MS
    ) {
      const res = await fetch(icsUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return [];
      const text = await res.text();
      icsCache = {
        url: icsUrl,
        fetchedAtMs: now,
        events: parseIcsEvents(text),
      };
    }

    return icsCache.events.filter((ev) =>
      intervalsOverlap(ev.startMs, ev.endMs, rangeStartMs, rangeEndMs)
    );
  } catch (err) {
    console.warn("Failed to sync external SALES_CALENDAR_ICS_URL:", err);
    return [];
  }
}
