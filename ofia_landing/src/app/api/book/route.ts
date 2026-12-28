import { NextRequest, NextResponse } from "next/server";
import {
  getSessionType,
  intervalsOverlap,
  isValidTimeZone,
  isValidWatBusinessSlot,
} from "@/lib/booking-config";
import {
  buildCalendarLinks,
  fetchExternalBusyIntervals,
  generateBookingIcs,
} from "@/lib/calendar-links";
import {
  createDemoBookingRecord,
  updateBookingNotificationStatus,
} from "@/lib/demo-booking-db";
import { sendDemoBookingEmails } from "@/lib/booking-email";

export const dynamic = "force-dynamic";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const companyName = String(body.companyName || "").trim();
    const industry = String(body.industry || "").trim();
    const teamSize = String(body.teamSize || "").trim();
    const meetingChannel = String(body.meetingChannel || "Google Meet").trim();
    const notes = String(body.notes || "").trim();
    const rawTz = String(body.timezone || "Africa/Lagos").trim();
    const timezone = isValidTimeZone(rawTz) ? rawTz : "Africa/Lagos";

    if (!fullName || !email || !phone || !companyName) {
      return NextResponse.json(
        { error: "Full name, work email, phone number, and company name are required." },
        { status: 400 }
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Please enter a valid work email address." },
        { status: 400 }
      );
    }

    const session = getSessionType(String(body.sessionType || "full-demo"));
    const startUtc = new Date(String(body.startUtc || ""));
    const slotCheck = isValidWatBusinessSlot(startUtc, session.durationMinutes);
    if (!slotCheck.valid) {
      return NextResponse.json(
        { error: slotCheck.reason || "Selected time slot is invalid." },
        { status: 400 }
      );
    }

    const endUtc = new Date(startUtc.getTime() + session.durationMinutes * 60_000);

    // Check optional external calendar ICS busy intervals before persisting
    const externalBusy = await fetchExternalBusyIntervals(
      startUtc.getTime(),
      endUtc.getTime()
    );
    if (
      externalBusy.some((b) =>
        intervalsOverlap(startUtc.getTime(), endUtc.getTime(), b.startMs, b.endMs)
      )
    ) {
      return NextResponse.json(
        {
          error:
            "That time slot was just reserved on our calendar. Please choose another slot.",
        },
        { status: 409 }
      );
    }

    const productsArray: string[] = Array.isArray(body.productsInterest)
      ? body.productsInterest.map((p: any) => String(p).trim()).filter(Boolean)
      : [];
    const productsInterest =
      productsArray.length > 0
        ? productsArray.join(", ")
        : "Full Ofia Platform";

    const rawGuests: string[] = Array.isArray(body.guestEmails)
      ? body.guestEmails.map((g: any) => String(g).trim().toLowerCase())
      : String(body.guestEmails || "")
          .split(/[,\s]+/)
          .map((g) => g.trim().toLowerCase());
    const guestEmails = Array.from(
      new Set(rawGuests.filter((g) => g && isValidEmail(g)))
    ).slice(0, 8);

    let booking;
    try {
      booking = await createDemoBookingRecord({
        sessionType: session.id,
        sessionTitle: session.title,
        durationMinutes: session.durationMinutes,
        startUtc,
        endUtc,
        timezone,
        fullName,
        email,
        phone,
        companyName,
        industry,
        teamSize,
        meetingChannel,
        productsInterest,
        guestEmails,
        notes,
      });
    } catch (dbErr: any) {
      if (dbErr?.code === "SLOT_CONFLICT") {
        return NextResponse.json(
          {
            error:
              "Someone just booked that timeslot. Please select another available slot.",
          },
          { status: 409 }
        );
      }
      throw dbErr;
    }

    const origin =
      request.headers.get("origin") ||
      (process.env.NEXT_PUBLIC_SITE_URL || "https://www.ofia.ng").replace(/\/+$/, "");

    const calendarPayload = {
      id: booking.id,
      bookingRef: booking.bookingRef,
      sessionTitle: booking.sessionTitle,
      durationMinutes: booking.durationMinutes,
      startUtc: booking.startUtc,
      endUtc: booking.endUtc,
      timezone: booking.timezone,
      fullName: booking.fullName,
      email: booking.email,
      phone: booking.phone,
      companyName: booking.companyName,
      meetingChannel: booking.meetingChannel,
      meetingLink: booking.meetingLink,
      productsInterest: booking.productsInterest,
      guestEmails: booking.guestEmails,
      notes: booking.notes,
    };

    const icsContent = generateBookingIcs(calendarPayload, "REQUEST");
    const calendarLinks = buildCalendarLinks(calendarPayload, origin);

    const emailNotification = await sendDemoBookingEmails(
      booking,
      icsContent,
      calendarLinks
    );

    await updateBookingNotificationStatus(
      booking.id,
      emailNotification.salesSent,
      emailNotification.leadSent
    );

    return NextResponse.json(
      {
        success: true,
        booking: {
          ...booking,
          salesNotified: emailNotification.salesSent,
          leadNotified: emailNotification.leadSent,
        },
        calendarLinks,
        icsContent,
        emailNotification,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("POST /api/book error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to book demo call." },
      { status: 500 }
    );
  }
}
