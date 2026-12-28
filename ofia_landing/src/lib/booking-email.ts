import nodemailer from "nodemailer";
import { neon } from "@neondatabase/serverless";
import { formatFullDateTimeInTimeZone } from "./booking-config";
import { CalendarLinks } from "./calendar-links";
import { DemoBookingRecord } from "./demo-booking-db";

interface ResolvedSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromEmail: string;
  fromName: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeSmtpConfig(raw: {
  host: string;
  port: number;
  encryption?: string;
  user: string;
  pass: string;
  fromEmail: string;
  fromName: string;
}): ResolvedSmtpConfig {
  const isHostinger = raw.host.toLowerCase().includes("hostinger");
  const effectivePort = isHostinger && raw.port === 587 ? 465 : raw.port;
  const secure = raw.encryption === "ssl" || effectivePort === 465;

  return {
    host: raw.host,
    port: effectivePort,
    secure,
    user: raw.user || raw.fromEmail,
    pass: raw.pass,
    fromEmail: raw.fromEmail || raw.user,
    fromName: raw.fromName || "Ofia Sales Team",
  };
}

async function resolvePlatformSmtp(): Promise<ResolvedSmtpConfig | null> {
  // 1. Explicit environment variables
  if (process.env.SMTP_HOST && process.env.SMTP_PASSWORD) {
    const port = Number(process.env.SMTP_PORT) || 465;
    return normalizeSmtpConfig({
      host: process.env.SMTP_HOST.trim(),
      port,
      encryption: process.env.SMTP_ENCRYPTION || (port === 465 ? "ssl" : "tls"),
      user: (process.env.SMTP_USER || process.env.SMTP_FROM_EMAIL || "").trim(),
      pass: process.env.SMTP_PASSWORD,
      fromEmail: (process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || "sales@ofia.ng").trim(),
      fromName: (process.env.SMTP_FROM_NAME || "Ofia Sales Team").trim(),
    });
  }

  // 2. Central Users / Admin DB tenant_smtp_settings (tenant_slug = 'platform')
  const dbUrl = (process.env.USERS_DATABASE_URL || process.env.DATABASE_URL || "").trim();
  if (!dbUrl) return null;

  try {
    const sql = neon(dbUrl);
    const rows = await sql`
      SELECT host, port, encryption, from_email, from_name, username, password
      FROM tenant_smtp_settings
      WHERE LOWER(tenant_slug) = 'platform'
      LIMIT 1;
    `;
    if (rows && rows.length > 0 && rows[0].host && rows[0].password) {
      const r = rows[0];
      return normalizeSmtpConfig({
        host: String(r.host).trim(),
        port: Number(r.port) || 587,
        encryption: String(r.encryption || "tls"),
        user: String(r.username || r.from_email || "").trim(),
        pass: String(r.password),
        fromEmail: String(r.from_email || r.username || "sales@ofia.ng").trim(),
        fromName: String(r.from_name || "Ofia Sales Team").trim(),
      });
    }
  } catch (err) {
    console.warn("Could not query tenant_smtp_settings for platform SMTP:", err);
  }

  return null;
}

export async function sendDemoBookingEmails(
  booking: DemoBookingRecord,
  icsContent: string,
  calendarLinks: CalendarLinks
): Promise<{ salesSent: boolean; leadSent: boolean; warning?: string }> {
  const smtp = await resolvePlatformSmtp();
  if (!smtp || !smtp.host || !smtp.pass) {
    return {
      salesSent: false,
      leadSent: false,
      warning: "Platform SMTP credentials are not configured; booking saved without email dispatch.",
    };
  }

  const salesEmail = (process.env.SALES_NOTIFICATION_EMAIL || "sales@ofia.ng").trim();
  const watDateTime = formatFullDateTimeInTimeZone(booking.startUtc, "Africa/Lagos");
  const leadDateTime = formatFullDateTimeInTimeZone(booking.startUtc, booking.timezone);

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
    tls: {
      rejectUnauthorized: false,
    },
  });

  const logoUrl =
    "https://res.cloudinary.com/ihfqdysu/image/upload/v1790686487/ofia_ng_assets/bzilvzajdn8pxlx2m0bb.png";

  const salesHtml = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f8f9fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111928;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
    <div style="padding:28px 32px;border-bottom:1px solid #e5e7eb;background:#ffffff;">
      <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:12px;">
        <tr>
          <td style="vertical-align:middle;"><img src="${logoUrl}" alt="Ofia" width="32" height="32" style="display:block;object-fit:contain;" /></td>
          <td style="vertical-align:middle;padding-left:10px;"><span style="font-size:18px;font-weight:800;color:#111928;">Ofia Sales Alert</span></td>
        </tr>
      </table>
      <div style="display:inline-block;padding:4px 12px;border-radius:9999px;background:#ebf3ff;color:#0069ff;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">
        New Demo Booking · ${escapeHtml(booking.bookingRef)}
      </div>
      <h1 style="margin:14px 0 4px;font-size:21px;font-weight:700;color:#111928;">${escapeHtml(booking.fullName)} (${escapeHtml(booking.companyName)})</h1>
      <p style="margin:0;font-size:13px;color:#6b7280;">${escapeHtml(booking.sessionTitle)} · ${booking.durationMinutes} mins · ${escapeHtml(booking.meetingChannel)}</p>
    </div>

    <div style="padding:28px 32px;font-size:14px;line-height:1.6;color:#374151;">
      <div style="background:#f8faff;border:1px solid #dbeafe;border-left:4px solid #0069ff;border-radius:8px;padding:14px 16px;margin-bottom:20px;">
        <p style="margin:0 0 6px;"><strong>Scheduled (WAT):</strong> ${escapeHtml(watDateTime)}</p>
        <p style="margin:0;"><strong>Lead Timezone (${escapeHtml(booking.timezone)}):</strong> ${escapeHtml(leadDateTime)}</p>
      </div>

      <table cellpadding="6" cellspacing="0" border="0" style="width:100%;font-size:13px;border-collapse:collapse;">
        <tr><td style="color:#6b7280;width:150px;"><strong>Lead Name</strong></td><td style="color:#111928;">${escapeHtml(booking.fullName)}</td></tr>
        <tr><td style="color:#6b7280;"><strong>Work Email</strong></td><td style="color:#111928;"><a href="mailto:${escapeHtml(booking.email)}" style="color:#0069ff;text-decoration:none;">${escapeHtml(booking.email)}</a></td></tr>
        <tr><td style="color:#6b7280;"><strong>Phone / WhatsApp</strong></td><td style="color:#111928;">${escapeHtml(booking.phone || "—")}</td></tr>
        <tr><td style="color:#6b7280;"><strong>Company</strong></td><td style="color:#111928;">${escapeHtml(booking.companyName)}</td></tr>
        <tr><td style="color:#6b7280;"><strong>Industry</strong></td><td style="color:#111928;">${escapeHtml(booking.industry || "—")}</td></tr>
        <tr><td style="color:#6b7280;"><strong>Team Size</strong></td><td style="color:#111928;">${escapeHtml(booking.teamSize || "—")}</td></tr>
        <tr><td style="color:#6b7280;"><strong>Products</strong></td><td style="color:#111928;">${escapeHtml(booking.productsInterest || "Full Platform")}</td></tr>
        <tr><td style="color:#6b7280;"><strong>Guests</strong></td><td style="color:#111928;">${escapeHtml(booking.guestEmails.join(", ") || "None")}</td></tr>
        <tr><td style="color:#6b7280;vertical-align:top;"><strong>Agenda / Notes</strong></td><td style="color:#111928;">${escapeHtml(booking.notes || "No additional notes provided.")}</td></tr>
      </table>

      <div style="margin-top:24px;padding-top:20px;border-top:1px solid #e5e7eb;">
        <p style="margin:0 0 12px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#6b7280;">Add to Your Calendar</p>
        <a href="${calendarLinks.google}" target="_blank" style="display:inline-block;background:#0069ff;color:#ffffff;padding:10px 18px;border-radius:9999px;font-size:13px;font-weight:600;text-decoration:none;margin-right:8px;margin-bottom:8px;">Google Calendar</a>
        <a href="${calendarLinks.office365}" target="_blank" style="display:inline-block;background:#111928;color:#ffffff;padding:10px 18px;border-radius:9999px;font-size:13px;font-weight:600;text-decoration:none;margin-right:8px;margin-bottom:8px;">Microsoft 365</a>
        <a href="${calendarLinks.icsUrl}" target="_blank" style="display:inline-block;background:#f3f4f6;color:#111928;padding:10px 18px;border-radius:9999px;font-size:13px;font-weight:600;text-decoration:none;margin-bottom:8px;">Download .ICS</a>
      </div>
    </div>
  </div>
</body>
</html>`.trim();

  const leadHtml = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f8f9fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111928;">
  <div style="max-width:600px;margin:24px auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
    <div style="padding:28px 32px;border-bottom:1px solid #e5e7eb;background:#ffffff;">
      <table cellpadding="0" cellspacing="0" border="0" style="margin-bottom:12px;">
        <tr>
          <td style="vertical-align:middle;"><img src="${logoUrl}" alt="Ofia" width="32" height="32" style="display:block;object-fit:contain;" /></td>
          <td style="vertical-align:middle;padding-left:10px;"><span style="font-size:18px;font-weight:800;color:#111928;">Ofia</span></td>
        </tr>
      </table>
      <div style="display:inline-block;padding:4px 12px;border-radius:9999px;background:#ecfdf5;color:#0e9f6e;font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;">
        Demo Confirmed · ${escapeHtml(booking.bookingRef)}
      </div>
      <h1 style="margin:14px 0 4px;font-size:22px;font-weight:700;color:#111928;">Your Ofia Live Demo is Booked</h1>
      <p style="margin:0;font-size:13px;color:#6b7280;">We look forward to speaking with you, ${escapeHtml(booking.fullName)}.</p>
    </div>

    <div style="padding:28px 32px;font-size:14px;line-height:1.6;color:#374151;">
      <div style="background:#f8faff;border:1px solid #dbeafe;border-left:4px solid #0069ff;border-radius:8px;padding:14px 16px;margin-bottom:20px;">
        <p style="margin:0 0 6px;"><strong>Session:</strong> ${escapeHtml(booking.sessionTitle)} (${booking.durationMinutes} mins)</p>
        <p style="margin:0 0 6px;"><strong>Date &amp; Time:</strong> ${escapeHtml(leadDateTime)}</p>
        <p style="margin:0 0 6px;"><strong>Nigeria Time (WAT):</strong> ${escapeHtml(watDateTime)}</p>
        <p style="margin:0;"><strong>Channel:</strong> ${escapeHtml(booking.meetingChannel)}</p>
      </div>

      <p style="margin:0 0 16px;">
        An official calendar invitation (<code>.ics</code>) is attached to this email. You can also add this call directly to your preferred calendar below:
      </p>

      <div style="margin-bottom:24px;">
        <a href="${calendarLinks.google}" target="_blank" style="display:inline-block;background:#0069ff;color:#ffffff;padding:10px 18px;border-radius:9999px;font-size:13px;font-weight:600;text-decoration:none;margin-right:8px;margin-bottom:8px;">Google Calendar</a>
        <a href="${calendarLinks.outlook}" target="_blank" style="display:inline-block;background:#0f172a;color:#ffffff;padding:10px 18px;border-radius:9999px;font-size:13px;font-weight:600;text-decoration:none;margin-right:8px;margin-bottom:8px;">Outlook.com</a>
        <a href="${calendarLinks.office365}" target="_blank" style="display:inline-block;background:#1e293b;color:#ffffff;padding:10px 18px;border-radius:9999px;font-size:13px;font-weight:600;text-decoration:none;margin-right:8px;margin-bottom:8px;">Microsoft 365</a>
        <a href="${calendarLinks.yahoo}" target="_blank" style="display:inline-block;background:#6001d2;color:#ffffff;padding:10px 18px;border-radius:9999px;font-size:13px;font-weight:600;text-decoration:none;margin-right:8px;margin-bottom:8px;">Yahoo Calendar</a>
        <a href="${calendarLinks.icsUrl}" target="_blank" style="display:inline-block;background:#f3f4f6;color:#111928;padding:10px 18px;border-radius:9999px;font-size:13px;font-weight:600;text-decoration:none;margin-bottom:8px;">Apple / .ICS</a>
      </div>

      <p style="font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:16px;margin:0;">
        Need to reschedule or share additional context? Simply reply to this email or write to <a href="mailto:${escapeHtml(salesEmail)}" style="color:#0069ff;">${escapeHtml(salesEmail)}</a>.
      </p>
    </div>
  </div>
</body>
</html>`.trim();

  let salesSent = false;
  let leadSent = false;
  const warnings: string[] = [];

  try {
    await transporter.sendMail({
      from: `"${smtp.fromName.replace(/"/g, "")}" <${smtp.fromEmail}>`,
      to: salesEmail,
      replyTo: booking.email,
      subject: `[New Demo Booking] ${booking.fullName} (${booking.companyName}) — ${watDateTime} · ${booking.sessionTitle}`,
      html: salesHtml,
      text: `New Ofia Demo Booking (${booking.bookingRef})\n\nLead: ${booking.fullName} (${booking.email})\nPhone: ${booking.phone}\nCompany: ${booking.companyName}\nSession: ${booking.sessionTitle} (${booking.durationMinutes}m)\nTime (WAT): ${watDateTime}\nChannel: ${booking.meetingChannel}\nProducts: ${booking.productsInterest}\nNotes: ${booking.notes || "None"}`,
      icalEvent: {
        filename: "ofia-demo.ics",
        method: "request",
        content: icsContent,
      },
    });
    salesSent = true;
  } catch (err: any) {
    warnings.push(`Sales email failed: ${err?.message || "unknown error"}`);
    console.error("Failed to send sales notification email:", err);
  }

  try {
    const validGuests = booking.guestEmails.filter(
      (g) => g.includes("@") && g.toLowerCase() !== booking.email.toLowerCase()
    );
    await transporter.sendMail({
      from: `"Ofia Sales Team" <${smtp.fromEmail}>`,
      to: booking.email,
      cc: validGuests.length > 0 ? validGuests : undefined,
      replyTo: salesEmail,
      subject: `Confirmed: Your Ofia Demo Call — ${leadDateTime}`,
      html: leadHtml,
      text: `Your Ofia Demo is Confirmed (${booking.bookingRef})\n\nSession: ${booking.sessionTitle} (${booking.durationMinutes}m)\nWhen: ${leadDateTime} (${watDateTime})\nChannel: ${booking.meetingChannel}\n\nAdd to Google Calendar: ${calendarLinks.google}\nDownload .ICS: ${calendarLinks.icsUrl}`,
      icalEvent: {
        filename: "ofia-demo.ics",
        method: "request",
        content: icsContent,
      },
    });
    leadSent = true;
  } catch (err: any) {
    warnings.push(`Lead confirmation email failed: ${err?.message || "unknown error"}`);
    console.error("Failed to send lead confirmation email:", err);
  }

  return {
    salesSent,
    leadSent,
    warning: warnings.length > 0 ? warnings.join("; ") : undefined,
  };
}
