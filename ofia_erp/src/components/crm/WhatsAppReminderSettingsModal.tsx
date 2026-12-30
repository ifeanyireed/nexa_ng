"use client";

import React, { useState, useEffect } from "react";
import {
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Send,
  ShieldCheck,
} from "lucide-react";
import { NexaModal } from "@/components/nexa/NexaModal";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaInput } from "@/components/nexa/NexaInput";
import { CrmWhatsAppConfigView, crmCalendarFetch } from "@/lib/crm-calendar-client";

interface WhatsAppReminderSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (configured: boolean) => void;
  actor?: { id?: string; name?: string; email?: string; role?: string } | null;
}

export function WhatsAppReminderSettingsModal({
  isOpen,
  onClose,
  onSaved,
  actor,
}: WhatsAppReminderSettingsModalProps) {
  const [config, setConfig] = useState<CrmWhatsAppConfigView | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateLanguage, setTemplateLanguage] = useState("en_US");
  const [defaultCountryCode, setDefaultCountryCode] = useState("234");
  const [testPhone, setTestPhone] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg(null);
    setAccessToken("");
    setIsLoading(true);
    crmCalendarFetch<{ success: boolean; config: CrmWhatsAppConfigView }>(
      "/api/erp/crm/calendar/whatsapp-settings",
      { actor }
    )
      .then((res) => {
        if (res?.config) {
          setConfig(res.config);
          setEnabled(Boolean(res.config.enabled));
          setPhoneNumberId(res.config.phoneNumberId || "");
          setWabaId(res.config.wabaId || "");
          setTemplateName(res.config.templateName || "");
          setTemplateLanguage(res.config.templateLanguage || "en_US");
          setDefaultCountryCode(res.config.defaultCountryCode || "234");
        }
      })
      .catch((err) => {
        setStatusMsg({ type: "err", text: err?.message || "Failed to load WhatsApp settings" });
      })
      .finally(() => setIsLoading(false));
  }, [isOpen, actor]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusMsg(null);
    try {
      const res = await crmCalendarFetch<{ success: boolean; configured: boolean; message: string }>(
        "/api/erp/crm/calendar/whatsapp-settings",
        {
          method: "PUT",
          actor,
          body: {
            enabled,
            phoneNumberId,
            wabaId,
            accessToken: accessToken.trim() || undefined,
            templateName,
            templateLanguage,
            defaultCountryCode,
          },
        }
      );
      setStatusMsg({ type: "ok", text: res.message || "WhatsApp settings saved." });
      setAccessToken("");
      onSaved?.(Boolean(res.configured));
      const refreshed = await crmCalendarFetch<{ config: CrmWhatsAppConfigView }>(
        "/api/erp/crm/calendar/whatsapp-settings",
        { actor }
      ).catch(() => null);
      if (refreshed?.config) setConfig(refreshed.config);
    } catch (err: any) {
      setStatusMsg({ type: "err", text: err?.message || "Could not save settings." });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!testPhone.trim()) {
      setStatusMsg({ type: "err", text: "Enter a WhatsApp phone number to send a test message." });
      return;
    }
    setIsTesting(true);
    setStatusMsg(null);
    try {
      const res = await crmCalendarFetch<{ success: boolean; message: string }>(
        "/api/erp/crm/calendar/whatsapp-settings",
        {
          method: "POST",
          actor,
          body: { testPhone: testPhone.trim() },
        }
      );
      setStatusMsg({ type: "ok", text: res.message || "Test WhatsApp message sent!" });
    } catch (err: any) {
      setStatusMsg({ type: "err", text: err?.message || "Test WhatsApp failed." });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <NexaModal
      isOpen={isOpen}
      onClose={onClose}
      title="WhatsApp Reminder Setup"
      subtitle="Connect Meta WhatsApp Business Cloud API for automatic sales activity reminders."
    >
      <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        {/* Status Banner */}
        <div
          className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
            config?.configured
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-amber-50 border-amber-200 text-amber-800"
          }`}
        >
          {config?.configured ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          )}
          <div>
            <p className="font-bold">
              {config?.source === "tenant_db"
                ? "Connected via Tenant Meta Cloud API"
                : config?.source === "platform_env"
                ? "Connected via Platform Environment Variables"
                : "Not Connected — Using 1-Click wa.me Fallback"}
            </p>
            <p className="mt-0.5 opacity-90">
              {config?.configured
                ? "Automated WhatsApp reminders will dispatch through Meta Graph API v20.0 when due."
                : "Enter your Meta WhatsApp Cloud API credentials below to send reminders automatically."}
            </p>
          </div>
        </div>

        {/* Setup Steps */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 space-y-1">
          <p className="font-bold text-slate-900 flex items-center gap-1.5 mb-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1A56DB]" /> Quick Setup (Meta WhatsApp Cloud API)
          </p>
          <p>1. Open <strong>developers.facebook.com</strong> → Create a Business App → Add <strong>WhatsApp</strong>.</p>
          <p>2. Copy your <strong>Phone Number ID</strong> and <strong>WhatsApp Business Account (WABA) ID</strong>.</p>
          <p>3. Create a <strong>Permanent System User Token</strong> in Meta Business Suite with <code>whatsapp_business_messaging</code>.</p>
          <p>4. Optional (for delivery outside 24h window): add an approved <strong>Utility Template</strong> with 4 body variables: Title, Date/Time, Account/Contact, Notes.</p>
        </div>

        {statusMsg && (
          <div
            className={`p-3 rounded-xl border text-xs font-medium ${
              statusMsg.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {isLoading ? (
          <div className="py-8 text-center text-xs text-slate-500">Loading settings...</div>
        ) : (
          <form onSubmit={handleSave} className="space-y-3">
            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-white cursor-pointer">
              <div>
                <p className="text-xs font-bold text-slate-900">Enable Automated WhatsApp Reminders</p>
                <p className="text-[11px] text-slate-500">Dispatch scheduled reminders from this tenant&apos;s WhatsApp number.</p>
              </div>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <NexaInput
                label="Phone Number ID"
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="e.g. 109283746501234"
              />
              <NexaInput
                label="WABA ID (Optional)"
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                placeholder="e.g. 201928374650123"
              />
            </div>

            <NexaInput
              label={config?.hasAccessToken ? "Permanent Access Token (Saved — leave blank to keep)" : "Permanent Access Token"}
              type="password"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder={config?.hasAccessToken ? "••••••••••••••••••••" : "EAAG..."}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <NexaInput
                label="Template Name (Optional)"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="sales_activity_reminder"
              />
              <NexaInput
                label="Template Language"
                value={templateLanguage}
                onChange={(e) => setTemplateLanguage(e.target.value)}
                placeholder="en_US"
              />
              <NexaInput
                label="Country Code"
                value={defaultCountryCode}
                onChange={(e) => setDefaultCountryCode(e.target.value)}
                placeholder="234"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <NexaButton type="button" variant="secondary" onClick={onClose}>
                Close
              </NexaButton>
              <NexaButton type="submit" variant="primary" disabled={isSaving}>
                {isSaving ? "Saving..." : "Save Settings"}
              </NexaButton>
            </div>
          </form>
        )}

        {/* Test Message Section */}
        <div className="pt-3 border-t border-slate-200 space-y-2">
          <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-emerald-600" /> Send Test WhatsApp Reminder
          </p>
          <div className="flex gap-2">
            <input
              type="tel"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="+234 803 000 0000"
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
            />
            <NexaButton
              type="button"
              variant="secondary"
              onClick={handleSendTest}
              disabled={isTesting}
            >
              <Send className="w-3.5 h-3.5 mr-1.5" />
              {isTesting ? "Sending..." : "Send Test"}
            </NexaButton>
          </div>
        </div>
      </div>
    </NexaModal>
  );
}
