"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Target,
  Users,
  CreditCard,
  Building2,
  Truck,
  Navigation,
  Car,
  Store,
  HeartPulse,
  GraduationCap,
  Hotel,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Zap,
  PhoneCall,
  Compass,
  Share2,
  Briefcase,
  ShoppingBag,
  DraftingCompass,
} from "lucide-react";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaChip } from "@/components/nexa/NexaChip";

interface ProductItem {
  id: string;
  name: string;
  category: "enterprise" | "operations" | "mobility" | "commerce" | "verticals";
  categoryLabel: string;
  badge: string;
  badgeVariant: "brand" | "emerald" | "amber" | "purple" | "cyan";
  tagline: string;
  description: string;
  features: string[];
  icon: React.ReactNode;
  iconBg: string;
  iconColor: string;
  href: string;
}

const CATEGORIES = [
  { id: "all", label: "All Products & Managers" },
  { id: "enterprise", label: "Enterprise, Finance & AI" },
  { id: "operations", label: "Operations & Workforce" },
  { id: "commerce", label: "Commerce, Retail & Social" },
  { id: "mobility", label: "Mobility, Fleet & Dispatch" },
  { id: "verticals", label: "Specialized Industry Suites" },
];

const PRODUCTS: ProductItem[] = [
  // ==========================================
  // 1. CRM and Marketing
  // ==========================================
  {
    id: "crm-marketing",
    name: "CRM and Marketing",
    category: "enterprise",
    categoryLabel: "Growth & Customer Lifecycle",
    badge: "Omnichannel CRM",
    badgeVariant: "brand",
    tagline: "Lead pipelines, Sales Closer Desk, PDF proposals & email blasts",
    description:
      "End-to-end customer relationship and growth automation engine. Capture inbound leads, track multi-stage visual deal pipelines, run a dedicated Sales Closer Desk with call logging and PDF quotations, and execute segmented email and WhatsApp broadcasts from initial touchpoint to repeat retention.",
    features: [
      "Visual Kanban deal pipeline with deal stages and revenue forecasting",
      "Dedicated Sales Closer Desk with assigned leads, Call Logger & follow-up queues",
      "Branded PDF quotations, proposals & automated pipeline handoffs",
      "Audience marketing lists with SMTP sender profiles, email blasts & WhatsApp broadcasts",
      "Real-time sales velocity, lead conversion funnels & campaign ROI analytics",
    ],
    icon: <Target className="w-6 h-6" />,
    iconBg: "bg-indigo-500/10",
    iconColor: "text-indigo-600",
    href: "/pricing",
  },

  // ==========================================
  // 2. HR
  // ==========================================
  {
    id: "hr",
    name: "HR",
    category: "enterprise",
    categoryLabel: "Human Capital",
    badge: "360° Appraisals",
    badgeVariant: "purple",
    tagline: "People operations, 360° appraisals, HR calendar & awards voting",
    description:
      "Modern workforce governance and human capital operations. Structure quarterly 360-degree milestone review cycles, calibrate supervisor scorecards, align departmental OKR objective banks, run employee awards ceremonies, and manage leave workflows and company calendars.",
    features: [
      "Structured milestone 360 review cycles with manager calibration desk",
      "Enterprise OKR Objectives Bank with weighted key results scoring",
      "HR Calendar & Leave Workflows (leave balances, study leave, global blackouts & custom categories)",
      "Employee Awards & Voting with live ceremony boards & Hall of Fame",
      "Dynamic department hierarchies, granular permissions, peer reviews & team quests",
    ],
    icon: <Users className="w-6 h-6" />,
    iconBg: "bg-purple-500/10",
    iconColor: "text-purple-600",
    href: "/pricing",
  },

  // ==========================================
  // 3. Accounting
  // ==========================================
  {
    id: "accounting",
    name: "Accounting",
    category: "enterprise",
    categoryLabel: "Financial Governance",
    badge: "FIRS Tax Compliant",
    badgeVariant: "emerald",
    tagline: "Multi-company ledgers, AP/AR portals, payroll & FIRS 7.5% VAT",
    description:
      "Comprehensive corporate accounting and financial reporting built for Nigerian compliance. Run multi-company subsidiary consolidation, dedicated AP/AR role portals, double-entry general ledger, FIRS 7.5% VAT and WHT remittances, payroll, fixed assets, budget planning, and real-time bank reconciliation.",
    features: [
      "Multi-company & subsidiary consolidation (Shared Group or Independent Subsidiary COA)",
      "Dedicated Accounts Payable (AP) & Accounts Receivable (AR) role portals",
      "Automated FIRS 7.5% VAT and WHT remittance reporting with audit trails",
      "Double-entry General Ledger, Chart of Accounts, Fixed Assets & Budget Planner",
      "Payroll processing, bank reconciliation, invoices, retainers & real-time P&L / balance sheet",
    ],
    icon: <CreditCard className="w-6 h-6" />,
    iconBg: "bg-emerald-500/10",
    iconColor: "text-emerald-600",
    href: "/pricing",
  },

  // ==========================================
  // 4. Strategy & Operations
  // ==========================================
  {
    id: "strategy-operations",
    name: "Strategy & Operations",
    category: "operations",
    categoryLabel: "Executive Execution OS",
    badge: "GM Command OS",
    badgeVariant: "brand",
    tagline: "Annual mission roadmap, campaign calendar, checkpoints & field ops",
    description:
      "Dedicated General Manager-owned command center unifying annual mission planning, departmental execution, and verified financial outcomes across MD, GM, Manager, and Employee views from one shared record.",
    features: [
      "11-stage Annual Mission Setup Wizard with Initial Setup & Ongoing Plan Management modes",
      "5-level execution hierarchy (Mission → Objective → Dept Mission → Assignment → Deliverable)",
      "Integrated Strategic Campaign Calendar linked directly to CRM, Social & Accounting",
      "Monthly Checkpoints with evidence verification, fairness safeguards & read-only HR sync",
      "Field Operations desk for agent directories, territories & verified commission payouts",
    ],
    icon: <Compass className="w-6 h-6" />,
    iconBg: "bg-indigo-500/10",
    iconColor: "text-indigo-600",
    href: "/pricing",
  },

  // ==========================================
  // 5. Ofia Workforce Manager OS
  // ==========================================
  {
    id: "workforce-os",
    name: "Ofia Workforce Manager OS",
    category: "operations",
    categoryLabel: "Outsourcing & Talent OS",
    badge: "Workforce OS",
    badgeVariant: "purple",
    tagline: "Recruitment, Academy LMS, GPS attendance, deployment & client portal",
    description:
      "End-to-end workforce management and staff outsourcing operating system. Source candidates through your public careers portal, train and certify talent in the Academy LMS, deploy staff to client sites, and give corporate clients live visibility.",
    features: [
      "Recruitment pipelines & public careers portal (applications, assessments, offers & onboarding)",
      "Talent Academy LMS with assessments & cryptographic certificate verification",
      "GPS time & attendance monitoring, work tasks & competency matrix tracking",
      "Staff deployment, service delivery logs & compensation/costing analytics",
      "Dedicated Corporate Client Stakeholder Portal for deployed workforce contracts",
    ],
    icon: <Briefcase className="w-6 h-6" />,
    iconBg: "bg-violet-500/10",
    iconColor: "text-violet-600",
    href: "/pricing",
  },

  // ==========================================
  // 6. Facility Manager
  // ==========================================
  {
    id: "facility-manager",
    name: "Facility Manager",
    category: "operations",
    categoryLabel: "Infrastructure & Assets",
    badge: "95%+ Uptime OS",
    badgeVariant: "amber",
    tagline: "Infrastructure uptime, utility management & preventive maintenance",
    description:
      "Centralized operations desk for commercial properties, corporate estates, and facilities. Supervise power systems (solar, generator, grid), track preventive equipment maintenance, manage vendor service contracts, and resolve facility work orders with rapid SLA tracking.",
    features: [
      "Critical facility uptime monitoring (electricity, generators, water, HVAC & lighting)",
      "Preventive maintenance scheduling & digital work order ticketing desk",
      "Vendor service agreements, maintenance records & expense documentation",
      "Building asset register with depreciation and replacement logs",
      "Safety compliance auditing (fire systems, alarms, and emergency protocols)",
    ],
    icon: <Building2 className="w-6 h-6" />,
    iconBg: "bg-amber-500/10",
    iconColor: "text-amber-600",
    href: "/pricing",
  },

  // ==========================================
  // 5. Fleet Manager
  // ==========================================
  {
    id: "fleet-manager",
    name: "Fleet Manager",
    category: "mobility",
    categoryLabel: "Fleet Intelligence",
    badge: "Asset Intelligence",
    badgeVariant: "cyan",
    tagline: "Vehicle asset lifecycles, fuel telemetry & maintenance scheduling",
    description:
      "Dedicated command center for transport companies and corporate fleet operators. Oversee vehicle asset lifecycles, fuel consumption analytics, driver rosters, vehicle documentation compliance, and asset payback horizons.",
    features: [
      "Vehicle asset register with VIN, documentation & expiry alerts (insurance, roadworthiness)",
      "Fuel consumption logs, fuel allowance monitoring & cost-per-km metrics",
      "Preventive vehicle maintenance schedules & spare parts tracking",
      "Driver roster scheduling, license verification & safety performance ratings",
      "Vehicle ROI, depreciation analysis, and operational revenue tracking",
    ],
    icon: <Truck className="w-6 h-6" />,
    iconBg: "bg-cyan-500/10",
    iconColor: "text-cyan-600",
    href: "/pricing",
  },

  // ==========================================
  // 6. Dispatch Manager
  // ==========================================
  {
    id: "dispatch-manager",
    name: "Dispatch Manager",
    category: "mobility",
    categoryLabel: "Last-Mile Fulfillment",
    badge: "Real-Time Dispatch",
    badgeVariant: "emerald",
    tagline: "Universal dispatch routing, rider tracking & proof of delivery",
    description:
      "Integrated delivery management coordinating in-house dispatch riders and third-party logistics carriers. Manage 4 universal delivery job types, broadcast jobs to nearby riders, generate digital waybills, and ensure foolproof delivery confirmation with recipient OTP codes.",
    features: [
      "4 universal delivery job types: Store Orders, Vendor Dispatch, Customer Pickups & Transfers",
      "Multi-carrier routing: in-house bike/van fleet or 3rd-party logistics APIs (GIGL, DHL, Sendbox)",
      "Real-time GPS parcel map telemetry with dynamic status island updates",
      "Recipient OTP verification for zero-dispute proof of delivery",
      "Zone-based rate matrices, automated digital waybills, and barcode tracking",
    ],
    icon: <Navigation className="w-6 h-6" />,
    iconBg: "bg-emerald-500/10",
    iconColor: "text-emerald-600",
    href: "/pricing",
  },

  // ==========================================
  // 7. Mobility Manager(with services)
  // ==========================================
  {
    id: "mobility-manager",
    name: "Mobility Manager (with services)",
    category: "mobility",
    categoryLabel: "Transit & Passenger OS",
    badge: "6 Transit Modes",
    badgeVariant: "brand",
    tagline: "Unified passenger transit OS across 6 dedicated mobility services",
    description:
      "Complete passenger transit operating system powering modern commercial mobility. Operate ticketing, terminal manifests, route scheduling, seat selection, and passenger booking apps across 6 dedicated mobility service lines from a single unified platform.",
    features: [
      "Interstate Travel: Terminal booking desks, route manifests & QR boarding passes",
      "Intra-City Shuttles: Scheduled fixed routes with virtual boarding stops",
      "Bus Rentals & Charters: Custom itinerary planning with automated charter pricing calculator",
      "School Bus Runs: Student passenger rosters & verified guardian pickup/drop-off tracking",
      "Corporate Staff Commute: B2B scheduled employee shuttle contracts & attendance logs",
      "On-Demand Hailing & Booking: Real-time passenger trip dispatch with integrated digital wallet",
    ],
    icon: <Car className="w-6 h-6" />,
    iconBg: "bg-blue-500/10",
    iconColor: "text-blue-600",
    href: "/pricing",
  },

  // ==========================================
  // 8. Shop Manager (With submodules)
  // ==========================================
  {
    id: "shop-manager",
    name: "Shop Manager (With submodules)",
    category: "commerce",
    categoryLabel: "Retail & Commerce Hub",
    badge: "Omnichannel Suite",
    badgeVariant: "purple",
    tagline: "Omnichannel retail operating desk with 6 core commerce submodules",
    description:
      "Complete commerce and retail management hub. Seamlessly manage physical storefronts, cashier registers, multi-warehouse stock, and online web stores with specialized submodules and configurable Ofia Dispatch and Protected Escrow toggles that keep stock, sales, and orders synchronized in real time.",
    features: [
      "Catalog & Listings: Multi-variant product catalog, attributes & SKU categorization",
      "Point of Sale (POS): Offline-first cashier billing, barcode scanning & thermal receipts",
      "Inventory Management (IMS): Multi-warehouse stock tracking, transfers & reorder alerts",
      "Orders & Fulfillment: Unified order pipeline with toggleable Ofia Dispatch & Escrow checkout",
      "Services & Bookings: Appointment scheduling, service calendars & staff allocation",
      "Store Studio & Referrals: Branded storefront customization, affiliate codes & loyalty",
    ],
    icon: <Store className="w-6 h-6" />,
    iconBg: "bg-purple-500/10",
    iconColor: "text-purple-600",
    href: "/pricing",
  },

  // ==========================================
  // 9. Social Media Manager
  // ==========================================
  {
    id: "social-media-manager",
    name: "Social Media Manager",
    category: "commerce",
    categoryLabel: "Commerce-Native Social Hub",
    badge: "15-Feature Suite",
    badgeVariant: "purple",
    tagline: "Multi-brand publishing, DM-to-order automation, AI studio & verified ROI",
    description:
      "Commerce- and ERP-native social operating hub wired directly into Shop, CRM, Strategy, and Accounting. Manage multiple brands and channels with guided setup, auto-sync live inventory, convert DMs into orders, and prove real collected revenue ROAS.",
    features: [
      "Multi-brand & multi-channel OAuth vault (Instagram, Facebook, TikTok, X, LinkedIn, YouTube & WhatsApp)",
      "4-step Social Setup Wizard, visual content calendar & role-based approval workflows",
      "Live Shop catalog sync (with stock-zero auto-pause) & DM-to-order keyword automation",
      "Unified Social Inbox with 1-click CRM & Sales Closer handoff plus AI Content Studio",
      "Dynamic Link-in-Bio micro-storefront, creator/affiliate payouts, employee advocacy & Accounting ROI",
    ],
    icon: <Share2 className="w-6 h-6" />,
    iconBg: "bg-pink-500/10",
    iconColor: "text-pink-600",
    href: "/pricing",
  },

  // ==========================================
  // 10. Marketplace Manager
  // ==========================================
  {
    id: "marketplace-manager",
    name: "Marketplace Manager",
    category: "commerce",
    categoryLabel: "Multi-Merchant Discovery",
    badge: "Ofia Compass",
    badgeVariant: "amber",
    tagline: "Public marketplace listings, bookings, deals, articles & escrow wallet",
    description:
      "Publish products, services, promotions, and thought-leadership articles to the Ofia Marketplace & Compass discovery network. Capture inbound marketplace leads, manage availability, message buyers, and settle proceeds into your earnings wallet.",
    features: [
      "Public directory storefront & product listings synchronized with Shop inventory",
      "Service bookings, live availability calendars & direct customer messaging",
      "Inbound marketplace lead capture, promotional deals & published articles hub",
      "Escrow-protected earnings wallet with payout tracking & reconciliation",
      "Marketplace traffic, conversion & listing performance analytics",
    ],
    icon: <ShoppingBag className="w-6 h-6" />,
    iconBg: "bg-orange-500/10",
    iconColor: "text-orange-600",
    href: "/pricing",
  },

  // ==========================================
  // 11. AEC Practice Manager
  // ==========================================
  {
    id: "aec-practice-manager",
    name: "AEC Practice Manager",
    category: "verticals",
    categoryLabel: "Architecture & Engineering",
    badge: "AEC Practice OS",
    badgeVariant: "brand",
    tagline: "RIBA stage gates, QR drawing register, scale-of-fees, IPCs & site ops",
    description:
      "Project-centric practice operating layer built for Architecture and Engineering Consultancies. Manage design stage gates, controlled drawing revisions, ARCON/COREN/NIQS fee milestones synced to Accounting, site supervision, contractor IPCs, and statutory permits.",
    features: [
      "RIBA 0–7 & engineering stage-gate delivery with 1-click CRM won-deal project conversion",
      "Drawing register (WIP → AFC → As-Built), numbered PDF transmittals & public QR verification",
      "ARCON/COREN/NIQS scale-of-fees & variations synced to Accounting (FIRS 7.5% VAT + WHT)",
      "Geo-tagged site reports, RFIs, submittals, AI/EI, snags & Principal-certified Contractor IPCs",
      "Studio timesheets & Project P&L, sub-consultant AP bills, LASPPPA/LASBCA/FCDA permits & client/collaborator portals",
    ],
    icon: <DraftingCompass className="w-6 h-6" />,
    iconBg: "bg-sky-500/10",
    iconColor: "text-sky-600",
    href: "/pricing",
  },

  // ==========================================
  // 12. Hospital Manager
  // ==========================================
  {
    id: "hospital-manager",
    name: "Hospital Manager",
    category: "verticals",
    categoryLabel: "Healthcare & Clinical",
    badge: "Clinical OS",
    badgeVariant: "cyan",
    tagline: "Clinical records, doctor appointments, pharmacy & patient billing",
    description:
      "Purpose-built healthcare operating software for hospitals, clinics, and diagnostic centers. Streamline electronic medical records (EMR), doctor consultation appointments, clinical laboratory investigations, pharmacy dispensing, and insurance/HMO billing.",
    features: [
      "Confidential Electronic Medical Records (EMR) with patient history & clinical notes",
      "Doctor appointment scheduling, clinic queue triage, and front-desk reception",
      "In-house pharmacy inventory, prescription verification & medication dispensing",
      "Diagnostic laboratory test ordering, specimen tracking, and digital result delivery",
      "HMO health insurance claims processing, copays, and consolidated hospital billing",
    ],
    icon: <HeartPulse className="w-6 h-6" />,
    iconBg: "bg-cyan-500/10",
    iconColor: "text-cyan-600",
    href: "/pricing",
  },

  // ==========================================
  // 10. School Manager
  // ==========================================
  {
    id: "school-manager",
    name: "School Manager",
    category: "verticals",
    categoryLabel: "Education & Academics",
    badge: "EdTech OS",
    badgeVariant: "amber",
    tagline: "Student academic records, term fee billing, attendance & guardian portal",
    description:
      "Comprehensive academic and institution management system for schools and academies. Coordinate student admissions, academic grading and report cards, term fee billing with automated payment receipts, teacher rosters, and parent communication channels.",
    features: [
      "Student admissions, comprehensive bio-data records & digital student IDs",
      "Academic grading engine, term report card generation & continuous assessment tracking",
      "School fees billing, installment payment plans, automated receipts & debtor tracking",
      "Daily classroom attendance monitoring, timetable scheduling & teacher allocations",
      "Guardian parent portal with SMS/email notifications for results, events & announcements",
    ],
    icon: <GraduationCap className="w-6 h-6" />,
    iconBg: "bg-amber-500/10",
    iconColor: "text-amber-600",
    href: "/pricing",
  },

  // ==========================================
  // 11. Hotel Manager
  // ==========================================
  {
    id: "hotel-manager",
    name: "Hotel Manager",
    category: "verticals",
    categoryLabel: "Hospitality & Stays",
    badge: "Hospitality OS",
    badgeVariant: "emerald",
    tagline: "Room reservation engine, front-desk check-in, housekeeping & guest billing",
    description:
      "Dedicated property and guest hospitality software for hotels, boutique lodges, and short-let operators. Automate room availability calendars, direct guest reservations, keycard front-desk check-ins, housekeeping room turnarounds, and restaurant/bar guest folio billing.",
    features: [
      "Visual room reservation calendar with real-time status (Clean, Occupied, Maintenance)",
      "Fast front-desk guest check-in / check-out with ID scanning & digital registration cards",
      "Housekeeping room turnover dispatch with mobile room inspection checklists",
      "Guest folio billing: consolidate room charges, dining, bar, laundry, and room service",
      "Dynamic seasonal tariff pricing, direct booking engine, and OTA channel sync",
    ],
    icon: <Hotel className="w-6 h-6" />,
    iconBg: "bg-emerald-500/10",
    iconColor: "text-emerald-600",
    href: "/pricing",
  },

  // ==========================================
  // 17. Ofia Voice AI
  // ==========================================
  {
    id: "voice-agent",
    name: "Ofia Voice AI",
    category: "enterprise",
    categoryLabel: "Multi-Agent Voice OS",
    badge: "AI Employees",
    badgeVariant: "brand",
    tagline: "4 commercial AI Employees across 6 verticals with live ERP tool calling",
    description:
      "Multi-agent enterprise Voice OS powered by Voicebip (+234) inbound & outbound telephony. Deploy AI Receptionist, AI Sales, AI Customer Success, and AI Operations employees that execute live mid-call actions across Shop, Bookings, CRM, Accounting, and Dispatch with strict vertical compliance guardrails.",
    features: [
      "4 AI Employee products: AI Receptionist, AI Sales, AI Customer Success & AI Operations",
      "6 vertical templates (Retail, Hospitality, Healthcare, Real Estate, Professional Services & Logistics)",
      "Live mid-call ERP tool calling into inventory, orders, room availability, dispatch & invoices",
      "Voicebip (+234) inbound & outbound telephony, DNC opt-outs, clinical & availability guardrails",
      "8 configurable sub-modules, per-minute usage metering, BYOK telephony & interactive demo sandbox",
    ],
    icon: <PhoneCall className="w-6 h-6" />,
    iconBg: "bg-blue-500/10",
    iconColor: "text-blue-600",
    href: "/pricing",
  },
];

export default function ProductsPage() {
  const [selectedCategory, setSelectedCategory] = useState("all");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const syncCategoryFromUrl = () => {
        const params = new URLSearchParams(window.location.search);
        const cat = params.get("category");
        if (cat) {
          if (["enterprise", "operations", "mobility", "commerce", "verticals", "all"].includes(cat)) {
            setSelectedCategory(cat);
          } else if (cat === "erp") {
            setSelectedCategory("enterprise");
          } else if (cat === "storefronts") {
            setSelectedCategory("commerce");
          } else if (cat === "logistics") {
            setSelectedCategory("mobility");
          } else if (cat === "ai" || cat === "voice") {
            setSelectedCategory("enterprise");
          } else if (cat === "social" || cat === "marketplace") {
            setSelectedCategory("commerce");
          } else if (cat === "strategy" || cat === "workforce") {
            setSelectedCategory("operations");
          } else if (cat === "aec") {
            setSelectedCategory("verticals");
          }
        }
      };

      syncCategoryFromUrl();
      window.addEventListener("popstate", syncCategoryFromUrl);
      return () => window.removeEventListener("popstate", syncCategoryFromUrl);
    }
  }, []);

  const handleCategorySelect = (catId: string) => {
    setSelectedCategory(catId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (catId === "all") {
        url.searchParams.delete("category");
      } else {
        url.searchParams.set("category", catId);
      }
      window.history.pushState({}, "", url.toString());
    }
  };

  const filteredProducts =
    selectedCategory === "all"
      ? PRODUCTS
      : PRODUCTS.filter((p) => p.category === selectedCategory);

  return (
    <main className="bg-nexa-bg-base min-h-screen pt-32 pb-24 relative overflow-hidden">
      {/* Background Ambient Glows */}
      <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-nexa-brand/10 blur-[130px] rounded-full pointer-events-none" />
      <div className="absolute top-[40%] right-[-10%] w-[500px] h-[500px] bg-nexa-accent/10 blur-[140px] rounded-full pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* HERO SECTION */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="inline-flex items-center gap-2 bg-nexa-brand/10 text-nexa-brand px-4 py-1.5 rounded-full border border-nexa-brand/20 mb-6">
              <Sparkles className="w-4 h-4 text-nexa-brand" />
              <span className="text-xs font-bold uppercase tracking-[0.2em]">
                Complete African Enterprise Architecture
              </span>
            </div>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 55 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-display tracking-tight text-slate-900 mb-6"
          >
            {PRODUCTS.length} Specialized Products,{" "}
            <span className="text-nexa-brand">One Unified Operating System.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 45 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="text-lg sm:text-xl text-nexa-text-secondary leading-relaxed"
          >
            From CRM, HR, accounting, Strategy &amp; Operations, Social Media Manager, Multi-Agent Voice AI, and Workforce OS to fleet, dispatch, mobility, shop operations, and specialized suites like AEC Practice, Healthcare, Education, and Hospitality — explore the complete suite powering modern African enterprise.
          </motion.p>

          {/* CATEGORY FILTER CHIPS */}
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center justify-center gap-2.5 mt-10"
          >
            {CATEGORIES.map((cat) => (
              <NexaChip
                key={cat.id}
                label={cat.label}
                selected={selectedCategory === cat.id}
                onClick={() => handleCategorySelect(cat.id)}
                count={
                  cat.id === "all"
                    ? PRODUCTS.length
                    : PRODUCTS.filter((p) => p.category === cat.id).length
                }
              />
            ))}
          </motion.div>
        </div>

        {/* PRODUCTS GRID */}
        <div id="catalog" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredProducts.map((product, idx) => (
            <motion.div
              key={product.id}
              initial={{ opacity: 0, y: 60 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ delay: (idx % 3) * 0.12, duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              className="h-full"
            >
              <NexaCard
                variant="interactive"
                padding="lg"
                className="h-full flex flex-col justify-between group border-nexa-border hover:border-nexa-brand/50 transition-all duration-300"
              >
                <div>
                  {/* Top Bar with Icon and Category */}
                  <div className="flex items-start justify-between gap-4 mb-6">
                    <div
                      className={`w-14 h-14 rounded-2xl flex items-center justify-center ${product.iconBg} ${product.iconColor} group-hover:scale-110 transition-transform duration-300 shadow-sm`}
                    >
                      {product.icon}
                    </div>
                    <NexaBadge
                      variant={product.badgeVariant}
                      size="sm"
                      dot
                    >
                      {product.badge}
                    </NexaBadge>
                  </div>

                  {/* Title & Tagline */}
                  <h3 className="text-2xl font-bold text-slate-900 mb-1 group-hover:text-nexa-brand transition-colors">
                    {product.name}
                  </h3>
                  <p className="text-xs font-semibold text-nexa-brand mb-3 uppercase tracking-wider">
                    {product.tagline}
                  </p>

                  <p className="text-sm text-nexa-text-secondary leading-relaxed mb-6">
                    {product.description}
                  </p>

                  {/* Features List */}
                  <div className="space-y-2.5 pt-4 border-t border-nexa-border/60 mb-6">
                    {product.features.map((feat, fIdx) => (
                      <div
                        key={fIdx}
                        className="flex items-start gap-2 text-xs text-slate-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Footer Action */}
                <div className="pt-4 border-t border-nexa-border/60">
                  <Link href={product.href} className="w-full">
                    <NexaButton
                      variant="secondary"
                      size="md"
                      className="w-full text-xs font-bold justify-between group-hover:border-nexa-brand/30"
                      rightIcon={
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                      }
                    >
                      Explore {product.name}
                    </NexaButton>
                  </Link>
                </div>
              </NexaCard>
            </motion.div>
          ))}
        </div>

        {/* BOTTOM ARCHITECTURE CALLOUT */}
        <motion.div
          initial={{ opacity: 0, y: 65, scale: 0.98 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          className="mt-20"
        >
          <NexaCard
            variant="glass"
            padding="lg"
            className="relative overflow-hidden bg-gradient-to-r from-slate-900 to-[#0A1628] text-white border-0 shadow-2xl"
          >
            <div className="absolute top-0 right-0 w-96 h-96 bg-nexa-brand/20 blur-[100px] rounded-full pointer-events-none" />
            
            <div className="relative z-10 grid lg:grid-cols-12 gap-8 items-center p-4 sm:p-6">
              <div className="lg:col-span-8">
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.65, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex items-center gap-2 bg-white/10 text-blue-300 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-4 backdrop-blur-md"
                >
                  <Zap className="w-3.5 h-3.5 text-blue-400" />
                  Unified Architecture · One Shared Data Plane
                </motion.div>
                <motion.h2
                  initial={{ opacity: 0, y: 50 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.75, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="text-2xl sm:text-4xl font-extrabold text-white mb-4"
                >
                  Data Enters Once. Synchronizes Everywhere.
                </motion.h2>
                <motion.p
                  initial={{ opacity: 0, y: 45 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.75, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl"
                >
                  Add inventory once: it reflects across your storefront, counter POS, Social catalog, and warehouse ledger. Convert a social DM into a CRM lead or order, sync AEC fee milestones straight to Accounting, or let Voice AI query live stock and bookings in real time. Zero CSV exports, zero manual re-entry.
                </motion.p>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.7, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3 justify-end"
              >
                <Link href="/pricing" className="w-full">
                  <NexaButton
                    variant="primary"
                    size="lg"
                    className="w-full font-bold"
                  >
                    View Pricing &amp; Plans
                  </NexaButton>
                </Link>
                <Link href="/onboarding" className="w-full">
                  <NexaButton
                    variant="white"
                    size="lg"
                    className="w-full font-bold"
                  >
                    Get Started Free
                  </NexaButton>
                </Link>
              </motion.div>
            </div>
          </NexaCard>
        </motion.div>
      </div>
    </main>
  );
}
