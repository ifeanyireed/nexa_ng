import { neon } from "@neondatabase/serverless";
import { BusyInterval, intervalsOverlap } from "./booking-config";

export interface DemoBookingRecord {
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
  meetingLink: string;
  productsInterest: string;
  guestEmails: string[];
  notes: string;
  status: string;
  salesNotified: boolean;
  leadNotified: boolean;
  createdAt: string;
}

export interface CreateDemoBookingInput {
  sessionType: string;
  sessionTitle: string;
  durationMinutes: number;
  startUtc: Date;
  endUtc: Date;
  timezone: string;
  fullName: string;
  email: string;
  phone: string;
  companyName: string;
  industry: string;
  teamSize: string;
  meetingChannel: string;
  meetingLink?: string;
  productsInterest: string;
  guestEmails: string[];
  notes: string;
}

const memoryBookings = new Map<string, DemoBookingRecord>();
let schemaInitialized = false;

function getDbUrl(): string {
  return (
    process.env.USERS_DATABASE_URL ||
    process.env.DATABASE_URL ||
    ""
  ).trim();
}

function getSqlClient() {
  const url = getDbUrl();
  if (!url) return null;
  return neon(url);
}

async function ensureDemoBookingsTable(sql: NonNullable<ReturnType<typeof getSqlClient>>) {
  if (schemaInitialized) return;
  await sql`
    CREATE TABLE IF NOT EXISTS demo_bookings (
      id VARCHAR(64) PRIMARY KEY,
      booking_ref VARCHAR(64) UNIQUE NOT NULL,
      session_type VARCHAR(64) DEFAULT 'full-demo',
      session_title VARCHAR(191),
      duration_minutes INTEGER DEFAULT 30,
      start_utc TIMESTAMPTZ NOT NULL,
      end_utc TIMESTAMPTZ NOT NULL,
      timezone VARCHAR(100) DEFAULT 'Africa/Lagos',
      full_name VARCHAR(191) NOT NULL,
      email VARCHAR(191) NOT NULL,
      phone VARCHAR(50),
      company_name VARCHAR(191) NOT NULL,
      industry VARCHAR(120),
      team_size VARCHAR(50),
      meeting_channel VARCHAR(64) DEFAULT 'Google Meet',
      meeting_link VARCHAR(255) DEFAULT '',
      products_interest TEXT DEFAULT '',
      guest_emails TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      status VARCHAR(30) DEFAULT 'CONFIRMED',
      sales_notified BOOLEAN DEFAULT FALSE,
      lead_notified BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_demo_bookings_start_status
    ON demo_bookings (start_utc, status);
  `;
  schemaInitialized = true;
}

function mapRowToRecord(row: Record<string, any>): DemoBookingRecord {
  const guestList = String(row.guest_emails || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    id: row.id,
    bookingRef: row.booking_ref,
    sessionType: row.session_type,
    sessionTitle: row.session_title,
    durationMinutes: Number(row.duration_minutes) || 30,
    startUtc: new Date(row.start_utc).toISOString(),
    endUtc: new Date(row.end_utc).toISOString(),
    timezone: row.timezone || "Africa/Lagos",
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || "",
    companyName: row.company_name,
    industry: row.industry || "",
    teamSize: row.team_size || "",
    meetingChannel: row.meeting_channel || "Google Meet",
    meetingLink: row.meeting_link || "",
    productsInterest: row.products_interest || "",
    guestEmails: guestList,
    notes: row.notes || "",
    status: row.status || "CONFIRMED",
    salesNotified: Boolean(row.sales_notified),
    leadNotified: Boolean(row.lead_notified),
    createdAt: row.created_at
      ? new Date(row.created_at).toISOString()
      : new Date().toISOString(),
  };
}

export async function listBookedIntervals(
  rangeStartUtc: Date,
  rangeEndUtc: Date
): Promise<BusyInterval[]> {
  const sql = getSqlClient();
  if (!sql) {
    const startMs = rangeStartUtc.getTime();
    const endMs = rangeEndUtc.getTime();
    return Array.from(memoryBookings.values())
      .filter((b) => b.status !== "CANCELLED")
      .map((b) => ({
        startMs: new Date(b.startUtc).getTime(),
        endMs: new Date(b.endUtc).getTime(),
      }))
      .filter((b) => intervalsOverlap(b.startMs, b.endMs, startMs, endMs));
  }

  try {
    await ensureDemoBookingsTable(sql);
    const rows = await sql`
      SELECT start_utc, end_utc
      FROM demo_bookings
      WHERE status != 'CANCELLED'
        AND start_utc < ${rangeEndUtc.toISOString()}
        AND end_utc > ${rangeStartUtc.toISOString()}
      ORDER BY start_utc ASC;
    `;
    return (rows || []).map((r: any) => ({
      startMs: new Date(r.start_utc).getTime(),
      endMs: new Date(r.end_utc).getTime(),
    }));
  } catch (err) {
    console.warn("listBookedIntervals DB error:", err);
    return [];
  }
}

export async function createDemoBookingRecord(
  input: CreateDemoBookingInput
): Promise<DemoBookingRecord> {
  const id = `demo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const refSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  const bookingRef = `OFIA-DEMO-${refSuffix}`;
  const startIso = input.startUtc.toISOString();
  const endIso = input.endUtc.toISOString();
  const guestCsv = input.guestEmails.join(", ");

  const record: DemoBookingRecord = {
    id,
    bookingRef,
    sessionType: input.sessionType,
    sessionTitle: input.sessionTitle,
    durationMinutes: input.durationMinutes,
    startUtc: startIso,
    endUtc: endIso,
    timezone: input.timezone,
    fullName: input.fullName,
    email: input.email,
    phone: input.phone,
    companyName: input.companyName,
    industry: input.industry,
    teamSize: input.teamSize,
    meetingChannel: input.meetingChannel,
    meetingLink: input.meetingLink || "",
    productsInterest: input.productsInterest,
    guestEmails: input.guestEmails,
    notes: input.notes,
    status: "CONFIRMED",
    salesNotified: false,
    leadNotified: false,
    createdAt: new Date().toISOString(),
  };

  const sql = getSqlClient();
  if (!sql) {
    const startMs = input.startUtc.getTime();
    const endMs = input.endUtc.getTime();
    for (const existing of memoryBookings.values()) {
      if (existing.status === "CANCELLED") continue;
      if (
        intervalsOverlap(
          startMs,
          endMs,
          new Date(existing.startUtc).getTime(),
          new Date(existing.endUtc).getTime()
        )
      ) {
        const err = new Error("Selected time slot is no longer available") as Error & {
          code?: string;
        };
        err.code = "SLOT_CONFLICT";
        throw err;
      }
    }
    memoryBookings.set(id, record);
    return record;
  }

  await ensureDemoBookingsTable(sql);

  const conflicts = await sql`
    SELECT id FROM demo_bookings
    WHERE status != 'CANCELLED'
      AND start_utc < ${endIso}
      AND end_utc > ${startIso}
    LIMIT 1;
  `;

  if (conflicts && conflicts.length > 0) {
    const err = new Error("Selected time slot is no longer available") as Error & {
      code?: string;
    };
    err.code = "SLOT_CONFLICT";
    throw err;
  }

  await sql`
    INSERT INTO demo_bookings (
      id, booking_ref, session_type, session_title, duration_minutes,
      start_utc, end_utc, timezone, full_name, email, phone,
      company_name, industry, team_size, meeting_channel, meeting_link,
      products_interest, guest_emails, notes, status,
      sales_notified, lead_notified, created_at, updated_at
    ) VALUES (
      ${record.id}, ${record.bookingRef}, ${record.sessionType}, ${record.sessionTitle}, ${record.durationMinutes},
      ${startIso}, ${endIso}, ${record.timezone}, ${record.fullName}, ${record.email}, ${record.phone},
      ${record.companyName}, ${record.industry}, ${record.teamSize}, ${record.meetingChannel}, ${record.meetingLink},
      ${record.productsInterest}, ${guestCsv}, ${record.notes}, 'CONFIRMED',
      FALSE, FALSE, NOW(), NOW()
    );
  `;

  return record;
}

export async function getDemoBookingByIdOrRef(
  idOrRef: string
): Promise<DemoBookingRecord | null> {
  const clean = idOrRef.trim();
  if (!clean) return null;

  const sql = getSqlClient();
  if (!sql) {
    for (const b of memoryBookings.values()) {
      if (b.id === clean || b.bookingRef === clean) return b;
    }
    return null;
  }

  try {
    await ensureDemoBookingsTable(sql);
    const rows = await sql`
      SELECT * FROM demo_bookings
      WHERE id = ${clean} OR booking_ref = ${clean}
      LIMIT 1;
    `;
    if (!rows || rows.length === 0) return null;
    return mapRowToRecord(rows[0]);
  } catch (err) {
    console.warn("getDemoBookingByIdOrRef error:", err);
    return null;
  }
}

export async function updateBookingNotificationStatus(
  id: string,
  salesNotified: boolean,
  leadNotified: boolean
): Promise<void> {
  const sql = getSqlClient();
  if (!sql) {
    const existing = memoryBookings.get(id);
    if (existing) {
      existing.salesNotified = salesNotified;
      existing.leadNotified = leadNotified;
    }
    return;
  }

  try {
    await sql`
      UPDATE demo_bookings
      SET sales_notified = ${salesNotified},
          lead_notified = ${leadNotified},
          updated_at = NOW()
      WHERE id = ${id};
    `;
  } catch (err) {
    console.warn("updateBookingNotificationStatus error:", err);
  }
}
