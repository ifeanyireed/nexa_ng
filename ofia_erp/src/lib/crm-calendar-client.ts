"use client";

import { getSignedInERPUser } from "@/lib/erp-store";
import { extractSubdomainOrParam } from "@/lib/tenant-context";

export type CrmActivityType =
  | "call"
  | "meeting"
  | "demo"
  | "follow_up"
  | "proposal_deadline"
  | "site_visit"
  | "email_campaign"
  | "task";

export type CrmPriority = "low" | "medium" | "high" | "urgent";

export type CrmEventStatus =
  | "scheduled"
  | "in_progress"
  | "completed"
  | "rescheduled"
  | "cancelled"
  | "overdue";

export type CrmReminderChannel = "in_app" | "email" | "whatsapp";

export interface CrmCalendarEvent {
  id: string;
  tenantSlug: string;
  title: string;
  description: string;
  activityType: CrmActivityType | string;
  priority: CrmPriority | string;
  status: CrmEventStatus | string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  timezone: string;
  location: string;
  meetingLink: string;
  leadId: string;
  dealId: string;
  accountId: string;
  quotationId: string;
  activityId: string;
  contactName: string;
  companyName: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  attendeeIds: string[];
  visibility: "team" | "private" | string;
  recurrence: string;
  recurrenceUntil: string | null;
  reminderOffsets: number[];
  reminderChannels: CrmReminderChannel[];
  snoozedUntil: string | null;
  completedAt: string | null;
  outcomeNotes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmCalendarReminder {
  id: string;
  eventId: string;
  offsetMinutes: number;
  channel: CrmReminderChannel | string;
  recipientUserId: string;
  recipientEmail: string;
  recipientPhone: string;
  scheduledFor: string;
  status: "pending" | "sent" | "read" | "dismissed" | "failed" | string;
  sentAt: string | null;
  readAt: string | null;
  errorMessage: string;
  eventTitle: string;
  activityType: string;
  eventStatus: string;
  eventStartAt: string;
  companyName: string;
  contactName: string;
  meetingLink: string;
  ownerPhone: string;
  priority: string;
}

export interface CrmCalendarOverlay {
  id: string;
  type: "email_blast" | "deal_close";
  title: string;
  date: string;
  subtitle: string;
  href: string;
}

export interface CrmCalendarPickers {
  reps: { id: string; name: string; email: string; role: string }[];
  leads: { id: string; companyName: string; contactName: string; phone?: string; email?: string }[];
  deals: { id: string; title: string; company: string; contactName?: string; value?: string }[];
  accounts: { id: string; companyName: string; contactName?: string }[];
}

export interface CrmWhatsAppConfigView {
  configured: boolean;
  source: "tenant_db" | "platform_env" | "none";
  enabled: boolean;
  phoneNumberId: string;
  wabaId: string;
  hasAccessToken: boolean;
  envConfigured: boolean;
  templateName: string;
  templateLanguage: string;
  defaultCountryCode: string;
}

export function getActiveCrmTenantSlug(): string {
  if (typeof window !== "undefined") {
    const sub = extractSubdomainOrParam();
    if (sub && sub.trim()) return sub.trim().toLowerCase();
  }
  return "";
}

export async function crmCalendarFetch<T = any>(
  path: string,
  options: {
    method?: string;
    tenantSlug?: string;
    actor?: { id?: string; name?: string; email?: string; role?: string } | null;
    body?: any;
  } = {}
): Promise<T> {
  const tenant = (options.tenantSlug || getActiveCrmTenantSlug()).trim().toLowerCase();
  const sep = path.includes("?") ? "&" : "?";
  const url = tenant ? `${path}${sep}tenant=${encodeURIComponent(tenant)}` : path;

  let actor = options.actor;
  if (!actor && typeof window !== "undefined") {
    try {
      actor = getSignedInERPUser([]) || null;
    } catch {
      actor = null;
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (tenant) headers["x-tenant-slug"] = tenant;
  if (actor?.id) headers["x-user-id"] = String(actor.id);
  if (actor?.email) headers["x-user-email"] = String(actor.email);
  if (actor?.role) headers["x-user-role"] = String(actor.role);
  if (actor?.name) headers["x-user-name"] = String(actor.name);

  const res = await fetch(url, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({ success: false, error: "Invalid JSON response" }));
  if (!res.ok) {
    const err: any = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export const ACTIVITY_TYPE_META: Record<
  string,
  { label: string; badgeClass: string; dotClass: string; chipClass: string }
> = {
  call: {
    label: "Sales Call",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-500",
    chipClass: "bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100",
  },
  meeting: {
    label: "Meeting",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dotClass: "bg-indigo-500",
    chipClass: "bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100",
  },
  demo: {
    label: "Product Demo",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
    dotClass: "bg-purple-500",
    chipClass: "bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100",
  },
  follow_up: {
    label: "Follow-Up",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
    chipClass: "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100",
  },
  proposal_deadline: {
    label: "Proposal Deadline",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
    chipClass: "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100",
  },
  site_visit: {
    label: "Site Visit",
    badgeClass: "bg-cyan-50 text-cyan-700 border-cyan-200",
    dotClass: "bg-cyan-500",
    chipClass: "bg-cyan-50 text-cyan-700 border border-cyan-200 hover:bg-cyan-100",
  },
  email_campaign: {
    label: "Email Campaign",
    badgeClass: "bg-pink-50 text-pink-700 border-pink-200",
    dotClass: "bg-pink-500",
    chipClass: "bg-pink-50 text-pink-700 border border-pink-200 hover:bg-pink-100",
  },
  task: {
    label: "Sales Task",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-500",
    chipClass: "bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200",
  },
};

export function formatReminderOffset(minutes: number): string {
  if (minutes <= 0) return "At start time";
  if (minutes < 60) return `${minutes} min before`;
  if (minutes === 60) return "1 hour before";
  if (minutes < 1440) return `${Math.round(minutes / 60)} hrs before`;
  if (minutes === 1440) return "1 day before";
  return `${Math.round(minutes / 1440)} days before`;
}

export function buildWhatsAppQuickLink(event: Pick<CrmCalendarEvent, "ownerPhone" | "title" | "startAt" | "companyName" | "contactName" | "meetingLink">): string {
  const digits = (event.ownerPhone || "").replace(/\D/g, "");
  const normalized = digits.startsWith("0") && digits.length >= 10 ? `234${digits.slice(1)}` : digits;
  const when = new Date(event.startAt).toLocaleString("en-NG", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const text = [
    `Sales Activity Reminder: ${event.title}`,
    `When: ${when}`,
    event.companyName ? `Account: ${event.companyName}` : "",
    event.contactName ? `Contact: ${event.contactName}` : "",
    event.meetingLink ? `Link: ${event.meetingLink}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return normalized
    ? `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}
