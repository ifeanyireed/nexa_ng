"use client";

import React, { useState, useEffect } from "react";
import {
  Bell,
  Calendar,
  Clock,
  Link2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Users,
  Video,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { NexaModal } from "@/components/nexa/NexaModal";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaInput } from "@/components/nexa/NexaInput";
import {
  ACTIVITY_TYPE_META,
  CrmCalendarEvent,
  CrmCalendarPickers,
  CrmReminderChannel,
  crmCalendarFetch,
} from "@/lib/crm-calendar-client";

interface ScheduleActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (event: CrmCalendarEvent) => void;
  initialEvent?: CrmCalendarEvent | null;
  defaultDate?: string; // YYYY-MM-DD
  prefill?: {
    leadId?: string;
    dealId?: string;
    accountId?: string;
    quotationId?: string;
    companyName?: string;
    contactName?: string;
    title?: string;
    activityType?: string;
    ownerPhone?: string;
  };
  pickers?: CrmCalendarPickers;
  actor?: { id?: string; name?: string; email?: string; role?: string; phone?: string } | null;
  whatsappConfigured?: boolean;
}

const REMINDER_OFFSET_OPTIONS = [
  { value: 10, label: "10m" },
  { value: 15, label: "15m" },
  { value: 30, label: "30m" },
  { value: 60, label: "1h" },
  { value: 180, label: "3h" },
  { value: 1440, label: "1 day" },
];

const DURATION_PRESETS = [
  { minutes: 15, label: "15m" },
  { minutes: 30, label: "30m" },
  { minutes: 60, label: "1h" },
  { minutes: 120, label: "2h" },
];

function toLocalDateInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toLocalTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ScheduleActivityModal({
  isOpen,
  onClose,
  onSaved,
  initialEvent,
  defaultDate,
  prefill,
  pickers,
  actor,
  whatsappConfigured = false,
}: ScheduleActivityModalProps) {
  const [title, setTitle] = useState("");
  const [activityType, setActivityType] = useState("call");
  const [priority, setPriority] = useState("medium");
  const [dateStr, setDateStr] = useState("");
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("10:30");
  const [allDay, setAllDay] = useState(false);
  const [recurrence, setRecurrence] = useState("none");
  const [visibility, setVisibility] = useState<"team" | "private">("team");

  const [leadId, setLeadId] = useState("");
  const [dealId, setDealId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");

  const [ownerId, setOwnerId] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");

  const [location, setLocation] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  const [description, setDescription] = useState("");

  const [reminderOffsets, setReminderOffsets] = useState<number[]>([30]);
  const [reminderChannels, setReminderChannels] = useState<CrmReminderChannel[]>(["in_app", "email"]);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg("");

    if (initialEvent) {
      const start = new Date(initialEvent.startAt);
      const end = new Date(initialEvent.endAt);
      setTitle(initialEvent.title || "");
      setActivityType(initialEvent.activityType || "call");
      setPriority(initialEvent.priority || "medium");
      setDateStr(toLocalDateInput(start));
      setStartTime(toLocalTimeInput(start));
      setEndTime(toLocalTimeInput(end));
      setAllDay(Boolean(initialEvent.allDay));
      setRecurrence(initialEvent.recurrence || "none");
      setVisibility(initialEvent.visibility === "private" ? "private" : "team");
      setLeadId(initialEvent.leadId || "");
      setDealId(initialEvent.dealId || "");
      setAccountId(initialEvent.accountId || "");
      setCompanyName(initialEvent.companyName || "");
      setContactName(initialEvent.contactName || "");
      setOwnerId(initialEvent.ownerId || "");
      setOwnerName(initialEvent.ownerName || "");
      setOwnerEmail(initialEvent.ownerEmail || "");
      setOwnerPhone(initialEvent.ownerPhone || "");
      setLocation(initialEvent.location || "");
      setMeetingLink(initialEvent.meetingLink || "");
      setDescription(initialEvent.description || "");
      setReminderOffsets(
        initialEvent.reminderOffsets?.length ? initialEvent.reminderOffsets : [30]
      );
      setReminderChannels(
        initialEvent.reminderChannels?.length
          ? initialEvent.reminderChannels
          : ["in_app", "email"]
      );
      return;
    }

    const baseDate = defaultDate ? new Date(`${defaultDate}T10:00:00`) : new Date(Date.now() + 60 * 60_000);
    setTitle(prefill?.title || "");
    setActivityType(prefill?.activityType || "call");
    setPriority("medium");
    setDateStr(defaultDate || toLocalDateInput(baseDate));
    setStartTime(defaultDate ? "10:00" : toLocalTimeInput(baseDate));
    const endDefault = new Date(baseDate.getTime() + 30 * 60_000);
    setEndTime(defaultDate ? "10:30" : toLocalTimeInput(endDefault));
    setAllDay(false);
    setRecurrence("none");
    setVisibility("team");
    setLeadId(prefill?.leadId || "");
    setDealId(prefill?.dealId || "");
    setAccountId(prefill?.accountId || "");
    setCompanyName(prefill?.companyName || "");
    setContactName(prefill?.contactName || "");
    setOwnerId(actor?.id || "");
    setOwnerName(actor?.name || "");
    setOwnerEmail(actor?.email || "");
    setOwnerPhone(prefill?.ownerPhone || actor?.phone || "");
    setLocation("");
    setMeetingLink("");
    setDescription("");
    setReminderOffsets([30]);
    setReminderChannels(whatsappConfigured ? ["in_app", "email", "whatsapp"] : ["in_app", "email"]);
  }, [isOpen, initialEvent, defaultDate, prefill, actor, whatsappConfigured]);

  const applyDuration = (minutes: number) => {
    const start = new Date(`${dateStr}T${startTime}:00`);
    if (isNaN(start.getTime())) return;
    const end = new Date(start.getTime() + minutes * 60_000);
    setEndTime(toLocalTimeInput(end));
  };

  const toggleOffset = (val: number) => {
    setReminderOffsets((prev) =>
      prev.includes(val) ? (prev.length > 1 ? prev.filter((x) => x !== val) : prev) : [...prev, val].sort((a, b) => a - b)
    );
  };

  const toggleChannel = (ch: CrmReminderChannel) => {
    setReminderChannels((prev) =>
      prev.includes(ch) ? (prev.length > 1 ? prev.filter((x) => x !== ch) : prev) : [...prev, ch]
    );
  };

  const handleRepChange = (repId: string) => {
    setOwnerId(repId);
    const found = pickers?.reps.find((r) => r.id === repId);
    if (found) {
      setOwnerName(found.name);
      setOwnerEmail(found.email);
    }
  };

  const handleLeadChange = (id: string) => {
    setLeadId(id);
    const found = pickers?.leads.find((l) => l.id === id);
    if (found) {
      if (!companyName) setCompanyName(found.companyName);
      if (!contactName) setContactName(found.contactName);
    }
  };

  const handleDealChange = (id: string) => {
    setDealId(id);
    const found = pickers?.deals.find((d) => d.id === id);
    if (found) {
      if (!companyName) setCompanyName(found.company);
      if (!contactName && found.contactName) setContactName(found.contactName);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg("Please enter an activity title.");
      return;
    }
    if (!dateStr) {
      setErrorMsg("Please choose a date.");
      return;
    }

    const startIso = allDay
      ? new Date(`${dateStr}T08:00:00`).toISOString()
      : new Date(`${dateStr}T${startTime || "10:00"}:00`).toISOString();
    const endIso = allDay
      ? new Date(`${dateStr}T17:00:00`).toISOString()
      : new Date(`${dateStr}T${endTime || "10:30"}:00`).toISOString();

    setIsSaving(true);
    setErrorMsg("");

    try {
      const payload = {
        ...(initialEvent ? { id: initialEvent.id } : {}),
        title: title.trim(),
        activityType,
        priority,
        startAt: startIso,
        endAt: endIso,
        allDay,
        recurrence,
        visibility,
        leadId,
        dealId,
        accountId,
        quotationId: prefill?.quotationId || initialEvent?.quotationId || "",
        companyName: companyName.trim(),
        contactName: contactName.trim(),
        ownerId: ownerId || actor?.id || "",
        ownerName: ownerName.trim() || actor?.name || "Sales Rep",
        ownerEmail: ownerEmail.trim() || actor?.email || "",
        ownerPhone: ownerPhone.trim(),
        location: location.trim(),
        meetingLink: meetingLink.trim(),
        description: description.trim(),
        reminderOffsets,
        reminderChannels,
      };

      const res = await crmCalendarFetch<{ success: boolean; event: CrmCalendarEvent; error?: string }>(
        "/api/erp/crm/calendar",
        {
          method: initialEvent ? "PATCH" : "POST",
          actor,
          body: payload,
        }
      );

      if (res?.event) {
        onSaved(res.event);
        onClose();
      } else {
        setErrorMsg(res?.error || "Failed to save activity.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not save activity.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <NexaModal
      isOpen={isOpen}
      onClose={onClose}
      title={initialEvent ? "Edit Sales Activity" : "Schedule Sales Activity"}
      subtitle="Plan dates, link CRM records, and trigger In-App, Email & WhatsApp reminders."
    >
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        {errorMsg && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <NexaInput
          label="Activity Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Discovery demo with Dangote Procurement Team"
          required
        />

        {/* Activity Type Pills */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">Activity Type</label>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(ACTIVITY_TYPE_META).map(([key, meta]) => {
              const selected = activityType === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActivityType(key)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    selected
                      ? "bg-[#1A56DB] text-white border-[#1A56DB] shadow-xs"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${selected ? "bg-white" : meta.dotClass}`} />
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date, Time & Duration */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#1A56DB]" /> Date & Time
            </span>
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="rounded border-slate-300"
              />
              All day
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date</label>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
              />
            </div>
            {!allDay && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Start</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">End</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                  />
                </div>
              </>
            )}
          </div>

          {!allDay && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 mr-1 flex items-center gap-1">
                <Clock className="w-3 h-3" /> Duration:
              </span>
              {DURATION_PRESETS.map((d) => (
                <button
                  key={d.minutes}
                  type="button"
                  onClick={() => applyDuration(d.minutes)}
                  className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:border-[#1A56DB] hover:text-[#1A56DB] cursor-pointer"
                >
                  {d.label}
                </button>
              ))}
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value)}
                className="ml-auto px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700"
              >
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          )}
        </div>

        {/* Priority & Visibility */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Visibility</label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value === "private" ? "private" : "team")}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900"
            >
              <option value="team">Sales Team (Shared)</option>
              <option value="private">Private (Only Me & Managers)</option>
            </select>
          </div>
        </div>

        {/* CRM Record Links */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {pickers?.leads && pickers.leads.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Link Lead (Optional)</label>
              <select
                value={leadId}
                onChange={(e) => handleLeadChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
              >
                <option value="">— None —</option>
                {pickers.leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.companyName || l.contactName || l.id}
                  </option>
                ))}
              </select>
            </div>
          )}
          {pickers?.deals && pickers.deals.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Link Deal (Optional)</label>
              <select
                value={dealId}
                onChange={(e) => handleDealChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
              >
                <option value="">— None —</option>
                {pickers.deals.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} {d.company ? `(${d.company})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          <NexaInput
            label="Company / Account"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="e.g. Acme Nigeria Ltd"
          />
          <NexaInput
            label="Contact Person"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            placeholder="e.g. Tunde Adeyemi"
          />
        </div>

        {/* Owner & Reminder Destinations */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
              <Users className="w-3 h-3" /> Assigned Rep
            </label>
            {pickers?.reps && pickers.reps.length > 0 ? (
              <select
                value={ownerId}
                onChange={(e) => handleRepChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
              >
                <option value="">Current User</option>
                {pickers.reps.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Rep name"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
              />
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
              <Mail className="w-3 h-3" /> Reminder Email
            </label>
            <input
              type="email"
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              placeholder="rep@company.ng"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
              <Phone className="w-3 h-3" /> WhatsApp Phone
            </label>
            <input
              type="tel"
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
              placeholder="+234 803 000 0000"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
            />
          </div>
        </div>

        {/* Reminders */}
        <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-100 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-[#1A56DB]" /> Automated Reminders
            </span>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-slate-600 mb-1.5">Remind before start</p>
            <div className="flex flex-wrap gap-1.5">
              {REMINDER_OFFSET_OPTIONS.map((opt) => {
                const active = reminderOffsets.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleOffset(opt.value)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-all ${
                      active
                        ? "bg-[#1A56DB] text-white border-[#1A56DB]"
                        : "bg-white text-slate-700 border-slate-200 hover:border-[#1A56DB]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-slate-600 mb-1.5">Delivery channels</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => toggleChannel("in_app")}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer flex items-center gap-1.5 ${
                  reminderChannels.includes("in_app")
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-slate-700 border-slate-200"
                }`}
              >
                <Bell className="w-3 h-3" /> In-App Bell
              </button>
              <button
                type="button"
                onClick={() => toggleChannel("email")}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer flex items-center gap-1.5 ${
                  reminderChannels.includes("email")
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white text-slate-700 border-slate-200"
                }`}
              >
                <Mail className="w-3 h-3" /> Email (SMTP)
              </button>
              <button
                type="button"
                onClick={() => toggleChannel("whatsapp")}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer flex items-center gap-1.5 ${
                  reminderChannels.includes("whatsapp")
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-700 border-slate-200"
                }`}
              >
                <MessageSquare className="w-3 h-3" /> WhatsApp
                {whatsappConfigured && <CheckCircle2 className="w-3 h-3" />}
              </button>
            </div>
            {reminderChannels.includes("whatsapp") && !whatsappConfigured && (
              <p className="text-[11px] text-amber-700 mt-1.5">
                WhatsApp Cloud API isn&apos;t connected yet. Configure it under <strong>WhatsApp Setup</strong> to send automatically, or use the 1-click WhatsApp quick-send link from the calendar.
              </p>
            )}
          </div>
        </div>

        {/* Location & Meeting Link */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
              <MapPin className="w-3 h-3" /> Location (Optional)
            </label>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Victoria Island Office"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
              <Video className="w-3 h-3" /> Meeting Link (Optional)
            </label>
            <input
              value={meetingLink}
              onChange={(e) => setMeetingLink(e.target.value)}
              placeholder="https://meet.google.com/..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
            <Link2 className="w-3 h-3" /> Agenda / Notes
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Key talking points, pricing objectives, or prep notes..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 resize-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
          <NexaButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </NexaButton>
          <NexaButton type="submit" variant="primary" disabled={isSaving}>
            {isSaving ? "Saving..." : initialEvent ? "Save Changes" : "Schedule Activity"}
          </NexaButton>
        </div>
      </form>
    </NexaModal>
  );
}
