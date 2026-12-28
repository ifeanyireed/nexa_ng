import { NextRequest, NextResponse } from "next/server";
import { generateBookingIcs } from "@/lib/calendar-links";
import { getDemoBookingByIdOrRef } from "@/lib/demo-booking-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const idOrRef = (searchParams.get("id") || "").trim();

  if (idOrRef) {
    const booking = await getDemoBookingByIdOrRef(idOrRef);
    if (booking) {
      const ics = generateBookingIcs(
        {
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
        },
        "PUBLISH"
      );

      return new NextResponse(ics, {
        status: 200,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": `attachment; filename="ofia-demo-${booking.bookingRef}.ics"`,
          "Cache-Control": "no-store",
        },
      });
    }
  }

  // Fallback: build .ics from query parameters
  const start = searchParams.get("start");
  const end = searchParams.get("end");
  if (!start || !end || Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end))) {
    return NextResponse.json(
      { error: "Booking not found and valid start/end query params were not provided." },
      { status: 404 }
    );
  }

  const ref = (searchParams.get("ref") || "OFIA-DEMO").trim();
  const title = (searchParams.get("title") || "Full Platform Demo").trim();
  const fullName = (searchParams.get("name") || "Valued Guest").trim();
  const email = (searchParams.get("email") || "guest@ofia.ng").trim();
  const companyName = (searchParams.get("company") || "Ofia Prospect").trim();
  const meetingChannel = (searchParams.get("location") || "Google Meet").trim();
  const durationMinutes = Math.max(
    15,
    Math.round((Date.parse(end) - Date.parse(start)) / 60_000)
  );

  const ics = generateBookingIcs(
    {
      id: ref,
      bookingRef: ref,
      sessionTitle: title,
      durationMinutes,
      startUtc: new Date(start).toISOString(),
      endUtc: new Date(end).toISOString(),
      timezone: "Africa/Lagos",
      fullName,
      email,
      phone: "",
      companyName,
      meetingChannel,
    },
    "PUBLISH"
  );

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="ofia-demo-${ref}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
