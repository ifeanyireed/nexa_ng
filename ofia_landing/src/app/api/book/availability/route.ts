import { NextRequest, NextResponse } from "next/server";
import {
  generateSlotsForLocalDate,
  getAvailableDatesForMonth,
  getDateKeyInTimeZone,
  isValidTimeZone,
} from "@/lib/booking-config";
import { fetchExternalBusyIntervals } from "@/lib/calendar-links";
import { listBookedIntervals } from "@/lib/demo-booking-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const monthParam = (searchParams.get("month") || "").trim();
    const dateParam = (searchParams.get("date") || "").trim();
    const rawDuration = Number(searchParams.get("duration") || "30");
    const durationMinutes =
      rawDuration === 15 || rawDuration === 30 || rawDuration === 45
        ? rawDuration
        : 30;

    const rawTz = (searchParams.get("tz") || "Africa/Lagos").trim();
    const timezone = isValidTimeZone(rawTz) ? rawTz : "Africa/Lagos";

    const nowMs = Date.now();
    const effectiveMonth = /^\d{4}-\d{2}$/.test(monthParam)
      ? monthParam
      : /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam.slice(0, 7)
      : getDateKeyInTimeZone(new Date(nowMs), timezone).slice(0, 7);

    const [y, m] = effectiveMonth.split("-").map(Number);
    // Pad +/- 2 days around month edges to cover timezone shifts cleanly
    const rangeStart = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0) - 2 * 86_400_000);
    const rangeEnd = new Date(Date.UTC(y, m, 1, 0, 0, 0) + 2 * 86_400_000);

    const [dbBusy, externalBusy] = await Promise.all([
      listBookedIntervals(rangeStart, rangeEnd),
      fetchExternalBusyIntervals(rangeStart.getTime(), rangeEnd.getTime()),
    ]);

    const busyIntervals = [...dbBusy, ...externalBusy];

    const availableDates = monthParam
      ? getAvailableDatesForMonth(
          effectiveMonth,
          durationMinutes,
          timezone,
          busyIntervals,
          nowMs
        )
      : [];

    const slots = /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? generateSlotsForLocalDate(
          dateParam,
          durationMinutes,
          timezone,
          busyIntervals,
          nowMs
        )
      : [];

    return NextResponse.json(
      {
        timezone,
        durationMinutes,
        month: effectiveMonth,
        date: dateParam || null,
        availableDates,
        slots,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load availability" },
      { status: 500 }
    );
  }
}
