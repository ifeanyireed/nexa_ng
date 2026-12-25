"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { voiceFetch } from "@/lib/voice-client";
import { VOICE_TEMPLATES, type VoiceAgentTemplate } from "@/lib/voice-templates";
import {
  Sparkles,
  Bot,
  ShieldCheck,
  FileText,
  Phone,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  Loader2,
} from "lucide-react";

const STEPS = [
  { num: 1, label: "Vertical & Role", icon: Bot },
  { num: 2, label: "Voice & Guardrails", icon: ShieldCheck },
  { num: 3, label: "Knowledge & Tools", icon: FileText },
  { num: 4, label: "DID & Launch", icon: Phone },
];

export default function VoiceSetupWizardPage() {
  const [step, setStep] = useState(1);
  const [selectedTemplate, setSelectedTemplate] = useState<VoiceAgentTemplate>(
    VOICE_TEMPLATES[0]
  );

  // Step 2: Persona & Guardrails
  const [name, setName] = useState(VOICE_TEMPLATES[0].name);
  const [voiceId, setVoiceId] = useState("en-NG-Standard-A");
  const [greetingText, setGreetingText] = useState(VOICE_TEMPLATES[0].defaultGreeting);
  const [disclosureText, setDisclosureText] = useState(VOICE_TEMPLATES[0].defaultDisclosure);
  const [systemPrompt, setSystemPrompt] = useState(VOICE_TEMPLATES[0].defaultSystemPrompt);
  const [escalationPhone, setEscalationPhone] = useState("");
  const [hoursStart, setHoursStart] = useState("08:00");
  const [hoursEnd, setHoursEnd] = useState("18:00");

  // Step 3: Tools & KB
  const [permittedTools, setPermittedTools] = useState<string[]>(
    VOICE_TEMPLATES[0].permittedTools
  );
  const [syncShopCatalog, setSyncShopCatalog] = useState(true);
  const [quickFaqTitle, setQuickFaqTitle] = useState("");
  const [quickFaqBody, setQuickFaqBody] = useState("");

  // Step 4: DID & Deploy
  const [didNumber, setDidNumber] = useState("");
  const [providerAgentId, setProviderAgentId] = useState("");
  const [deploying, setDeploying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deployedAgentId, setDeployedAgentId] = useState<string | null>(null);

  const handleSelectTemplate = (tpl: VoiceAgentTemplate) => {
    setSelectedTemplate(tpl);
    setName(tpl.name);
    setGreetingText(tpl.defaultGreeting);
    setDisclosureText(tpl.defaultDisclosure);
    setSystemPrompt(tpl.defaultSystemPrompt);
    setPermittedTools(tpl.permittedTools);
    setSyncShopCatalog(tpl.vertical === "retail");
  };

  const toggleTool = (tool: string) => {
    setPermittedTools((prev) =>
      prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool]
    );
  };

  const handleDeploy = async () => {
    setDeploying(true);
    setError(null);
    try {
      const agRes = await voiceFetch("/api/erp/voice/agents", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim() || selectedTemplate.name,
          roleType: selectedTemplate.roleType,
          vertical: selectedTemplate.vertical,
          templateKey: selectedTemplate.key,
          voiceId,
          greetingText: greetingText.trim(),
          disclosureText: disclosureText.trim(),
          systemPrompt: systemPrompt.trim(),
          escalationPhone: escalationPhone.trim(),
          operatingHours: {
            timezone: "Africa/Lagos",
            start: hoursStart,
            end: hoursEnd,
            days: [1, 2, 3, 4, 5, 6],
          },
          permittedTools,
          guardrails: selectedTemplate.guardrails,
          providerAgentId: providerAgentId.trim(),
          assignedDidNumber: didNumber.trim(),
        }),
      });
      const agJson = await agRes.json();
      if (!agRes.ok || !agJson.success) {
        throw new Error(agJson?.error || "Failed to deploy AI Employee");
      }

      const newAgentId = agJson.agent.id;

      if (syncShopCatalog) {
        await voiceFetch("/api/erp/voice/knowledge", {
          method: "POST",
          body: JSON.stringify({ action: "sync_shop_catalog", agentId: newAgentId }),
        }).catch(() => null);
      }

      if (quickFaqTitle.trim() && quickFaqBody.trim()) {
        await voiceFetch("/api/erp/voice/knowledge", {
          method: "POST",
          body: JSON.stringify({
            agentId: newAgentId,
            title: quickFaqTitle.trim(),
            sourceType: "faq",
            contentText: quickFaqBody.trim(),
          }),
        }).catch(() => null);
      }

      if (didNumber.trim()) {
        await voiceFetch("/api/erp/voice/telephony/numbers", {
          method: "POST",
          body: JSON.stringify({
            phoneNumber: didNumber.trim(),
            provider: "VOICEBIP",
            assignedAgentId: newAgentId,
            direction: "both",
          }),
        }).catch(() => null);
      }

      setDeployedAgentId(newAgentId);
    } catch (err: any) {
      setError(err?.message || "Deployment failed");
    } finally {
      setDeploying(false);
    }
  };

  return (
    <ErpAdminShell
      activeModule="ai"
      title="AI Employee Setup Wizard"
      action={
        <Link href="/erp/admin/ai/agents">
          <NexaButton size="sm" variant="outline" leftIcon={<Bot className="w-3.5 h-3.5" />}>
            AI Employees Roster
          </NexaButton>
        </Link>
      }
    >
      <div className="space-y-6 max-w-5xl mx-auto">
        {error && (
          <NexaCard className="p-4 border-rose-500/30 bg-rose-500/5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-rose-600 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-xs font-bold text-rose-600 underline">
              Dismiss
            </button>
          </NexaCard>
        )}

        {/* STEPPER */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.num;
            const done = step > s.num || Boolean(deployedAgentId);
            return (
              <button
                key={s.num}
                type="button"
                disabled={Boolean(deployedAgentId)}
                onClick={() => setStep(s.num)}
                className={`p-3 rounded-2xl border text-left transition-all flex items-center gap-2.5 ${
                  active
                    ? "border-[#0069FF] bg-[#0069FF]/10 text-[#0069FF]"
                    : done
                    ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-600"
                    : "border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-[var(--nexa-text-muted)]"
                }`}
              >
                <div className="w-7 h-7 rounded-lg bg-current/10 flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase">Step {s.num}</div>
                  <div className="text-xs font-bold truncate">{s.label}</div>
                </div>
              </button>
            );
          })}
        </div>

        {deployedAgentId ? (
          <NexaCard className="p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-black text-[var(--nexa-text-primary)]">
              AI Employee Deployed &amp; Active!
            </h3>
            <p className="text-xs text-[var(--nexa-text-muted)] max-w-md mx-auto">
              <strong>{name}</strong> ({selectedTemplate.vertical} · {selectedTemplate.roleType}) is now registered in your tenant&apos;s dedicated Voice OS database.
            </p>
            <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
              <Link href="/erp/admin/ai/agents">
                <NexaButton size="sm" variant="primary">
                  View AI Employees
                </NexaButton>
              </Link>
              <Link href="/erp/admin/ai/knowledge">
                <NexaButton size="sm" variant="outline">
                  Manage Knowledge Base
                </NexaButton>
              </Link>
              <NexaButton
                size="sm"
                variant="outline"
                onClick={() => {
                  setDeployedAgentId(null);
                  setStep(1);
                }}
              >
                Deploy Another AI Employee
              </NexaButton>
            </div>
          </NexaCard>
        ) : (
          <>
            {/* STEP 1 */}
            {step === 1 && (
              <NexaCard className="p-6 space-y-5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#0069FF]" />
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                      Step 1 — Choose Enterprise Vertical &amp; AI Employee Role
                    </h3>
                    <p className="text-xs text-[var(--nexa-text-muted)]">
                      Pick a pre-built industry template with tailored scripts, ERP tool bindings, and compliance guardrails.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {VOICE_TEMPLATES.map((tpl) => {
                    const selected = selectedTemplate.key === tpl.key;
                    return (
                      <button
                        key={tpl.key}
                        type="button"
                        onClick={() => handleSelectTemplate(tpl)}
                        className={`p-4 rounded-2xl border text-left transition-all space-y-2 ${
                          selected
                            ? "border-[#0069FF] bg-[#0069FF]/5 ring-1 ring-[#0069FF]/20"
                            : "border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] hover:border-[#0069FF]/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[var(--nexa-text-primary)]">
                            {tpl.name}
                          </span>
                          <NexaBadge variant={selected ? "brand" : "neutral"}>{tpl.badge}</NexaBadge>
                        </div>
                        <p className="text-[11px] text-[var(--nexa-text-muted)] leading-relaxed">
                          {tpl.description}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-mono text-[var(--nexa-text-secondary)]">
                          <span className="px-2 py-0.5 rounded bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)]">
                            {tpl.vertical}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)]">
                            {tpl.roleType}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)]">
                            {tpl.permittedTools.length} ERP tools
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex justify-end pt-3 border-t border-[var(--nexa-border)]">
                  <NexaButton size="sm" variant="primary" rightIcon={<ArrowRight className="w-3.5 h-3.5" />} onClick={() => setStep(2)}>
                    Next: Voice &amp; Guardrails
                  </NexaButton>
                </div>
              </NexaCard>
            )}

            {/* STEP 2 */}
            {step === 2 && (
              <NexaCard className="p-6 space-y-4">
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Step 2 — Customize Voice, Greeting &amp; Guardrails
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="AI Employee Name"
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  />
                  <select
                    value={voiceId}
                    onChange={(e) => setVoiceId(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  >
                    <option value="en-NG-Standard-A">Nigerian English (Female · en-NG-Standard-A)</option>
                    <option value="en-NG-Standard-B">Nigerian English (Male · en-NG-Standard-B)</option>
                    <option value="en-GB-Neural2-A">Executive British (en-GB-Neural2-A)</option>
                  </select>
                  <input
                    type="text"
                    value={escalationPhone}
                    onChange={(e) => setEscalationPhone(e.target.value)}
                    placeholder="Human Transfer Phone (+234...)"
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={hoursStart}
                      onChange={(e) => setHoursStart(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                    />
                    <span className="text-xs text-[var(--nexa-text-muted)]">to</span>
                    <input
                      type="time"
                      value={hoursEnd}
                      onChange={(e) => setHoursEnd(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                    />
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={greetingText}
                  onChange={(e) => setGreetingText(e.target.value)}
                  placeholder="Opening greeting..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <textarea
                  rows={2}
                  value={disclosureText}
                  onChange={(e) => setDisclosureText(e.target.value)}
                  placeholder="Mandatory AI disclosure..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />
                <textarea
                  rows={3}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  placeholder="System instructions..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs"
                />

                {selectedTemplate.vertical === "healthcare" && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Healthcare Guardrail Locked: Clinical diagnosis &amp; prescriptions disabled; urgent cases auto-transfer.</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-[var(--nexa-border)]">
                  <NexaButton size="sm" variant="outline" leftIcon={<ArrowLeft className="w-3.5 h-3.5" />} onClick={() => setStep(1)}>
                    Back
                  </NexaButton>
                  <NexaButton size="sm" variant="primary" rightIcon={<ArrowRight className="w-3.5 h-3.5" />} onClick={() => setStep(3)}>
                    Next: Knowledge &amp; Tools
                  </NexaButton>
                </div>
              </NexaCard>
            )}

            {/* STEP 3 */}
            {step === 3 && (
              <NexaCard className="p-6 space-y-4">
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Step 3 — Permitted ERP Tools &amp; Knowledge Base
                </h3>

                <div className="flex flex-wrap gap-2">
                  {selectedTemplate.permittedTools.map((tool) => {
                    const active = permittedTools.includes(tool);
                    return (
                      <button
                        key={tool}
                        type="button"
                        onClick={() => toggleTool(tool)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border ${
                          active
                            ? "bg-[#0069FF]/10 border-[#0069FF] text-[#0069FF]"
                            : "bg-[var(--nexa-bg-base)] border-[var(--nexa-border)] text-[var(--nexa-text-muted)]"
                        }`}
                      >
                        {tool}
                      </button>
                    );
                  })}
                </div>

                <label className="p-3.5 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-center gap-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncShopCatalog}
                    onChange={(e) => setSyncShopCatalog(e.target.checked)}
                  />
                  <span>Sync live Shop Inventory Catalog to this AI Employee on launch</span>
                </label>

                <div className="space-y-2 p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)]">
                  <div className="text-xs font-bold text-[var(--nexa-text-primary)]">
                    Optional Starter FAQ
                  </div>
                  <input
                    type="text"
                    value={quickFaqTitle}
                    onChange={(e) => setQuickFaqTitle(e.target.value)}
                    placeholder="FAQ Title (e.g. Store Branches & Delivery Areas)"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-xs"
                  />
                  <textarea
                    rows={3}
                    value={quickFaqBody}
                    onChange={(e) => setQuickFaqBody(e.target.value)}
                    placeholder="Approved answers..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] text-xs"
                  />
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--nexa-border)]">
                  <NexaButton size="sm" variant="outline" leftIcon={<ArrowLeft className="w-3.5 h-3.5" />} onClick={() => setStep(2)}>
                    Back
                  </NexaButton>
                  <NexaButton size="sm" variant="primary" rightIcon={<ArrowRight className="w-3.5 h-3.5" />} onClick={() => setStep(4)}>
                    Next: DID &amp; Launch
                  </NexaButton>
                </div>
              </NexaCard>
            )}

            {/* STEP 4 */}
            {step === 4 && (
              <NexaCard className="p-6 space-y-4">
                <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                  Step 4 — Assign Phone Number (DID) &amp; Deploy
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={didNumber}
                    onChange={(e) => setDidNumber(e.target.value)}
                    placeholder="Inbound/Outbound DID (+234..., optional)"
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={providerAgentId}
                    onChange={(e) => setProviderAgentId(e.target.value)}
                    placeholder="Voicebip Agent ID (optional)"
                    className="px-3 py-2 rounded-xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] text-xs font-mono"
                  />
                </div>

                <div className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] space-y-1 text-xs">
                  <div><strong>Name:</strong> {name}</div>
                  <div><strong>Vertical / Role:</strong> {selectedTemplate.vertical} · {selectedTemplate.roleType}</div>
                  <div><strong>Permitted ERP Tools:</strong> {permittedTools.join(", ") || "None"}</div>
                  <div><strong>Operating Hours:</strong> {hoursStart} – {hoursEnd} (Africa/Lagos)</div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--nexa-border)]">
                  <NexaButton size="sm" variant="outline" leftIcon={<ArrowLeft className="w-3.5 h-3.5" />} onClick={() => setStep(3)}>
                    Back
                  </NexaButton>
                  <NexaButton
                    size="sm"
                    variant="primary"
                    disabled={deploying}
                    onClick={handleDeploy}
                    leftIcon={deploying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  >
                    {deploying ? "Deploying..." : "Deploy AI Employee"}
                  </NexaButton>
                </div>
              </NexaCard>
            )}
          </>
        )}
      </div>
    </ErpAdminShell>
  );
}
