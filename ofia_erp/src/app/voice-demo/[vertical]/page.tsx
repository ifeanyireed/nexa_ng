"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { VOICE_TEMPLATES } from "@/lib/voice-templates";
import {
  PhoneCall,
  Send,
  Volume2,
  VolumeX,
  ShieldAlert,
  CheckCircle2,
  Sparkles,
  Loader2,
} from "lucide-react";

interface ChatTurn {
  speaker: "ai" | "caller";
  text: string;
  toolTrace?: string[];
  guardrailTriggered?: boolean;
}

const VERTICAL_TABS = [
  { key: "retail", label: "Retail" },
  { key: "hospitality", label: "Hotels" },
  { key: "healthcare", label: "Healthcare" },
  { key: "real_estate", label: "Real Estate" },
  { key: "professional", label: "Prof. Services" },
  { key: "logistics", label: "Logistics" },
];

function VoiceDemoContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const vertical = String(params?.vertical || "retail").toLowerCase();
  const tenantSlug = searchParams.get("tenant") || "";

  const template =
    VOICE_TEMPLATES.find((t) => t.vertical === vertical) || VOICE_TEMPLATES[0];

  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      speaker: "ai",
      text: `${template.defaultDisclosure} ${template.defaultGreeting}`,
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [speakAloud, setSpeakAloud] = useState(true);

  // Lead capture
  const [prospectName, setProspectName] = useState("");
  const [prospectCompany, setProspectCompany] = useState("");
  const [prospectPhone, setProspectPhone] = useState("");
  const [prospectEmail, setProspectEmail] = useState("");
  const [submittingLead, setSubmittingLead] = useState(false);
  const [leadSaved, setLeadSaved] = useState<string | null>(null);

  const speakText = (text: string) => {
    if (!speakAloud || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {}
  };

  const sendMessage = async (msgText: string) => {
    const clean = msgText.trim();
    if (!clean || sending) return;
    setTurns((prev) => [...prev, { speaker: "caller", text: clean }]);
    setInput("");
    setSending(true);
    try {
      const qs = tenantSlug ? `?tenant=${encodeURIComponent(tenantSlug)}` : "";
      const res = await fetch(`/api/voice-demo/${encodeURIComponent(vertical)}${qs}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean, tenantSlug }),
      });
      const json = await res.json();
      const reply = json?.reply || "Thank you for calling.";
      setTurns((prev) => [
        ...prev,
        {
          speaker: "ai",
          text: reply,
          toolTrace: json?.toolTrace || [],
          guardrailTriggered: Boolean(json?.guardrailTriggered),
        },
      ]);
      speakText(reply);
    } finally {
      setSending(false);
    }
  };

  const handleCaptureLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prospectName.trim() || !prospectPhone.trim()) return;
    setSubmittingLead(true);
    try {
      const qs = tenantSlug ? `?tenant=${encodeURIComponent(tenantSlug)}` : "";
      const res = await fetch(`/api/voice-demo/${encodeURIComponent(vertical)}${qs}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "capture_lead",
          tenantSlug,
          prospectName: prospectName.trim(),
          prospectCompany: prospectCompany.trim(),
          prospectPhone: prospectPhone.trim(),
          prospectEmail: prospectEmail.trim(),
          transcript: turns,
        }),
      });
      const json = await res.json();
      if (json?.success) {
        setLeadSaved("Request submitted! Our team will activate your AI Employee pilot shortly.");
        setProspectName("");
        setProspectCompany("");
        setProspectPhone("");
        setProspectEmail("");
      }
    } finally {
      setSubmittingLead(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-400 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ofia — AI Employees for Every Business</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight">{template.name}</h1>
            <p className="text-xs text-slate-400 mt-1">{template.tagline}</p>
          </div>
          <button
            type="button"
            onClick={() => setSpeakAloud((v) => !v)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold self-start"
          >
            {speakAloud ? <Volume2 className="w-4 h-4 text-blue-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
            <span>{speakAloud ? "Voice Playback On" : "Voice Playback Muted"}</span>
          </button>
        </div>

        {/* VERTICAL SWITCHER */}
        <div className="flex items-center gap-2 flex-wrap">
          {VERTICAL_TABS.map((tab) => {
            const href = tenantSlug
              ? `/voice-demo/${tab.key}?tenant=${encodeURIComponent(tenantSlug)}`
              : `/voice-demo/${tab.key}`;
            const active = tab.key === vertical;
            return (
              <Link
                key={tab.key}
                href={href}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  active
                    ? "bg-blue-600 border-blue-500 text-white"
                    : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LIVE INTERACTIVE CALL SIMULATOR */}
          <div className="lg:col-span-8 rounded-3xl border border-slate-800 bg-slate-900 p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <PhoneCall className="w-4 h-4 text-emerald-400" />
                  <span>Interactive Demo Call</span>
                  {tenantSlug && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-mono text-[10px]">
                      Live ERP: {tenantSlug}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-mono text-slate-400">{template.roleType}</span>
              </div>

              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {turns.map((t, idx) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-2xl text-xs space-y-1.5 ${
                      t.speaker === "ai"
                        ? "bg-slate-800/80 border border-slate-700 mr-8"
                        : "bg-blue-600/20 border border-blue-500/30 ml-8"
                    }`}
                  >
                    <div className="font-bold text-[10px] uppercase tracking-wider text-slate-400">
                      {t.speaker === "ai" ? template.name : "Prospect Caller"}
                    </div>
                    <p className="leading-relaxed">{t.text}</p>
                    {t.guardrailTriggered && (
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-400">
                        <ShieldAlert className="w-3 h-3" /> Compliance Guardrail Enforced
                      </div>
                    )}
                    {t.toolTrace && t.toolTrace.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        {t.toolTrace.map((tool, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 font-mono text-[10px]"
                          >
                            tool:{tool}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {sending && (
                  <div className="text-xs text-slate-400 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                    <span>Querying live ERP tools...</span>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="flex flex-wrap gap-1.5">
                {template.sampleUtterances.map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sendMessage(sample)}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-left"
                  >
                    &ldquo;{sample}&rdquo;
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage(input);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Type what a caller would ask..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Ask</span>
                </button>
              </form>
            </div>
          </div>

          {/* DEPLOY THIS AI EMPLOYEE LEAD CAPTURE */}
          <div className="lg:col-span-4 rounded-3xl border border-slate-800 bg-slate-900 p-5 space-y-4 self-start">
            <h3 className="text-sm font-extrabold">Deploy This AI Employee</h3>
            <p className="text-xs text-slate-400">
              Want this {vertical.replace("_", " ")} AI Employee answering your business calls? Request activation below.
            </p>

            {leadSaved && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{leadSaved}</span>
              </div>
            )}

            <form onSubmit={handleCaptureLead} className="space-y-3">
              <input
                type="text"
                required
                value={prospectName}
                onChange={(e) => setProspectName(e.target.value)}
                placeholder="Your Full Name *"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs"
              />
              <input
                type="text"
                value={prospectCompany}
                onChange={(e) => setProspectCompany(e.target.value)}
                placeholder="Business / Company Name"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs"
              />
              <input
                type="text"
                required
                value={prospectPhone}
                onChange={(e) => setProspectPhone(e.target.value)}
                placeholder="Phone Number (+234...) *"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs"
              />
              <input
                type="email"
                value={prospectEmail}
                onChange={(e) => setProspectEmail(e.target.value)}
                placeholder="Work Email"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs"
              />
              <button
                type="submit"
                disabled={submittingLead}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold"
              >
                {submittingLead ? "Submitting..." : "Book Pilot Activation"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VoiceDemoPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-xs">
          Loading Ofia Voice AI Demo...
        </div>
      }
    >
      <VoiceDemoContent />
    </Suspense>
  );
}
