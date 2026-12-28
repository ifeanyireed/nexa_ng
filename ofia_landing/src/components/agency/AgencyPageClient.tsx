"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Briefcase,
  Building2,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Layers,
  Megaphone,
  PhoneCall,
  Rocket,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";

interface AgencyPackage {
  id: string;
  name: string;
  badge: string;
  price: string;
  cadence: string;
  description: string;
  features: string[];
  popular?: boolean;
  packageSlug: string;
}

const LAUNCH_SPRINTS: AgencyPackage[] = [
  {
    id: "storefront-sprint",
    name: "Storefront Launch-in-10-Days",
    badge: "Fastest Go-Live",
    price: "₦250,000",
    cadence: "one-off sprint",
    description:
      "Go from zero to a branded vertical storefront (.ofia.shop + custom domain) with live payments and order tracking.",
    features: [
      "Full vertical storefront setup & brand theme customization",
      "Up to 150 SKUs structured, priced & uploaded with categories",
      "Paystack / Nomba & Protected Escrow checkout configuration",
      "WhatsApp & Link-in-Bio (/bio) storefront funnel connection",
      "2-hour operator handoff & staff order fulfillment training",
    ],
    packageSlug: "Storefront+Launch+Sprint",
  },
  {
    id: "erp-rollout-sprint",
    name: "Full ERP, POS & Accounting Rollout",
    badge: "Most Popular",
    price: "₦650,000",
    cadence: "14-day sprint",
    popular: true,
    description:
      "End-to-end migration off spreadsheets and paper ledgers into multi-branch POS, inventory, HR, and FIRS-ready accounting.",
    features: [
      "Dedicated Neon DB workspace & multi-branch RBAC setup (15 roles)",
      "Physical stocktake import, barcode SKUs & warehouse GRN setup",
      "Chart of Accounts, FIRS 7.5% VAT & opening balance migration",
      "POS counter terminals & receipt/waybill printer configuration",
      "On-site or live remote training for Cashiers, Accountants & Managers",
    ],
    packageSlug: "Full+ERP+Rollout+Sprint",
  },
  {
    id: "ai-crm-sprint",
    name: "AI Voice & CRM Growth Setup",
    badge: "Sales Automation",
    price: "₦400,000",
    cadence: "10-day sprint",
    description:
      "Deploy autonomous AI Voice Agents (+234 Voicebip routes) and CRM outreach pipelines that qualify leads 24/7.",
    features: [
      "Custom AI Receptionist or Sales Agent scripting & knowledge base",
      "Voicebip (+234) DID provisioning & DNC/compliance guardrails",
      "Visual CRM deal pipeline, lead capture forms & automated follow-ups",
      "Email & WhatsApp broadcast templates wired to live CRM stages",
      "Live test calls, QA tuning & team CRM playbook handoff",
    ],
    packageSlug: "AI+Voice+and+CRM+Setup",
  },
];

const MANAGED_RETAINERS: AgencyPackage[] = [
  {
    id: "social-growth-retainer",
    name: "Social Commerce & Growth Retainer",
    badge: "Revenue Engine",
    price: "₦350,000",
    cadence: "per month",
    description:
      "Done-for-you content, paid ads, and DM-to-Order conversion managed directly inside your Ofia Social Media Manager.",
    features: [
      "Monthly content calendar & creative production across IG/FB/TikTok",
      "DM-to-Order automation & unified social inbox → CRM handoff",
      "Meta & Google ad campaign management with live SKU stock-sync",
      "Creator/affiliate tracking & employee advocacy campaigns",
      "Monthly ROAS & revenue attribution report tied to ledger payouts",
    ],
    packageSlug: "Social+Commerce+Growth+Retainer",
  },
  {
    id: "ops-accounting-retainer",
    name: "Operations, Inventory & Accounting Partner",
    badge: "Most Popular",
    price: "₦500,000",
    cadence: "per month",
    popular: true,
    description:
      "Your fractional finance, inventory control, and ERP operations desk—keeping every branch reconciled and tax-ready.",
    features: [
      "Weekly multi-branch POS, bank & escrow payout reconciliation",
      "Monthly FIRS 7.5% VAT schedules, AP/AR aging & management P&L",
      "Warehouse stock audits, reorder alerts & supplier PO management",
      "Payroll processing, staff attendance & HR appraisal administration",
      "Dedicated Ofia Operations Specialist with weekly executive review",
    ],
    packageSlug: "Operations+and+Accounting+Retainer",
  },
  {
    id: "enterprise-agency-sla",
    name: "Enterprise Full-Stack Agency & SLA",
    badge: "Custom / Hybrid",
    price: "Custom",
    cadence: "retainer or rev-share",
    description:
      "Bespoke multi-company execution combining software engineering, growth marketing, fleet/AEC rollouts, and 24/7 SLA.",
    features: [
      "Dedicated cross-functional pod (PM, Growth, Finance & Solutions Eng)",
      "Custom API integrations, legacy ERP migration & white-label mobile apps",
      "Multi-brand social commerce, AI Voice outbound & field-ops coordination",
      "Optional hybrid base + tracked DM/storefront revenue-share model",
      "Quarterly board-level Strategy & Operations KPI review",
    ],
    packageSlug: "Enterprise+Full-Stack+Agency",
  },
];

const SERVICE_PILLARS = [
  {
    title: "Done-For-You Storefront & Commerce Launch",
    desc: "We build your branded .ofia.shop storefront, structure your SKUs, configure Paystack/Escrow checkout, and connect custom domains.",
    icon: <Store className="w-6 h-6 text-[#0069FF]" />,
    bg: "bg-[#0069FF]/10",
  },
  {
    title: "Social Commerce & DM-to-Order Growth",
    desc: "Content calendars, Instagram/WhatsApp DM-to-Order flows, paid ads, and affiliate tracking with real ledger ROI attribution.",
    icon: <Megaphone className="w-6 h-6 text-purple-600" />,
    bg: "bg-purple-500/10",
  },
  {
    title: "ERP, POS & Accounting Implementation",
    desc: "Multi-branch POS setup, physical stocktake & barcoding, Chart of Accounts, FIRS 7.5% VAT setup, and hands-on staff training.",
    icon: <Layers className="w-6 h-6 text-emerald-600" />,
    bg: "bg-emerald-500/10",
  },
  {
    title: "AI Voice Sales & Receptionist Deployment",
    desc: "Custom-trained Voice AI agents on +234 Voicebip routes that answer calls, qualify B2B leads, and book appointments into CRM.",
    icon: <PhoneCall className="w-6 h-6 text-amber-600" />,
    bg: "bg-amber-500/10",
  },
  {
    title: "Mobility, Dispatch & AEC Studio Rollouts",
    desc: "Turnkey setup for transport fleets (mobile_go / mobile_driver), courier dispatch networks, and RIBA AEC consultancy practices.",
    icon: <Truck className="w-6 h-6 text-cyan-600" />,
    bg: "bg-cyan-500/10",
  },
];

const DELIVERY_STEPS = [
  {
    step: "01",
    title: "Free 15-Min Revenue & Ops Audit",
    desc: "We review your current storefront, WhatsApp/DM orders, branch POS, and reconciliation gaps on a live strategy call.",
  },
  {
    step: "02",
    title: "Fixed Scope & 10-Day Blueprint",
    desc: "You receive a clear rollout checklist, timeline, and fixed-fee or retainer proposal matched to your business size.",
  },
  {
    step: "03",
    title: "Dedicated Specialist Execution",
    desc: "Our team migrates your data, configures Ofia modules, trains your staff, and runs end-to-end live testing.",
  },
  {
    step: "04",
    title: "Monthly ROI & Growth Reviews",
    desc: "Every naira of storefront revenue, DM-to-order conversion, and branch efficiency is tracked directly inside Ofia.",
  },
];

const COMPARISON_ROWS = [
  {
    area: "Setup & Go-Live Speed",
    selfServe: "DIY configuration over weeks",
    agency: "Live in 10–14 days with dedicated sprint team",
  },
  {
    area: "Catalog & Inventory Migration",
    selfServe: "Manual CSV uploads by your staff",
    agency: "Cleaned, barcoded & imported by Ofia specialists",
  },
  {
    area: "Social & DM-to-Order Growth",
    selfServe: "Tools provided; you run campaigns",
    agency: "Full content, paid ads, inbox & ROAS execution",
  },
  {
    area: "Accounting & FIRS 7.5% VAT",
    selfServe: "Configure COA & taxes yourself",
    agency: "COA setup, reconciliation & monthly VAT schedules",
  },
  {
    area: "Staff Training & Adoption",
    selfServe: "Self-paced help docs",
    agency: "Live branch-by-branch training for all 15 roles",
  },
  {
    area: "AI Voice & CRM Automation",
    selfServe: "Build your own scripts & workflows",
    agency: "Custom scripted, tested & tuned for your vertical",
  },
];

const AGENCY_FAQS = [
  {
    q: "Do I still need an Ofia software subscription alongside Agency Services?",
    a: "Yes, your Ofia workspace runs on your chosen software plan (Starter, Growth, Scale, or Enterprise). On Managed Retainers and Enterprise SLAs, we can bundle your software subscription and agency execution into a single consolidated monthly invoice.",
  },
  {
    q: "How fast can my business go live with a Launch Sprint?",
    a: "Storefront and AI Voice sprints go live in 10 days. Full multi-branch ERP, POS, inventory, and accounting rollouts typically complete within 14 days once your product list and branch details are shared.",
  },
  {
    q: "Can you migrate us from Excel, QuickBooks, or manual WhatsApp orders?",
    a: "Yes. That is our most common engagement. We clean your product catalog, opening stock balances, customer lists, and Chart of Accounts, then train your team so there is zero downtime during cutover.",
  },
  {
    q: "Are Managed Retainers locked into long-term annual contracts?",
    a: "No. Standard Managed Retainers run month-to-month after an initial 60-day onboarding window, backed by clear monthly KPI and ROI reporting inside Ofia.",
  },
  {
    q: "Do you support multi-branch businesses outside Lagos?",
    a: "Yes. We serve businesses across Lagos, Abuja, Port Harcourt, Kano, Ibadan, and West Africa with remote implementation pods and optional on-site branch training.",
  },
];

export function AgencyPageClient() {
  const [billingMode, setBillingMode] = useState<"sprints" | "retainers">(
    "sprints"
  );
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const activePackages =
    billingMode === "sprints" ? LAUNCH_SPRINTS : MANAGED_RETAINERS;

  return (
    <div className="flex flex-col min-h-screen">
      {/* 1. HERO SECTION */}
      <section className="relative pt-32 pb-20 md:pt-40 md:pb-24 overflow-hidden border-b border-[var(--nexa-border)]">
        <div className="absolute top-12 left-1/2 -translate-x-1/2 w-[780px] h-[360px] bg-gradient-to-tr from-[#0069FF]/15 via-blue-500/10 to-transparent blur-[120px] rounded-full pointer-events-none -z-10" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0069FF]/10 border border-[#0069FF]/25 text-[#0069FF] text-xs font-bold uppercase tracking-wider mb-6"
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Ofia Agency &amp; Managed Services</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            className="text-4xl sm:text-6xl font-extrabold text-display tracking-tight text-[var(--nexa-text-primary)] mb-6 leading-[1.08] max-w-4xl mx-auto"
          >
            We Build, Launch &amp; Grow{" "}
            <span className="text-[#0069FF]">Your Business on Ofia.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.16 }}
            className="text-base sm:text-xl text-[var(--nexa-text-secondary)] max-w-3xl mx-auto mb-10 leading-relaxed"
          >
            Want the power of Ofia without spending weeks configuring software?
            Our implementation engineers, growth marketers, and finance
            specialists deploy your storefront, ERP, POS, social commerce, and AI
            Voice team for you—with measurable ROI.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.24 }}
            className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-14"
          >
            <Link
              href="/book?session=agency-consultation"
              className="w-full sm:w-auto"
            >
              <NexaButton
                size="xl"
                variant="primary"
                rightIcon={<ArrowRight className="w-5 h-5" />}
                className="w-full sm:w-auto shadow-lg shadow-blue-500/20"
              >
                Book Free Agency Audit
              </NexaButton>
            </Link>
            <a href="#packages" className="w-full sm:w-auto">
              <NexaButton
                size="xl"
                variant="secondary"
                className="w-full sm:w-auto"
              >
                Explore Packages &amp; Retainers
              </NexaButton>
            </a>
          </motion.div>

          {/* Trust KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto">
            {[
              { value: "10–14 Days", label: "Fixed Launch Sprints" },
              { value: "15 Roles", label: "Trained & RBAC-Configured" },
              { value: "100% Tracked", label: "Ledger-Verified ROI" },
              { value: "Dedicated", label: "Nigerian Ops Specialists" },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="liquid-glass rounded-2xl p-4 border border-[var(--nexa-border)] text-center"
              >
                <p className="text-lg sm:text-xl font-extrabold text-[#0069FF]">
                  {kpi.value}
                </p>
                <p className="text-xs text-[var(--nexa-text-secondary)] mt-0.5 font-medium">
                  {kpi.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. 5 CORE AGENCY PILLARS */}
      <section className="py-20 bg-[var(--nexa-bg-surface)] border-b border-[var(--nexa-border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <NexaBadge variant="brand" size="md" className="mb-3">
              Full-Stack Execution
            </NexaBadge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-display text-[var(--nexa-text-primary)] mb-3">
              What Our Agency Team Executes For You
            </h2>
            <p className="text-sm sm:text-base text-[var(--nexa-text-secondary)]">
              Every service is built directly on Ofia’s live platform—meaning
              zero disconnected tools and full ownership of your data.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SERVICE_PILLARS.map((pillar) => (
              <NexaCard
                key={pillar.title}
                variant="interactive"
                padding="lg"
                className="flex flex-col justify-between"
              >
                <div>
                  <div
                    className={cn(
                      "w-12 h-12 rounded-2xl flex items-center justify-center mb-5",
                      pillar.bg
                    )}
                  >
                    {pillar.icon}
                  </div>
                  <h3 className="text-lg font-extrabold text-[var(--nexa-text-primary)] mb-2">
                    {pillar.title}
                  </h3>
                  <p className="text-sm text-[var(--nexa-text-secondary)] leading-relaxed">
                    {pillar.desc}
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-[var(--nexa-border)]">
                  <Link
                    href="/book?session=agency-consultation"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0069FF] hover:underline"
                  >
                    <span>Discuss this service</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </NexaCard>
            ))}

            {/* 6th Card: Custom Vertical Consultation */}
            <NexaCard
              variant="elevated"
              padding="lg"
              className="bg-gradient-to-br from-[#0F172A] to-[#1E293B] text-white border-slate-700 flex flex-col justify-between"
            >
              <div>
                <div className="w-12 h-12 rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center mb-5">
                  <Building2 className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-extrabold text-white mb-2">
                  Need a Custom Multi-Branch Rollout?
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Operating 5+ locations, a distribution fleet, or a specialized
                  vertical? We design bespoke implementation + growth pods.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-700">
                <Link href="/book?session=agency-consultation&package=Custom+Multi+Branch+Rollout">
                  <NexaButton
                    variant="white"
                    size="sm"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Request Custom Scope
                  </NexaButton>
                </Link>
              </div>
            </NexaCard>
          </div>
        </div>
      </section>

      {/* 3. PACKAGES & PRICING */}
      <section id="packages" className="py-20 bg-[var(--nexa-bg-base)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <NexaBadge variant="purple" size="md" className="mb-3">
              Transparent Packaging
            </NexaBadge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-display text-[var(--nexa-text-primary)] mb-4">
              Choose a Launch Sprint or Managed Retainer
            </h2>
            <p className="text-sm sm:text-base text-[var(--nexa-text-secondary)] mb-8">
              Start with a fixed-scope sprint to go live fast, or partner with
              us monthly to run your growth, accounting, and operations.
            </p>

            {/* Toggle */}
            <div className="inline-flex p-1.5 rounded-full bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] shadow-xs">
              <button
                type="button"
                onClick={() => setBillingMode("sprints")}
                className={cn(
                  "px-5 py-2 rounded-full text-xs font-bold transition-all cursor-pointer",
                  billingMode === "sprints"
                    ? "bg-[#0069FF] text-white shadow-sm"
                    : "text-[var(--nexa-text-secondary)] hover:text-[var(--nexa-text-primary)]"
                )}
              >
                Launch Sprints (One-Off)
              </button>
              <button
                type="button"
                onClick={() => setBillingMode("retainers")}
                className={cn(
                  "px-5 py-2 rounded-full text-xs font-bold transition-all cursor-pointer",
                  billingMode === "retainers"
                    ? "bg-[#0069FF] text-white shadow-sm"
                    : "text-[var(--nexa-text-secondary)] hover:text-[var(--nexa-text-primary)]"
                )}
              >
                Managed Retainers (Monthly)
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={billingMode}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-6"
            >
              {activePackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className={cn(
                    "rounded-3xl p-7 bg-[var(--nexa-bg-surface)] border flex flex-col justify-between transition-all",
                    pkg.popular
                      ? "border-[#0069FF] ring-2 ring-[#0069FF]/15 shadow-xl"
                      : "border-[var(--nexa-border)] shadow-sm"
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <NexaBadge
                        variant={pkg.popular ? "brand" : "neutral"}
                        size="sm"
                      >
                        {pkg.badge}
                      </NexaBadge>
                    </div>
                    <h3 className="text-xl font-extrabold text-[var(--nexa-text-primary)] mb-2">
                      {pkg.name}
                    </h3>
                    <div className="flex items-baseline gap-2 mb-3">
                      <span className="text-3xl font-extrabold text-[#0069FF]">
                        {pkg.price}
                      </span>
                      <span className="text-xs font-semibold text-[var(--nexa-text-muted)]">
                        {pkg.cadence}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--nexa-text-secondary)] leading-relaxed mb-6">
                      {pkg.description}
                    </p>

                    <ul className="space-y-2.5 mb-8">
                      {pkg.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--nexa-text-secondary)]"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={`/book?session=agency-consultation&package=${pkg.packageSlug}`}
                    className="w-full"
                  >
                    <NexaButton
                      variant={pkg.popular ? "primary" : "secondary"}
                      size="lg"
                      rightIcon={<ArrowRight className="w-4 h-4" />}
                      className="w-full rounded-full"
                    >
                      Book Consultation
                    </NexaButton>
                  </Link>
                </div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* 4. 4-STEP DELIVERY PROCESS */}
      <section className="py-20 bg-[var(--nexa-bg-surface)] border-y border-[var(--nexa-border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="text-3xl font-extrabold text-display text-[var(--nexa-text-primary)] mb-3">
              How We Take You From Audit to Live Revenue
            </h2>
            <p className="text-sm text-[var(--nexa-text-secondary)]">
              A structured, milestone-driven process with zero guesswork.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {DELIVERY_STEPS.map((item) => (
              <NexaCard key={item.step} variant="glass" padding="md">
                <span className="inline-block text-xs font-mono font-extrabold text-[#0069FF] bg-[#EBF3FF] px-2.5 py-1 rounded-lg mb-4">
                  STEP {item.step}
                </span>
                <h3 className="text-base font-extrabold text-[var(--nexa-text-primary)] mb-2">
                  {item.title}
                </h3>
                <p className="text-xs text-[var(--nexa-text-secondary)] leading-relaxed">
                  {item.desc}
                </p>
              </NexaCard>
            ))}
          </div>
        </div>
      </section>

      {/* 5. SELF-SERVE VS AGENCY COMPARISON */}
      <section className="py-20 bg-[var(--nexa-bg-base)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-3xl font-extrabold text-display text-[var(--nexa-text-primary)] mb-3">
              Self-Serve Software vs. Ofia Agency
            </h2>
            <p className="text-sm text-[var(--nexa-text-secondary)]">
              Both run on the exact same unified Ofia platform—choose how much
              of the heavy lifting you want our team to handle.
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] shadow-sm">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--nexa-border)] bg-slate-50/80 dark:bg-slate-900/50">
                  <th className="py-4 px-5 font-extrabold text-[var(--nexa-text-primary)]">
                    Operational Area
                  </th>
                  <th className="py-4 px-5 font-bold text-[var(--nexa-text-muted)]">
                    Self-Serve Software
                  </th>
                  <th className="py-4 px-5 font-extrabold text-[#0069FF]">
                    Ofia Agency (Done-For-You)
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.area}
                    className="border-b border-[var(--nexa-border)] last:border-b-0"
                  >
                    <td className="py-3.5 px-5 font-bold text-[var(--nexa-text-primary)]">
                      {row.area}
                    </td>
                    <td className="py-3.5 px-5 text-[var(--nexa-text-secondary)]">
                      {row.selfServe}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[var(--nexa-text-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>{row.agency}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 6. FAQ */}
      <section className="py-20 bg-[var(--nexa-bg-surface)] border-t border-[var(--nexa-border)]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-extrabold text-display text-center text-[var(--nexa-text-primary)] mb-10">
            Agency &amp; Managed Services FAQ
          </h2>
          <div className="space-y-3">
            {AGENCY_FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 p-5 text-left cursor-pointer"
                  >
                    <span className="text-sm font-bold text-[var(--nexa-text-primary)]">
                      {faq.q}
                    </span>
                    <ChevronDown
                      className={cn(
                        "w-4 h-4 text-[var(--nexa-text-muted)] shrink-0 transition-transform",
                        isOpen && "rotate-180"
                      )}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-xs sm:text-sm text-[var(--nexa-text-secondary)] leading-relaxed">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. BOTTOM CTA BANNER */}
      <section className="py-20 bg-[var(--nexa-bg-base)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0A101D] text-white p-8 sm:p-14 overflow-hidden shadow-2xl border border-slate-700">
            <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500/20 blur-[90px] rounded-full pointer-events-none" />
            <div className="relative z-10 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-bold mb-5">
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>Free 15–45 Min Strategy Session</span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-display text-white mb-4 leading-tight">
                Ready to Hand Off the Setup &amp; Scale Faster?
              </h2>
              <p className="text-slate-300 text-sm sm:text-base mb-8 leading-relaxed">
                Pick a slot on our calendar. Our solutions team will audit your
                current workflow and map out a 10-day launch or monthly growth
                plan tailored to your business.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link href="/book?session=agency-consultation">
                  <NexaButton
                    size="lg"
                    variant="primary"
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                    className="bg-blue-600 hover:bg-blue-500 text-white shadow-xl"
                  >
                    Book Agency Strategy Call
                  </NexaButton>
                </Link>
                <Link href="/pricing">
                  <NexaButton size="lg" variant="white">
                    Compare Software Plans
                  </NexaButton>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
