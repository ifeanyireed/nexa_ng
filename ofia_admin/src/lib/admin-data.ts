export interface TenantOrg {
  id: string;
  name: string;
  slug: string;
  domain: string;
  ownerName: string;
  ownerEmail: string;
  planTier: "FREE_TRIAL" | "STARTER" | "GROWTH" | "SCALE" | "ENTERPRISE";
  status: "Active" | "Past Due" | "Suspended" | "Trialing";
  mrr: number;
  activeAgentsCount: number;
  leadsUsed: number;
  leadsLimit: number;
  campaignsActive: number;
  campaignsLimit: number;
  monthlyAiSpendUSD: number;
  integrationHealth: "Healthy" | "Degraded" | "Error";
  erpModules?: Record<string, boolean>;
  vertical?: string;
  shopSubModules?: Record<string, boolean>;
  mobilitySubModules?: Record<string, boolean>;
  socialSubModules?: Record<string, boolean>;
  voiceSubModules?: Record<string, boolean>;
  aecSubModules?: Record<string, boolean>;
  logo?: string;
  loginImage?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  databaseUrl?: string;
  cloudinaryUrl?: string;
  dbMode?: "DEDICATED";
  isCustomDb?: boolean;
  isCustomStorage?: boolean;
  onboardingStatus?: string;
  onboardingStep?: number;
  neonProjectId?: string;
  neonBranchId?: string;
  neonClaimUrl?: string;
  neonClaimCode?: string;
  neonClaimStatus?: string;
  neonOwnershipStatus?: string;
  neonReconciled?: boolean;
  neonClaimExpiresAt?: string;
  cloudinaryCloudName?: string;
  cloudinaryStatus?: string;
  cloudinaryVerified?: boolean;
  slugStatus?: string;
  slugRegisteredAt?: string;
  createdAt: string;
}

export interface ErpModuleItem {
  key: string;
  label: string;
  category: "Core" | "Sales & Commerce" | "Operations" | "People & Finance";
  description: string;
  iconName: string;
  color: string;
  badge?: string;
}

export interface ShopSubModuleItem {
  key: string;
  label: string;
  shortLabel: string;
  description: string;
  iconName: string;
  path: string;
  badge?: string;
}

export const SHOP_SUB_MODULES: ShopSubModuleItem[] = [
  { key: "pos", label: "Point of Sale (POS)", shortLabel: "POS", description: "Cashier counters, barcode scanning & receipt printing", iconName: "ShoppingCart", path: "/erp/admin/shop/pos", badge: "POS" },
  { key: "inventory", label: "Multi-Warehouse Inventory (IMS)", shortLabel: "IMS", description: "Warehouse stocks, batch serials & reorder triggers", iconName: "Boxes", path: "/erp/admin/shop/inventory", badge: "IMS" },
  { key: "catalog", label: "Catalog & Listings", shortLabel: "Catalog", description: "Product variants, dynamic attribute schemas & pricing tiers", iconName: "Package", path: "/erp/admin/shop/catalog", badge: "Items" },
  { key: "services", label: "Services & Bookings", shortLabel: "Services", description: "Appointment slots, specialist provider allocation & schedules", iconName: "Calendar", path: "/erp/admin/shop/services", badge: "Bookings" },
  { key: "orders", label: "Omnichannel Orders", shortLabel: "Orders", description: "Cross-channel dispatch, payment capture & fulfillment states", iconName: "ClipboardList", path: "/erp/admin/shop/orders", badge: "Orders" },
  { key: "store", label: "My Store Studio", shortLabel: "Studio", description: "Visual storefront theme customization, banner & section layouts", iconName: "Palette", path: "/erp/admin/shop/store", badge: "Studio" },
  { key: "referrals", label: "Viral Referrals", shortLabel: "Referrals", description: "Customer affiliate referral codes, commissions & leaderboard", iconName: "Gift", path: "/erp/admin/shop/referrals", badge: "Growth" },
  { key: "storefront_dispatch", label: "Storefront Ofia Dispatch", shortLabel: "Ofia Dispatch", description: "Show Ofia Dispatch booking, delivery & live GPS tracking on storefront", iconName: "Truck", path: "/erp/admin/shop/orders", badge: "Logistics" },
  { key: "storefront_escrow", label: "Storefront Escrow Protection", shortLabel: "Escrow Feature", description: "Show Protected Payment (Escrow) checkout & protection badges on storefront", iconName: "ShieldCheck", path: "/erp/admin/shop/store", badge: "Escrow" },
];

export interface MobilitySubModuleItem {
  key: string;
  label: string;
  shortLabel: string;
  description: string;
  iconName: string;
  path: string;
  badge?: string;
}

export const MOBILITY_SUB_MODULES: MobilitySubModuleItem[] = [
  { key: "ops", label: "Fleet Command & Operations", shortLabel: "Fleet Command", description: "Executive fleet command center, daily operations, revenue, and active trips", iconName: "Radio", path: "/erp/admin/mobility", badge: "Live" },
  { key: "vehicles", label: "Corporate Vehicles & ROI", shortLabel: "Vehicles & ROI", description: "Vehicle registry, seating capacity, asset tracking and monthly ROI", iconName: "Truck", path: "/erp/admin/mobility/vehicles", badge: "Fleet" },
  { key: "drivers", label: "Driver Roster & Performance", shortLabel: "Drivers & Roster", description: "Driver profiles, background checks, ratings, rosters and license compliance", iconName: "Users", path: "/erp/admin/mobility/drivers", badge: "Staff" },
  { key: "maintenance", label: "Fleet Ops, Inspection & Compliance Hub", shortLabel: "Ops & Compliance", description: "Unified hub: driver rosters, routine inspection logger, statutory papers countdown, and repairs TAT", iconName: "ShieldCheck", path: "/erp/admin/mobility/maintenance", badge: "Hub" },
  { key: "routes", label: "Routes & Station Corridors", shortLabel: "Routes & Zones", description: "Route corridors, bus stops, timetables and terminal mappings", iconName: "MapPin", path: "/erp/admin/mobility/routes", badge: "Transit" },
  { key: "finance", label: "Pricing Engine & Margins", shortLabel: "Pricing Engine", description: "Trip simulator, fuel costs, driver allowance, tolls and margin calculation", iconName: "Calculator", path: "/erp/admin/mobility/finance", badge: "Finance" },
  { key: "shuttle", label: "Daily Shuttle Commute", shortLabel: "Shuttle Service", description: "Commuter shuttle routes, seat maps, ticket reservations and passenger manifests", iconName: "Clock", path: "/erp/admin/mobility/services/shuttle", badge: "Commute" },
  { key: "interstate", label: "Interstate Transit & Terminals", shortLabel: "Interstate Transit", description: "City-to-city long haul, terminal departure boards and passenger QR manifests", iconName: "Navigation", path: "/erp/admin/mobility/services/interstate", badge: "Transit" },
  { key: "on_demand", label: "On-Demand Ride Dispatch", shortLabel: "On-Demand Dispatch", description: "Zonal ride-hailing boundaries, base fares, mileage pricing and surge rates", iconName: "Zap", path: "/erp/admin/mobility/services/on-demand", badge: "Hailing" },
  { key: "rental", label: "Bus & Private Charters", shortLabel: "Bus Rental", description: "Private charters, corporate rentals, daily rates and quote approvals", iconName: "Car", path: "/erp/admin/mobility/services/rental", badge: "Hire" },
  { key: "school", label: "School Transport & Guardians", shortLabel: "School Transport", description: "Partner school profiles, student manifests, guardian authorizations and absence alerts", iconName: "School", path: "/erp/admin/mobility/services/school", badge: "Campus" },
  { key: "staff", label: "Staff Corporate Commute", shortLabel: "Staff Commute", description: "Corporate employer contracts, employee subscriptions, and commuter routes", iconName: "Building2", path: "/erp/admin/mobility/services/staff", badge: "Corporate" },
];

export interface SocialSubModuleItem {
  key: string;
  label: string;
  shortLabel: string;
  description: string;
  iconName: string;
  path: string;
  badge?: string;
}

export const SOCIAL_SUB_MODULES: SocialSubModuleItem[] = [
  { key: "social_accounts", label: "Multi-Channel Accounts & OAuth Vault", shortLabel: "Accounts", description: "Instagram, Facebook, TikTok, X, LinkedIn, YouTube & WhatsApp encrypted OAuth vault", iconName: "Globe", path: "/erp/admin/social/accounts", badge: "OAuth" },
  { key: "social_calendar", label: "Visual Content Calendar & Publishing", shortLabel: "Calendar", description: "Drag-and-drop scheduling, multi-channel previews, queues & Redis-locked publishing", iconName: "Calendar", path: "/erp/admin/social/calendar", badge: "Publish" },
  { key: "social_catalog_sync", label: "Live Shop & Storefront Catalog Sync", shortLabel: "Catalog Sync", description: "Pull live Shop SKUs, Services & Deals with checkout links and stock-zero auto-pause", iconName: "ShoppingBag", path: "/erp/admin/social/composer", badge: "Commerce" },
  { key: "social_inbox", label: "Unified Social Inbox & CRM Handoff", shortLabel: "Social Inbox", description: "Unified comments, mentions & DMs with 1-click CRM lead and sales closer assignment", iconName: "MessageSquare", path: "/erp/admin/social/inbox", badge: "CRM" },
  { key: "social_automation", label: "DM-to-Order & Comment Automation", shortLabel: "Automation", description: "Keyword-triggered public replies & automated DMs with Storefront/Escrow checkout links", iconName: "Zap", path: "/erp/admin/social/automation", badge: "Auto DM" },
  { key: "social_ai_studio", label: "AI Content Studio & Repurposing", shortLabel: "AI Studio", description: "AI captions, hooks, video scripts & 1-click repurposing of ERP articles, blasts & launches", iconName: "Sparkles", path: "/erp/admin/social/composer?tab=ai", badge: "AI" },
  { key: "social_media_kit", label: "Cloudinary Media Library & Brand Kit", shortLabel: "Media & Kit", description: "Tenant Cloudinary assets, aspect-ratio transforms, brand colors & synced product photos", iconName: "Image", path: "/erp/admin/social/media", badge: "Assets" },
  { key: "social_approvals", label: "Role-Based Approval Workflows", shortLabel: "Approvals", description: "Multi-stage draft, manager/GM review, MD sign-off & immutable audit trail", iconName: "ShieldCheck", path: "/erp/admin/social/calendar?tab=approvals", badge: "RBAC" },
  { key: "social_strategy_sync", label: "Strategy & Operations Campaign Sync", shortLabel: "Strategy Sync", description: "Align social campaigns with GM annual roadmap, Campaign Calendar & deliverables", iconName: "Target", path: "/erp/admin/social/calendar?tab=campaigns", badge: "GM Ops" },
  { key: "social_roi_accounting", label: "Paid Social Budgets & Accounting ROI", shortLabel: "Paid & ROI", description: "Ad spend AP bill sync and UTM attribution to verified collected Accounting revenue", iconName: "DollarSign", path: "/erp/admin/social/roi", badge: "ROAS" },
  { key: "social_listening", label: "Social Listening & Crisis Escalation", shortLabel: "Listening", description: "Brand/competitor keyword tracking, AI sentiment & escalations to dispatch/shop/manager", iconName: "Radio", path: "/erp/admin/social/listening", badge: "Alerts" },
  { key: "social_analytics", label: "Executive Analytics & PDF Reports", shortLabel: "Analytics", description: "Cross-channel conversion funnel dashboards, benchmarks & scheduled MD/GM PDF exports", iconName: "BarChart3", path: "/erp/admin/social", badge: "BI" },
  { key: "social_creators", label: "Influencer, Creator & Affiliate Manager", shortLabel: "Creators", description: "Creator briefs, Shop referral codes, UGC rights & verified AP/Wallet commission payouts", iconName: "Gift", path: "/erp/admin/social/creators", badge: "Affiliates" },
  { key: "social_link_in_bio", label: "Dynamic Link-in-Bio & Smart UTM Builder", shortLabel: "Link-in-Bio", description: "Branded /bio/[tenantSlug] micro-storefront synced to Shop, Deals, Careers & CRM forms", iconName: "Link2", path: "/erp/admin/social/bio", badge: "Bio Hub" },
  { key: "social_advocacy", label: "Employee & Field-Agent Advocacy Hub", shortLabel: "Advocacy", description: "Pre-approved staff & field-agent share kits, personal tracking links & HR quest leaderboards", iconName: "Users", path: "/erp/admin/social/advocacy", badge: "Team" },
];

export interface VoiceSubModuleItem {
  key: string;
  label: string;
  shortLabel: string;
  description: string;
  iconName: string;
  path: string;
  badge?: string;
}

export const VOICE_SUB_MODULES: VoiceSubModuleItem[] = [
  { key: "voice_agents", label: "AI Employees & Setup Wizard", shortLabel: "AI Employees", description: "Multi-agent roster, 6 enterprise vertical templates, and 4-step no-code setup wizard", iconName: "Bot", path: "/erp/admin/ai/agents", badge: "Multi-Agent" },
  { key: "voice_knowledge", label: "Knowledge Base & Guardrails", shortLabel: "Knowledge Base", description: "Approved FAQs, documents, live Shop/service catalog sync, and vertical safety rules", iconName: "FileText", path: "/erp/admin/ai/knowledge", badge: "KB" },
  { key: "voice_workflows", label: "Voice Workflows & Escalations", shortLabel: "Workflows", description: "Trigger-to-action automations across Shop, Bookings, CRM, Dispatch, and Accounting", iconName: "Zap", path: "/erp/admin/ai/workflows", badge: "Flows" },
  { key: "voice_telephony", label: "Telephony, DIDs & DNC Compliance", shortLabel: "Telephony & DNC", description: "DID phone numbers, inbound routing, Voicebip telephony vault, calling hours, and opt-outs", iconName: "PhoneCall", path: "/erp/admin/ai/telephony", badge: "DID" },
  { key: "voice_campaigns", label: "Outbound Voice Campaigns", shortLabel: "Campaigns", description: "Automated sales follow-ups, booking confirmations, and invoice/payment reminders", iconName: "Send", path: "/erp/admin/ai/campaigns", badge: "Outbound" },
  { key: "voice_calls", label: "Inbound & Outbound Call Logs", shortLabel: "Call Logs", description: "Full transcripts, mid-call ERP tool-call traces, audio recordings, and QA reviews", iconName: "Radio", path: "/erp/admin/ai/calls", badge: "CRM" },
  { key: "voice_analytics", label: "Executive Voice Analytics & Metering", shortLabel: "Analytics & ROI", description: "Connected minute burn, cost/min, task completion %, attach rate, and PDF exports", iconName: "BarChart3", path: "/erp/admin/ai/analytics", badge: "ROI" },
  { key: "voice_demos", label: "Live Interactive Sales Demos", shortLabel: "Live Demos", description: "Shareable vertical voice demo simulator converting prospects directly into CRM leads", iconName: "Sparkles", path: "/voice-demo/retail", badge: "Demo" },
];

export interface AecSubModuleItem {
  key: string;
  label: string;
  shortLabel: string;
  description: string;
  iconName: string;
  path: string;
  badge?: string;
}

export const AEC_SUB_MODULES: AecSubModuleItem[] = [
  { key: "aec_projects", label: "Portfolio & Stage Gates", shortLabel: "Projects", description: "RIBA 0-7 / engineering stage gates, multi-discipline scope, and CRM deal conversion", iconName: "Compass", path: "/erp/admin/aec/projects", badge: "RIBA" },
  { key: "aec_drawings", label: "Drawing Register & Transmittals", shortLabel: "Drawings", description: "Revision lineage (WIP to AFC), QR verification, and numbered PDF transmittals", iconName: "Layers", path: "/erp/admin/aec/drawings", badge: "CDE" },
  { key: "aec_fees", label: "Scale of Fees & Variations", shortLabel: "Fees & VOs", description: "ARCON/COREN/NIQS fee schedules, variation orders, and FIRS 7.5% VAT + WHT invoice sync", iconName: "DollarSign", path: "/erp/admin/aec/fees", badge: "AR/VAT" },
  { key: "aec_site", label: "Site Supervision & RFIs", shortLabel: "Site Ops", description: "Geo-tagged site visit reports, RFIs, submittals, AI/EI instructions, and snag lists", iconName: "HardHat", path: "/erp/admin/aec/site", badge: "Field" },
  { key: "aec_ipcs", label: "Contractor Valuations & IPCs", shortLabel: "IPCs", description: "QS verification, retention/advance recovery, and Principal-certified IPCs", iconName: "FileCheck", path: "/erp/admin/aec/ipcs", badge: "QS" },
  { key: "aec_utilization", label: "Timesheets & Project P&L", shortLabel: "Utilization", description: "Studio capacity grid, billable hours, reimbursable expenses, and real-time project margins", iconName: "Clock", path: "/erp/admin/aec/utilization", badge: "P&L" },
  { key: "aec_consultants", label: "Sub-Consultants & Consortiums", shortLabel: "Consultants", description: "External MEP/structural/QS contracts, deliverable gating, and Accounting AP sync", iconName: "Users", path: "/erp/admin/aec/consultants", badge: "AP" },
  { key: "aec_compliance", label: "Permits & Practice Compliance", shortLabel: "Compliance", description: "LASPPPA/LASBCA/FCDA permits, ARCON/COREN/NSE/NIQS licenses, seal log, and PII renewals", iconName: "ShieldCheck", path: "/erp/admin/aec/compliance", badge: "Reg" },
  { key: "aec_client_portal", label: "Client & Collaborator Portal", shortLabel: "Client Portal", description: "Client drawing/stage/VO approvals, milestone checkout, and token-scoped contractor links", iconName: "Globe", path: "/erp/client", badge: "Portal" },
];

export interface VerticalArchetype {
  id: string;
  name: string;
  badge: string;
  tagline: string;
  icon: string;
  storefrontPath: string;
}

export const TENANT_VERTICAL_ARCHETYPES: VerticalArchetype[] = [
  { id: "cars", name: "Cars & Automotive", badge: "Auto & Mobility", tagline: "Vehicle galleries, VIN/specs, inspection & test drives", icon: "Car", storefrontPath: "/cars" },
  { id: "food", name: "Food & Groceries", badge: "Dining & Pantry", tagline: "Menus, meal portions, kitchen prep time & catering", icon: "Utensils", storefrontPath: "/food" },
  { id: "fashion", name: "Fashion & Apparel", badge: "Apparel & Style", tagline: "Lookbooks, size/color matrices & seasonal drops", icon: "Shirt", storefrontPath: "/fashion" },
  { id: "pharmacy", name: "Health & Pharmacy", badge: "Pharma & Wellness", tagline: "Dosages, Rx prescription uploads & pharmacist verify", icon: "Activity", storefrontPath: "/pharmacy" },
  { id: "hardware", name: "Hardware, Energy & Industrial", badge: "Energy & Industrial", tagline: "Solar inverters, kVA/watt sizing & contractor RFQ", icon: "Zap", storefrontPath: "/hardware" },
  { id: "property", name: "Property Rentals", badge: "Real Estate & Stays", tagline: "Apartments, short-lets, viewings & amenities", icon: "Building", storefrontPath: "/property" },
  { id: "gadgets", name: "Gadgets & Tech", badge: "Tech & Electronics", tagline: "Specs, warranty, device setup & repair bookings", icon: "Laptop", storefrontPath: "/gadgets" },
  { id: "beauty", name: "Beauty & Personal Care", badge: "Beauty & Wellness", tagline: "Product collections, stylist salon & spa appointments", icon: "Sparkles", storefrontPath: "/beauty" },
  { id: "home-living", name: "Home & Living", badge: "Home & Decor", tagline: "Furniture, dimensions/materials & room collections", icon: "Home", storefrontPath: "/home-living" },
  { id: "retail", name: "General Retail & Specialty", badge: "Retail & Goods", tagline: "Multi-department catalog, dynamic variants & POS", icon: "ShoppingBag", storefrontPath: "/retail" },
  { id: "dispatch", name: "Courier & Fleet Dispatch", badge: "Mobility & Logistics", tagline: "Point-to-point courier, waybill tracking & fleet dispatch", icon: "Bike", storefrontPath: "/dispatch" },
];

export const SUPER_ADMIN_ERP_MODULES: ErpModuleItem[] = [
  { key: "ai", label: "Ofia Voice AI", category: "Core", description: "Multi-agent AI Employees (Receptionist, Sales, Customer Success, Operations) across 6 enterprise verticals with live ERP tools and metered telephony.", iconName: "Bot", color: "#0069FF", badge: "8 Modules" },
  { key: "crm", label: "CRM & Email Marketing", category: "Sales & Commerce", description: "B2B sales pipelines, contact lists, scheduled email blasts, and lead scoring.", iconName: "BarChart3", color: "#EC4899", badge: "CRM" },
  { key: "social", label: "Ofia Social Media Manager", category: "Sales & Commerce", description: "Multi-channel publishing, unified social inbox, DM-to-order automation, AI studio, link-in-bio, creators, and verified ROI.", iconName: "Share2", color: "#E11D48", badge: "15 Features" },
  { key: "marketplace", label: "Ofia Marketplace Manager", category: "Sales & Commerce", description: "Public storefront, listing catalog, and customer direct bookings.", iconName: "ShoppingBag", color: "#0E9F6E" },
  { key: "shop", label: "Ofia Shop Manager", category: "Sales & Commerce", description: "Multi-warehouse inventory (IMS), POS cashier registers, and viral referrals.", iconName: "Store", color: "#10B981", badge: "Retail" },
  { key: "accounting", label: "Accounting & Ledgers", category: "People & Finance", description: "General ledger, charts of accounts, trial balance, and tax remittances.", iconName: "Layers", color: "#0E9F6E", badge: "GL" },
  { key: "hr", label: "HR & Appraisals", category: "People & Finance", description: "Employee roster, KPI appraisal cycles, reviews, and team retreat quests.", iconName: "Users", color: "#9061F9" },
  { key: "workforce", label: "Worforce manager", category: "People & Finance", description: "Workforce operating system: recruitment, academy LMS, task rosters, attendance, competency matrices, client deployment, and service delivery.", iconName: "Network", color: "#0284C7", badge: "OS" },
  { key: "strategy", label: "Strategy & Operations", category: "People & Finance", description: "General Manager operational command module: annual missions, departmental deliverables, monthly checkpoints, field agents, and management intelligence.", iconName: "Target", color: "#4F46E5", badge: "GM" },
  { key: "aec", label: "AEC Practice Manager", category: "Operations", description: "Architecture & Engineering consultancy studio manager: RIBA stage gates, drawing register, fees/VAT/WHT, site supervision, IPCs, and compliance.", iconName: "Compass", color: "#0D9488", badge: "9 Modules" },
  { key: "mobility", label: "Ofia Mobility Manager", category: "Operations", description: "Corporate commute, route scheduling, assigned drivers, and vehicle ROI.", iconName: "Car", color: "#F59E0B", badge: "Mobility" },
  { key: "dispatch", label: "Ofia Dispatch Manager", category: "Operations", description: "Operational control center for dispatch agents, waybill tracking, and rider allocation.", iconName: "Bike", color: "#3B82F6", badge: "Live" },
  { key: "users", label: "User Management", category: "People & Finance", description: "Corporate staff directory, 10-tier role governance, departmental hierarchy, and cost centers.", iconName: "Users", color: "#0069FF", badge: "Staff" },
];

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "SUPER_ADMIN" | "TENANT_OWNER" | "GROWTH_LEAD" | "SALES_REP" | "VIEWER";
  orgName: string;
  orgId: string;
  avatar?: string;
  title?: string;
  twoFactorEnabled: boolean;
  status: "Active" | "Invited" | "Suspended";
  lastLogin: string;
}

export interface RBACRoleDefinition {
  key: "SUPER_ADMIN" | "TENANT_OWNER" | "GROWTH_LEAD" | "SALES_REP" | "VIEWER";
  name: string;
  badgeVariant: "purple" | "brand" | "cyan" | "warning" | "neutral";
  description: string;
  scope: string;
  permissions: {
    canManagePlatform: boolean;
    canArmCircuitBreaker: boolean;
    canManageInfrastructure: boolean;
    canManageTeamRBAC: boolean;
    canApproveActions: boolean;
    canCreateCampaigns: boolean;
    canManageLeads: boolean;
    canViewAnalytics: boolean;
  };
}

export interface FeatureFlag {
  id: string;
  key: string;
  name: string;
  description: string;
  category: "AI Engine" | "Channels" | "Automation" | "Enterprise";
  rolloutPercentage: number;
  isEnabledGlobally: boolean;
  whitelistedOrgIds: string[];
  updatedBy: string;
  lastUpdated: string;
}

export interface AgentHealthMetric {
  agentKey: string;
  name: string;
  role: string;
  category: string;
  status: "Healthy" | "Degraded" | "Paused" | "Tripped";
  tasksPerMinute: number;
  avgLatencyMs: number;
  errorRatePct: number;
  totalExecutionsToday: number;
  circuitBreakerActive: boolean;
  primaryModel: string;
}

export interface ModelGatewayMetric {
  provider: "Anthropic" | "Google" | "OpenAI" | "Groq";
  modelName: string;
  monthlySpendUSD: number;
  promptTokensMillion: number;
  completionTokensMillion: number;
  avgLatencyMs: number;
  errorRatePct: number;
  cacheHitRatePct: number;
  primaryUseCases: string;
}

export interface SystemQueueMetric {
  queueName: string;
  depth: number;
  processingRatePerSec: number;
  errorCount: number;
  status: "Optimal" | "Backlogged" | "Stalled";
}

export interface AuditLogEntry {
  id: string;
  operatorEmail: string;
  action: string;
  targetType: "Tenant" | "User" | "FeatureFlag" | "Agent" | "Billing";
  targetId: string;
  details: string;
  ipAddress: string;
  timestamp: string;
}

export const INITIAL_TENANTS: TenantOrg[] = [
  {
    id: "1aa8c687-b71d-4188-9de2-371aa5dfa9e6",
    name: "New Era Transports",
    slug: "neweratransports",
    domain: "neweratransports.ofia.ng",
    ownerName: "Ifeanyi Felix",
    ownerEmail: "netslogistics1@gmail.com",
    logo: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790736847/ofia_ng_assets/emfgp9dinkhpkaevpnsx.png",
    loginImage: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790831507/ofia_ng_assets/neweratransports/login_background.jpg",
    heroTitle: "Powering next-generation transport, logistics & fleet intelligence.",
    heroSubtitle: "Real-time zonal dispatch, fleet telemetry, manifest auditing, and ledger reconciliation in one synchronized ecosystem.",
    planTier: "ENTERPRISE",
    status: "Active",
    mrr: 100000,
    activeAgentsCount: 15,
    leadsUsed: 14200,
    leadsLimit: 50000,
    campaignsActive: 12,
    campaignsLimit: 50,
    monthlyAiSpendUSD: 4850,
    integrationHealth: "Healthy",
    erpModules: {
      ai: true,
      crm: true,
      marketplace: true,
      shop: true,
      mobility: true,
      accounting: true,
      hr: true,
      workforce: true,
      strategy: true,
      users: true,
    },
    vertical: "cars",
    shopSubModules: {
      pos: true,
      inventory: true,
      catalog: true,
      services: true,
      orders: true,
      store: true,
      referrals: true,
      storefront_dispatch: true,
      storefront_escrow: true,
    },
    mobilitySubModules: {
      ops: true,
      vehicles: true,
      drivers: true,
      maintenance: true,
      routes: true,
      finance: true,
      shuttle: true,
      interstate: true,
      on_demand: true,
      rental: true,
      school: true,
      staff: true,
    },
    databaseUrl: "",
    cloudinaryUrl: "",
    dbMode: "DEDICATED",
    isCustomDb: true,
    isCustomStorage: false,
    createdAt: "2026-06-15",
  },
  {
    id: "2bb399db-3689-5129-9b64-e53f0419fa07",
    name: "Reed Breed Systems",
    slug: "reedbreed",
    domain: "reedbreed.cc",
    ownerName: "Ifeanyi Reed",
    ownerEmail: "ifeanyireed@gmail.com",
    logo: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790686456/ofia_ng_assets/rr1m5fkqj8ei3eao1qjm.jpg",
    loginImage: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790686456/ofia_ng_assets/rr1m5fkqj8ei3eao1qjm.jpg",
    planTier: "ENTERPRISE",
    status: "Active",
    mrr: 150000,
    activeAgentsCount: 15,
    leadsUsed: 21500,
    leadsLimit: 100000,
    campaignsActive: 18,
    campaignsLimit: 100,
    monthlyAiSpendUSD: 6200,
    integrationHealth: "Healthy",
    erpModules: {
      ai: true,
      crm: true,
      marketplace: true,
      shop: true,
      mobility: true,
      accounting: true,
      hr: true,
      workforce: true,
      strategy: true,
      users: true,
    },
    vertical: "gadgets",
    shopSubModules: {
      pos: true,
      inventory: true,
      catalog: true,
      services: true,
      orders: true,
      store: true,
      referrals: true,
      storefront_dispatch: true,
      storefront_escrow: true,
    },
    mobilitySubModules: {
      ops: true,
      vehicles: true,
      drivers: true,
      maintenance: true,
      routes: true,
      finance: true,
      shuttle: true,
      interstate: true,
      on_demand: true,
      rental: true,
      school: true,
      staff: true,
    },
    databaseUrl: "",
    cloudinaryUrl: "",
    dbMode: "DEDICATED",
    isCustomDb: true,
    isCustomStorage: false,
    createdAt: "2026-05-01",
  },
  {
    id: "99d52e05-3cb1-45d1-acc8-4edf9e2abcd8",
    name: "Funmy Clothing",
    slug: "funmyclothing",
    domain: "funmyclothing.ofia.ng",
    ownerName: "Funmi Arogundade",
    ownerEmail: "funmyclothing@gmail.com",
    logo: "/ofia-logo.png",
    loginImage: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1600&h=600&q=80",
    heroTitle: "Contemporary Bespoke Fashion & Ready-To-Wear Elegance",
    heroSubtitle: "Curated seasonal capsules, tailored linen cuts, and artisan outerwear crafted with sustainable heritage textiles.",
    planTier: "GROWTH",
    status: "Active",
    mrr: 24000,
    activeAgentsCount: 10,
    leadsUsed: 250,
    leadsLimit: 5000,
    campaignsActive: 2,
    campaignsLimit: 10,
    monthlyAiSpendUSD: 288,
    integrationHealth: "Healthy",
    erpModules: {
      ai: true,
      crm: true,
      marketplace: true,
      shop: true,
      mobility: true,
      accounting: true,
      hr: true,
      workforce: true,
      strategy: true,
      users: true,
    },
    vertical: "fashion",
    shopSubModules: {
      pos: true,
      inventory: true,
      catalog: true,
      services: true,
      orders: true,
      store: true,
      referrals: true,
      storefront_dispatch: true,
      storefront_escrow: true,
    },
    mobilitySubModules: {
      ops: true,
      vehicles: true,
      drivers: true,
      maintenance: true,
      routes: true,
      finance: true,
      shuttle: true,
      interstate: true,
      on_demand: true,
      rental: true,
      school: true,
      staff: true,
    },
    databaseUrl: "",
    cloudinaryUrl: "",
    dbMode: "DEDICATED",
    isCustomDb: true,
    isCustomStorage: true,
    createdAt: "2026-10-24",
  },
];

export const RBAC_ROLE_DEFINITIONS: Record<string, RBACRoleDefinition> = {
  SUPER_ADMIN: {
    key: "SUPER_ADMIN",
    name: "SuperAdmin Operator",
    badgeVariant: "purple",
    description: "Root platform operator with full control across all organizations, infrastructure, feature flags, and emergency circuit breakers.",
    scope: "Global Platform (All Tenants)",
    permissions: {
      canManagePlatform: true,
      canArmCircuitBreaker: true,
      canManageInfrastructure: true,
      canManageTeamRBAC: true,
      canApproveActions: true,
      canCreateCampaigns: true,
      canManageLeads: true,
      canViewAnalytics: true,
    },
  },
  TENANT_OWNER: {
    key: "TENANT_OWNER",
    name: "Tenant Owner / CEO",
    badgeVariant: "brand",
    description: "Full administrative ownership of the workspace, including BYOK Model Keys, channel integrations, billing, and team seats.",
    scope: "Workspace Admin (Full Scope)",
    permissions: {
      canManagePlatform: false,
      canArmCircuitBreaker: false,
      canManageInfrastructure: true,
      canManageTeamRBAC: true,
      canApproveActions: true,
      canCreateCampaigns: true,
      canManageLeads: true,
      canViewAnalytics: true,
    },
  },
  GROWTH_LEAD: {
    key: "GROWTH_LEAD",
    name: "Growth & Campaign Lead",
    badgeVariant: "cyan",
    description: "Orchestrates multi-channel autonomous campaigns, 1-click approvals for email drops/ad scaling, and knowledge ingestion.",
    scope: "Campaign Operations & Approvals",
    permissions: {
      canManagePlatform: false,
      canArmCircuitBreaker: false,
      canManageInfrastructure: false,
      canManageTeamRBAC: false,
      canApproveActions: true,
      canCreateCampaigns: true,
      canManageLeads: true,
      canViewAnalytics: true,
    },
  },
  SALES_REP: {
    key: "SALES_REP",
    name: "Sales Representative / SDR",
    badgeVariant: "warning",
    description: "Prospect lead discovery, CRM pipeline inspection, conversation transcripts review, and meeting bookings handoff.",
    scope: "Lead Intelligence & Conversations",
    permissions: {
      canManagePlatform: false,
      canArmCircuitBreaker: false,
      canManageInfrastructure: false,
      canManageTeamRBAC: false,
      canApproveActions: false,
      canCreateCampaigns: false,
      canManageLeads: true,
      canViewAnalytics: true,
    },
  },
  VIEWER: {
    key: "VIEWER",
    name: "Executive Viewer / Auditor",
    badgeVariant: "neutral",
    description: "Read-only access to morning briefings, revenue velocity metrics, pipeline charts, and immutable compliance audit logs.",
    scope: "Read-Only Dashboard",
    permissions: {
      canManagePlatform: false,
      canArmCircuitBreaker: false,
      canManageInfrastructure: false,
      canManageTeamRBAC: false,
      canApproveActions: false,
      canCreateCampaigns: false,
      canManageLeads: false,
      canViewAnalytics: true,
    },
  },
};

export const INITIAL_ADMIN_USERS: AdminUser[] = [
  {
    id: "usr-01",
    name: "Platform SuperAdmin",
    email: "admin@gtmengine.internal",
    role: "SUPER_ADMIN",
    title: "Global Platform Operator",
    orgName: "Platform Operator",
    orgId: "platform-root",
    avatar: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790686456/ofia_ng_assets/rr1m5fkqj8ei3eao1qjm.jpg",
    twoFactorEnabled: true,
    status: "Active",
    lastLogin: "10m ago",
  },
  {
    id: "usr-02",
    name: "Ifeanyi Felix",
    email: "netslogistics1@gmail.com",
    role: "TENANT_OWNER",
    title: "Admin",
    orgName: "New Era Transports",
    orgId: "1aa8c687-b71d-4188-9de2-371aa5dfa9e6",
    avatar: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790686464/ofia_ng_assets/dkbgzs7l252oasr7rwpa.jpg",
    twoFactorEnabled: true,
    status: "Active",
    lastLogin: "5m ago",
  },
  {
    id: "usr-03",
    name: "Victoria Aghogho Otojareri",
    email: "accounts@neweratransports.com",
    role: "GROWTH_LEAD",
    title: "Chief Accountant & Financial Controller",
    orgName: "New Era Transports",
    orgId: "1aa8c687-b71d-4188-9de2-371aa5dfa9e6",
    avatar: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790686465/ofia_ng_assets/rpiuip9fu0em4wpsrvfm.jpg",
    twoFactorEnabled: true,
    status: "Active",
    lastLogin: "1 hour ago",
  },
  {
    id: "usr-04",
    name: "Babalola Imoleayo Adelakun",
    email: "babalola.adelakun@neweratransports.com",
    role: "SALES_REP",
    title: "Fleet Operations Manager",
    orgName: "New Era Transports",
    orgId: "1aa8c687-b71d-4188-9de2-371aa5dfa9e6",
    avatar: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790686466/ofia_ng_assets/qnozsmdqmclu0kmgmmdv.jpg",
    twoFactorEnabled: false,
    status: "Active",
    lastLogin: "2 hours ago",
  },
  {
    id: "usr-05",
    name: "Asiegbu Chioma John",
    email: "clientrelations@neweratransports.com",
    role: "VIEWER",
    title: "Marketing Executive & CSR",
    orgName: "New Era Transports",
    orgId: "1aa8c687-b71d-4188-9de2-371aa5dfa9e6",
    avatar: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790686469/ofia_ng_assets/xs0tdxdeu71f8c0j0x3r.jpg",
    twoFactorEnabled: true,
    status: "Active",
    lastLogin: "1 day ago",
  },
  {
    id: "usr-06",
    name: "Ifeanyi Reed",
    email: "ifeanyireed@gmail.com",
    role: "TENANT_OWNER",
    title: "Managing Director & CEO",
    orgName: "Reed Breed Systems",
    orgId: "2bb399db-3689-5129-9b64-e53f0419fa07",
    avatar: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790686456/ofia_ng_assets/rr1m5fkqj8ei3eao1qjm.jpg",
    twoFactorEnabled: true,
    status: "Active",
    lastLogin: "15m ago",
  },
  {
    id: "usr-07",
    name: "David Mbacha",
    email: "davidmbacha@gmail.com",
    role: "GROWTH_LEAD",
    title: "Chief Technology Officer",
    orgName: "Reed Breed Systems",
    orgId: "2bb399db-3689-5129-9b64-e53f0419fa07",
    avatar: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790686466/ofia_ng_assets/qnozsmdqmclu0kmgmmdv.jpg",
    twoFactorEnabled: true,
    status: "Active",
    lastLogin: "1 hour ago",
  },
];

export const INITIAL_FEATURE_FLAGS: FeatureFlag[] = [
  {
    id: "ff-01",
    key: "voice_assistant_realtime",
    name: "Real-Time Voice Assistant HUD (STT/TTS)",
    description: "Low-latency streaming audio visualizer with bidirectional speech synthesis",
    category: "AI Engine",
    rolloutPercentage: 50,
    isEnabledGlobally: true,
    whitelistedOrgIds: ["1aa8c687-b71d-4188-9de2-371aa5dfa9e6", "2bb399db-3689-5129-9b64-e53f0419fa07"],
    updatedBy: "admin@gtmengine.internal",
    lastUpdated: "2026-08-14 18:20",
  },
  {
    id: "ff-02",
    key: "whatsapp_autonomous_replies",
    name: "Unsupervised WhatsApp Auto-Dialogue",
    description: "Allows Amara Obi (WhatsApp Agent) to reply to lead queries without human approval trigger",
    category: "Automation",
    rolloutPercentage: 15,
    isEnabledGlobally: false,
    whitelistedOrgIds: ["2bb399db-3689-5129-9b64-e53f0419fa07"],
    updatedBy: "admin@gtmengine.internal",
    lastUpdated: "2026-08-12 11:00",
  },
  {
    id: "ff-03",
    key: "ad_spend_auto_scaling",
    name: "Autonomous Ad Spend Scaler",
    description: "Dynamically raises Meta & LinkedIn daily budget by up to 20% when ROAS exceeds 3.5x",
    category: "Channels",
    rolloutPercentage: 25,
    isEnabledGlobally: false,
    whitelistedOrgIds: ["1aa8c687-b71d-4188-9de2-371aa5dfa9e6", "2bb399db-3689-5129-9b64-e53f0419fa07"],
    updatedBy: "admin@gtmengine.internal",
    lastUpdated: "2026-08-10 14:30",
  },
  {
    id: "ff-04",
    key: "deep_lead_enrichment_v2",
    name: "Waterfall Lead Extraction Engine v2",
    description: "Multi-source waterfall verification for mobile phones, direct dials, and verified work emails",
    category: "AI Engine",
    rolloutPercentage: 100,
    isEnabledGlobally: true,
    whitelistedOrgIds: [],
    updatedBy: "admin@gtmengine.internal",
    lastUpdated: "2026-08-01 09:15",
  },
  {
    id: "ff-05",
    key: "byok_custom_model_routing",
    name: "Bring-Your-Own-Key (BYOK) Model Gateway",
    description: "Allows Enterprise tenants to inject their own OpenAI / Anthropic API keys directly",
    category: "Enterprise",
    rolloutPercentage: 100,
    isEnabledGlobally: true,
    whitelistedOrgIds: ["2bb399db-3689-5129-9b64-e53f0419fa07"],
    updatedBy: "admin@gtmengine.internal",
    lastUpdated: "2026-07-28 16:45",
  },
  {
    id: "ff-06",
    key: "agent_autonomous_debate",
    name: "Multi-Agent Adversarial Strategy Critique",
    description: "Triggers CRO and GTM Strategist multi-round debate before finalizing campaigns",
    category: "AI Engine",
    rolloutPercentage: 10,
    isEnabledGlobally: false,
    whitelistedOrgIds: ["1aa8c687-b71d-4188-9de2-371aa5dfa9e6"],
    updatedBy: "admin@gtmengine.internal",
    lastUpdated: "2026-08-13 12:10",
  },
];

export const INITIAL_SWARM_HEALTH: AgentHealthMetric[] = [
  {
    agentKey: "cro",
    name: "Sterling Vance",
    role: "Chief Revenue Officer",
    category: "Executive",
    status: "Healthy",
    tasksPerMinute: 28,
    avgLatencyMs: 1150,
    errorRatePct: 0.0,
    totalExecutionsToday: 1840,
    circuitBreakerActive: false,
    primaryModel: "Claude 3.5 Sonnet",
  },
  {
    agentKey: "lead_hunter",
    name: "Olivia Chen",
    role: "Lead Hunter",
    category: "Intelligence",
    status: "Healthy",
    tasksPerMinute: 142,
    avgLatencyMs: 380,
    errorRatePct: 0.08,
    totalExecutionsToday: 14820,
    circuitBreakerActive: false,
    primaryModel: "Gemini 1.5 Flash",
  },
  {
    agentKey: "copywriter",
    name: "Julian Cross",
    role: "AI Copywriter",
    category: "Content",
    status: "Healthy",
    tasksPerMinute: 64,
    avgLatencyMs: 820,
    errorRatePct: 0.02,
    totalExecutionsToday: 4210,
    circuitBreakerActive: false,
    primaryModel: "GPT-4o",
  },
  {
    agentKey: "outreach_manager",
    name: "Noah Sterling",
    role: "Outreach Manager",
    category: "Outreach",
    status: "Healthy",
    tasksPerMinute: 210,
    avgLatencyMs: 140,
    errorRatePct: 0.01,
    totalExecutionsToday: 24100,
    circuitBreakerActive: false,
    primaryModel: "Groq Llama 3",
  },
  {
    agentKey: "whatsapp_manager",
    name: "Amara Obi",
    role: "WhatsApp Manager",
    category: "Outreach",
    status: "Healthy",
    tasksPerMinute: 85,
    avgLatencyMs: 95,
    errorRatePct: 0.0,
    totalExecutionsToday: 8940,
    circuitBreakerActive: false,
    primaryModel: "Groq Llama 3",
  },
  {
    agentKey: "ads_strategist",
    name: "Kieran Patel",
    role: "Ads Strategist",
    category: "Strategy",
    status: "Healthy",
    tasksPerMinute: 12,
    avgLatencyMs: 940,
    errorRatePct: 0.0,
    totalExecutionsToday: 940,
    circuitBreakerActive: false,
    primaryModel: "Claude 3.5 Sonnet",
  },
];

export const INITIAL_VOICE_AGENT_HEALTH: AgentHealthMetric[] = INITIAL_SWARM_HEALTH;

export const INITIAL_MODEL_METRICS: ModelGatewayMetric[] = [
  {
    provider: "Anthropic",
    modelName: "Claude 3.5 Sonnet",
    monthlySpendUSD: 4280.5,
    promptTokensMillion: 142.5,
    completionTokensMillion: 28.4,
    avgLatencyMs: 1150,
    errorRatePct: 0.02,
    cacheHitRatePct: 44.8,
    primaryUseCases: "Executive Strategy, Briefings, Campaign Planning",
  },
  {
    provider: "Google",
    modelName: "Gemini 1.5 Flash",
    monthlySpendUSD: 1120.2,
    promptTokensMillion: 820.0,
    completionTokensMillion: 115.0,
    avgLatencyMs: 380,
    errorRatePct: 0.01,
    cacheHitRatePct: 58.2,
    primaryUseCases: "High-Volume Lead Extraction, Web Parsing, Vector Chunks",
  },
  {
    provider: "OpenAI",
    modelName: "GPT-4o",
    monthlySpendUSD: 2840.8,
    promptTokensMillion: 94.0,
    completionTokensMillion: 22.0,
    avgLatencyMs: 840,
    errorRatePct: 0.04,
    cacheHitRatePct: 36.5,
    primaryUseCases: "Creative Copywriting, Landing Pages, Ad Copy Angles",
  },
  {
    provider: "Groq",
    modelName: "Llama 3 70B",
    monthlySpendUSD: 480.0,
    promptTokensMillion: 310.0,
    completionTokensMillion: 48.0,
    avgLatencyMs: 110,
    errorRatePct: 0.0,
    cacheHitRatePct: 12.0,
    primaryUseCases: "Real-Time Sentiment Classification, WhatsApp Quick Replies",
  },
];

export const INITIAL_SYSTEM_QUEUES: SystemQueueMetric[] = [
  { queueName: "lead-extraction-worker", depth: 142, processingRatePerSec: 48, errorCount: 1, status: "Optimal" },
  { queueName: "email-outbound-dispatch", depth: 28, processingRatePerSec: 65, errorCount: 0, status: "Optimal" },
  { queueName: "whatsapp-webhook-inbound", depth: 4, processingRatePerSec: 32, errorCount: 0, status: "Optimal" },
  { queueName: "vector-indexing-pipeline", depth: 12, processingRatePerSec: 8, errorCount: 0, status: "Optimal" },
];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: "log-101",
    operatorEmail: "admin@gtmengine.internal",
    action: "TOGGLE_FEATURE_FLAG",
    targetType: "FeatureFlag",
    targetId: "voice_assistant_realtime",
    details: "Increased rollout percentage from 25% to 50%",
    ipAddress: "197.210.84.12",
    timestamp: "12 mins ago",
  },
  {
    id: "log-102",
    operatorEmail: "admin@gtmengine.internal",
    action: "OVERRIDE_TENANT_QUOTA",
    targetType: "Tenant",
    targetId: "New Era Transports",
    details: "Added 2,000 bonus lead extraction credits for Q3 fleet expansion",
    ipAddress: "197.210.84.12",
    timestamp: "1 hour ago",
  },
  {
    id: "log-103",
    operatorEmail: "admin@gtmengine.internal",
    action: "PLAN_UPGRADE_MANUAL",
    targetType: "Billing",
    targetId: "Reed Breed Systems",
    details: "Upgraded tenant to ENTERPRISE tier with full ERP & Voice Agent authorization",
    ipAddress: "197.210.84.12",
    timestamp: "4 hours ago",
  },
  {
    id: "log-104",
    operatorEmail: "admin@gtmengine.internal",
    action: "ELEVATE_USER_ROLE",
    targetType: "User",
    targetId: "usr-03 (Victoria Aghogho Otojareri)",
    details: "Granted GROWTH_LEAD workspace permissions",
    ipAddress: "197.210.84.12",
    timestamp: "Yesterday at 16:30",
  },
];

export interface WaitlistLeadItem {
  id: string;
  fullName: string;
  businessName: string;
  email: string;
  phone: string;
  role: "MERCHANT" | "SERVICE_PRO" | "ENTERPRISE" | "CONSUMER";
  niche: string;
  businessType?: string;
  toolType?: string;
  customBusinessType?: string;
  customToolType?: string;
  state: string;
  city?: string;
  teamSize?: string;
  featuresInterest: string[];
  queueNumber: number;
  referralCode: string;
  referredBy?: string | null;
  status: "PENDING" | "QUALIFIED" | "INVITED" | "ONBOARDED" | "REJECTED";
  inviteCode?: string | null;
  notes?: string | null;
  createdAt: string;
}

export const INITIAL_WAITLIST_LEADS: WaitlistLeadItem[] = [
  {
    id: "wt-001",
    fullName: "Engr. Nnamdi Eze",
    businessName: "Eko Horizon Automation & Tech",
    email: "eze@ekoatlantic.com",
    phone: "+2348029988776",
    role: "SERVICE_PRO",
    niche: "professionals",
    state: "Lagos",
    city: "Victoria Island",
    teamSize: "11-50",
    featuresInterest: ["ai_agents", "marketplace", "logistics"],
    queueNumber: 1084,
    referralCode: "REF-EKO801",
    referredBy: null,
    status: "QUALIFIED",
    inviteCode: "OFIA-VIP-9021",
    notes: "High value smart home and CCTV engineering firm in Eko Atlantic. Priority wave 1 invitee.",
    createdAt: "2026-08-21T10:30:00Z",
  },
  {
    id: "wt-002",
    fullName: "Hajiya Amina Bello",
    businessName: "Amina Luxury Fabrics & Couture",
    email: "amina.bello@fabrics.ng",
    phone: "+2348054433221",
    role: "MERCHANT",
    niche: "fashion",
    state: "Abuja FCT",
    city: "Maitama",
    teamSize: "5-10",
    featuresInterest: ["pos", "marketplace", "escrow"],
    queueNumber: 1085,
    referralCode: "REF-AMN402",
    referredBy: null,
    status: "INVITED",
    inviteCode: "OFIA-VIP-4081",
    notes: "High-end Northern textile merchant with 3 branches in Abuja & Kano. Requested POS + multi-store sync.",
    createdAt: "2026-08-22T14:15:00Z",
  },
  {
    id: "wt-003",
    fullName: "Dr. Babatunde Adeyemi",
    businessName: "Solarking Power Systems Ltd",
    email: "babatunde@solarking.ng",
    phone: "+2348031122334",
    role: "ENTERPRISE",
    niche: "home",
    state: "Lagos",
    city: "Ikeja",
    teamSize: "50+",
    featuresInterest: ["ai_agents", "pos", "logistics", "escrow"],
    queueNumber: 1086,
    referralCode: "REF-SLR103",
    referredBy: null,
    status: "QUALIFIED",
    inviteCode: null,
    notes: "Commercial solar installer looking to equip 18 field technicians with Ofia Pro Verified dispatch.",
    createdAt: "2026-08-23T09:00:00Z",
  },
  {
    id: "wt-004",
    fullName: "Chidiebere Okonkwo",
    businessName: "Trans-Niger Cold Chain Logistics",
    email: "c.okonkwo@transniger.com",
    phone: "+2348037776655",
    role: "MERCHANT",
    niche: "logistics",
    state: "Rivers",
    city: "Port Harcourt",
    teamSize: "11-50",
    featuresInterest: ["logistics", "escrow", "ai_agents"],
    queueNumber: 1087,
    referralCode: "REF-TNG504",
    referredBy: null,
    status: "PENDING",
    inviteCode: null,
    notes: "Fleet owner in Trans-Amadi industrial layout. Seeking Waybill tracking and automated payments.",
    createdAt: "2026-08-24T11:45:00Z",
  },
  {
    id: "wt-005",
    fullName: "Zainab Danjuma",
    businessName: "Kano Grain & Agro Hub",
    email: "zainab@kanograins.ng",
    phone: "+2348061234567",
    role: "MERCHANT",
    niche: "agro",
    state: "Kano",
    city: "Nassarawa",
    teamSize: "1-5",
    featuresInterest: ["marketplace", "pos"],
    queueNumber: 1088,
    referralCode: "REF-KNO705",
    referredBy: null,
    status: "PENDING",
    inviteCode: null,
    notes: "Wholesale grain supplier seeking multi-region marketplace buyers across South-West and East.",
    createdAt: "2026-08-25T03:20:00Z",
  },
  {
    id: "wt-006",
    fullName: "Oluwaseun Balogun",
    businessName: "SwiftBite Gourmet Express",
    email: "seun@swiftbite.ng",
    phone: "+2348149876543",
    role: "MERCHANT",
    niche: "food",
    state: "Lagos",
    city: "Lekki Phase 1",
    teamSize: "5-10",
    featuresInterest: ["marketplace", "pos", "logistics"],
    queueNumber: 1089,
    referralCode: "REF-SWF906",
    referredBy: null,
    status: "ONBOARDED",
    inviteCode: "OFIA-VIP-1105",
    notes: "Cloud kitchen & specialty catering. Already tested pilot ordering system.",
    createdAt: "2026-08-19T08:10:00Z",
  },
];

export interface ContactMessageItem {
  id: string;
  ticketNumber: string;
  name: string;
  email: string;
  phone?: string;
  subject: "General Inquiry" | "Technical Issue" | "Business Partnership" | "Billing / Payments" | "Report a Business" | string;
  message: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  assignedTo?: string | null;
  resolutionNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const INITIAL_CONTACT_MESSAGES: ContactMessageItem[] = [
  {
    id: "cnt-001",
    ticketNumber: "TKT-8901",
    name: "Emeka Onwubiko",
    email: "emeka.o@genesisproperties.ng",
    phone: "+2348035551234",
    subject: "Business Partnership",
    message: "We manage 42 commercial office properties in Lekki and Victoria Island. We want to integrate Ofia's verified technician network into our facility management portal for tenant work orders.",
    priority: "HIGH",
    status: "OPEN",
    assignedTo: "Enterprise BD Team",
    resolutionNotes: "Inquiry forwarded to growth team. Setting up discovery call for Wednesday.",
    createdAt: "2026-08-25T03:40:00Z",
    updatedAt: "2026-08-25T03:40:00Z",
  },
  {
    id: "cnt-002",
    ticketNumber: "TKT-8902",
    name: "Kemi Adeleke",
    email: "kemi@sparkleclean.com",
    phone: "+2348021118899",
    subject: "Technical Issue",
    message: "I am trying to connect our Paystack split subaccount on the merchant dashboard but receiving a webhook timeout error. Please assist.",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    assignedTo: "Tech Support (Niyi)",
    resolutionNotes: "Checking Paystack webhook retry queue in user-subscription-service.",
    createdAt: "2026-08-24T16:15:00Z",
    updatedAt: "2026-08-24T17:30:00Z",
  },
  {
    id: "cnt-003",
    ticketNumber: "TKT-8903",
    name: "Alhaji Garba Shehu",
    email: "garba@shehutrading.ng",
    phone: "+2348067772233",
    subject: "Billing / Payments",
    message: "We would like to pay for the annual Enterprise Ofia Voice Agent license via corporate bank transfer with invoice deduction. Kindly send your corporate bank account details.",
    priority: "URGENT",
    status: "OPEN",
    assignedTo: "Finance & Accounts",
    resolutionNotes: null,
    createdAt: "2026-08-24T11:20:00Z",
    updatedAt: "2026-08-24T11:20:00Z",
  },
  {
    id: "cnt-004",
    ticketNumber: "TKT-8904",
    name: "Dr. Funke Akindele",
    email: "funke@medpluscare.ng",
    phone: "+2348093334455",
    subject: "General Inquiry",
    message: "Can pharmaceutical distributors list cold-chain medications on the Ofia Compass marketplace with prescription verification enabled?",
    priority: "LOW",
    status: "RESOLVED",
    assignedTo: "Product Operations",
    resolutionNotes: "Replied explaining pharmacy KYC compliance tier and escrow delivery process.",
    createdAt: "2026-08-23T09:10:00Z",
    updatedAt: "2026-08-23T14:45:00Z",
  },
];


