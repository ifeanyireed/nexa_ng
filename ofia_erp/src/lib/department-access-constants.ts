export interface ErpTabDef {
  id: string;
  label: string;
  path: string;
  badge?: string;
  description?: string;
}

export interface ErpPageDef {
  key: string;
  label: string;
  category: "Operations" | "Enterprise Suite" | "Portals & Team";
  description: string;
  href: string;
  iconName: string;
  badge?: string;
  tabs: ErpTabDef[];
}

export interface DepartmentAccessItem {
  id?: string;
  departmentCode: string;
  departmentName: string;
  accessiblePages: string[];
  accessibleTabs: Record<string, string[]>;
  isEnabled: boolean;
  staffCount?: number;
  head?: string;
  budget?: string;
  costCenter?: string;
}

export const ERP_PAGE_CATALOG: ErpPageDef[] = [
  {
    key: "overview",
    label: "Executive Command / Overview",
    category: "Operations",
    description: "High-level KPI executive cockpit, revenue pacing, and operations status.",
    href: "/erp/admin",
    iconName: "LayoutDashboard",
    tabs: [
      { id: "dashboard", label: "Executive Dashboard", path: "/erp/admin" }
    ],
  },
  {
    key: "ai",
    label: "Ofia Voice Agent",
    category: "Operations",
    description: "Autonomous phone caller for corporate sales outreach and qualification.",
    href: "/erp/admin/ai",
    iconName: "PhoneCall",
    badge: "Voice",
    tabs: [
      { id: "command", label: "Voice Command Center", path: "/erp/admin/ai" },
      { id: "campaigns", label: "Voice Campaigns", path: "/erp/admin/ai/campaigns" },
      { id: "calls", label: "Call Logs & Transcripts", path: "/erp/admin/ai/calls" },
      { id: "settings", label: "Voice & Telephony Settings", path: "/erp/admin/ai/settings" },
    ],
  },
  {
    key: "marketplace",
    label: "Marketplace Manager",
    category: "Operations",
    description: "Multi-merchant public directory, live catalog, and escrow commerce bookings.",
    href: "/erp/admin/marketplace",
    iconName: "ShoppingBag",
    badge: "PRO",
    tabs: [
      { id: "overview", label: "Storefront Overview", path: "/erp/admin/marketplace" },
      { id: "shop", label: "Merchant Products", path: "/erp/admin/marketplace/shop" },
      { id: "bookings", label: "Service Bookings", path: "/erp/admin/marketplace/bookings" },
      { id: "leads", label: "Incoming Leads", path: "/erp/admin/marketplace/leads" },
      { id: "deals", label: "Promotions & Deals", path: "/erp/admin/marketplace/deals" },
      { id: "articles", label: "Articles & Guides", path: "/erp/admin/marketplace/articles" },
      { id: "wallet", label: "Earnings Wallet", path: "/erp/admin/marketplace/wallet" },
      { id: "settings", label: "Store Settings", path: "/erp/admin/marketplace/settings" },
    ],
  },
  {
    key: "shop",
    label: "Ofia Shop Manager",
    category: "Operations",
    description: "POS cash registers, warehouse inventory (IMS), and viral customer rewards.",
    href: "/erp/admin/shop",
    iconName: "Store",
    badge: "Retail",
    tabs: [
      { id: "overview", label: "Retail Overview", path: "/erp/admin/shop" },
      { id: "pos", label: "POS Cash Registers", path: "/erp/admin/shop/pos" },
      { id: "inventory", label: "Warehouse Inventory (IMS)", path: "/erp/admin/shop/inventory" },
      { id: "catalog", label: "Products Catalog", path: "/erp/admin/shop/catalog" },
      { id: "services", label: "Services Menu", path: "/erp/admin/shop/services" },
      { id: "orders", label: "Orders Fulfillment", path: "/erp/admin/shop/orders" },
      { id: "store", label: "Online Storefront", path: "/erp/admin/shop/store" },
      { id: "referrals", label: "Customer Referral Engine", path: "/erp/admin/shop/referrals" },
    ],
  },
  {
    key: "mobility",
    label: "Ofia Mobility Manager",
    category: "Operations",
    description: "Fleet tracking, telemetry, transport services, driver rosters, and vehicle ROI.",
    href: "/erp/admin/mobility",
    iconName: "Car",
    badge: "Mobility",
    tabs: [
      { id: "command", label: "Live Telemetry & Fleet", path: "/erp/admin/mobility" },
      { id: "vehicles", label: "Vehicle Registry", path: "/erp/admin/mobility/vehicles" },
      { id: "drivers", label: "Driver Rosters", path: "/erp/admin/mobility/drivers" },
      { id: "maintenance", label: "Fleet Ops, Inspection & Compliance", path: "/erp/admin/mobility/maintenance" },
      { id: "routes", label: "Fixed Routes & Terminals", path: "/erp/admin/mobility/routes" },
      { id: "pricing", label: "Tariffs & Pricing", path: "/erp/admin/mobility/pricing" },
      { id: "shuttle", label: "Zonal Campus Shuttles", path: "/erp/admin/mobility/shuttle" },
      { id: "interstate", label: "Interstate Line-Haul", path: "/erp/admin/mobility/interstate" },
      { id: "on-demand", label: "On-Demand Ride Hail", path: "/erp/admin/mobility/on-demand" },
      { id: "rental", label: "Car Hire & Charters", path: "/erp/admin/mobility/rental" },
      { id: "school", label: "School Bus Transport", path: "/erp/admin/mobility/school" },
      { id: "staff", label: "Corporate Staff Commute", path: "/erp/admin/mobility/staff" },
    ],
  },
  {
    key: "dispatch",
    label: "Ofia Dispatch Manager",
    category: "Operations",
    description: "Operational control center for dispatch agents, waybill tracking, and rider allocation.",
    href: "/erp/admin/dispatch",
    iconName: "Truck",
    badge: "Admin",
    tabs: [
      { id: "command", label: "Waybill & Parcel Center", path: "/erp/admin/dispatch" },
      { id: "operator", label: "Operator Console", path: "/erp/admin/dispatch?tab=queue" },
    ],
  },
  {
    key: "crm",
    label: "CRM & Email Marketing",
    category: "Enterprise Suite",
    description: "B2B client pipelines, email blasts, contact lists, and automated lead scoring.",
    href: "/erp/admin/crm",
    iconName: "Send",
    badge: "CRM",
    tabs: [
      { id: "command", label: "CRM Overview", path: "/erp/admin/crm" },
      { id: "lists", label: "Contact Lists", path: "/erp/admin/crm/lists" },
      { id: "blasts", label: "Email Blasts", path: "/erp/admin/crm/marketing" },
      { id: "marketing", label: "Email Blasts", path: "/erp/admin/crm/marketing" },
      { id: "calls", label: "Call Logger", path: "/erp/admin/crm/calls" },
      { id: "leads", label: "Lead Pipeline", path: "/erp/admin/crm/leads" },
      { id: "quotations", label: "Quotations & Proposals", path: "/erp/admin/crm/quotations" },
      { id: "pipeline", label: "Deals Stages", path: "/erp/admin/crm/pipeline" },
      { id: "contacts", label: "Contacts Directory", path: "/erp/admin/crm/contacts" },
    ],
  },
  {
    key: "social",
    label: "Social Media Manager",
    category: "Enterprise Suite",
    description: "Multi-channel publishing, unified social inbox, DM-to-order automation, AI studio, link-in-bio, creators, and verified ROI.",
    href: "/erp/admin/social",
    iconName: "Share2",
    badge: "Social",
    tabs: [
      { id: "overview", label: "Social Overview", path: "/erp/admin/social" },
      { id: "accounts", label: "Accounts & OAuth Vault", path: "/erp/admin/social/accounts" },
      { id: "calendar", label: "Content Calendar", path: "/erp/admin/social/calendar" },
      { id: "composer", label: "Post Composer", path: "/erp/admin/social/composer" },
      { id: "media", label: "Media & Brand Kit", path: "/erp/admin/social/media" },
      { id: "inbox", label: "Social Inbox", path: "/erp/admin/social/inbox" },
      { id: "automation", label: "DM Automation", path: "/erp/admin/social/automation" },
      { id: "bio", label: "Link-in-Bio", path: "/erp/admin/social/bio" },
      { id: "roi", label: "Paid & ROI", path: "/erp/admin/social/roi" },
      { id: "listening", label: "Social Listening", path: "/erp/admin/social/listening" },
      { id: "creators", label: "Creators & Affiliates", path: "/erp/admin/social/creators" },
      { id: "advocacy", label: "Employee Advocacy", path: "/erp/admin/social/advocacy" },
    ],
  },
  {
    key: "accounting",
    label: "Accounting & Ledgers",
    category: "Enterprise Suite",
    description: "General ledger, charts of accounts, trial balance, and FIRS 7.5% VAT remittances.",
    href: "/erp/accountant",
    iconName: "Layers",
    badge: "GL",
    tabs: [
      // Overview
      { id: "overview", label: "Finance Overview", path: "/erp/accountant" },
      // 1. Billing
      { id: "quotes", label: "Quotes", path: "/erp/accountant/billing/quotes" },
      { id: "invoices", label: "Invoices", path: "/erp/accountant/billing/invoices" },
      { id: "receipts", label: "Receipts", path: "/erp/accountant/billing/receipts" },
      { id: "credit-notes", label: "Credit Notes", path: "/erp/accountant/billing/credit-notes" },
      // 2. Expense
      { id: "expense-requests", label: "Expense Requests", path: "/erp/accountant/expense/requests" },
      { id: "expense-approvals", label: "Approvals & Exceptions", path: "/erp/accountant/expense/approvals" },
      { id: "ap-payments", label: "AP Verification & Payment", path: "/erp/accountant/expense/ap-payments" },
      { id: "direct-expenses", label: "Direct Expenses", path: "/erp/accountant/expense/direct" },
      // 3. Accounting
      { id: "companies", label: "Companies & Subsidiaries", path: "/erp/accountant/accounting/companies" },
      { id: "coa", label: "Chart of Accounts", path: "/erp/accountant/accounting/coa" },
      { id: "vendors", label: "Vendors (AP)", path: "/erp/accountant/accounting/vendors" },
      { id: "clients", label: "Clients (AR)", path: "/erp/accountant/accounting/clients" },
      { id: "bank-accounts", label: "Bank & Cash Accounts", path: "/erp/accountant/accounting/bank-accounts" },
      { id: "journal-entries", label: "Journal Entries", path: "/erp/accountant/accounting/journal-entries" },
      { id: "ledger", label: "General Ledger", path: "/erp/accountant/accounting/ledger" },
      { id: "fixed-assets", label: "Fixed Assets", path: "/erp/accountant/accounting/fixed-assets" },
      { id: "reconciliation", label: "Bank Reconciliation", path: "/erp/accountant/accounting/reconciliation" },
      { id: "period-close", label: "Period Close", path: "/erp/accountant/accounting/period-close" },
      { id: "accounting-approvals", label: "Approvals", path: "/erp/accountant/accounting/approvals" },
      { id: "audit-trail", label: "Audit Trail", path: "/erp/accountant/accounting/audit-trail" },
      { id: "external-audit", label: "External Audit", path: "/erp/accountant/accounting/external-audit" },
      // 4. Budget
      { id: "budget-proposals", label: "Proposals & Consolidation", path: "/erp/accountant/budget/proposals" },
      { id: "budget-tracker", label: "Budget Tracker", path: "/erp/accountant/budget/tracker" },
      { id: "budget-exceptions", label: "Unbudgeted Exceptions", path: "/erp/accountant/budget/exceptions" },
      { id: "budget-revisions", label: "Budget Revisions", path: "/erp/accountant/budget/revisions" },
      // 5. Reporting
      { id: "trial-balance", label: "Trial Balance", path: "/erp/accountant/reporting/trial-balance" },
      { id: "profit-and-loss", label: "Profit & Loss", path: "/erp/accountant/reporting/profit-and-loss" },
      { id: "balance-sheet", label: "Balance Sheet", path: "/erp/accountant/reporting/balance-sheet" },
      { id: "cash-flow", label: "Cash Flow Statement", path: "/erp/accountant/reporting/cash-flow" },
      { id: "management-reports", label: "Management Reports", path: "/erp/accountant/reporting/management" },
      { id: "aged-receivables", label: "Aged Receivables", path: "/erp/accountant/reporting/aged-receivables" },
      { id: "aged-payables", label: "Aged Payables", path: "/erp/accountant/reporting/aged-payables" },
    ],
  },
  {
    key: "hr",
    label: "HR & Appraisals",
    category: "Enterprise Suite",
    description: "Performance review cycles, OKR objectives banks, calibrations, and quests.",
    href: "/erp/hr",
    iconName: "Users",
    tabs: [
      { id: "overview", label: "Appraisal Overview", path: "/erp/hr" },
      { id: "users", label: "Staff Directory", path: "/erp/hr/users" },
      { id: "objectives", label: "Objective Banks", path: "/erp/hr/objectives" },
      { id: "cycle", label: "Appraisal Cycles", path: "/erp/hr/cycle" },
      { id: "reports", label: "Reports & Ranking", path: "/erp/hr/reports" },
      { id: "quests", label: "Team Quests", path: "/erp/hr/quests" },
      { id: "calendar", label: "HR Calendar & Planner", path: "/erp/hr/calendar" },
      { id: "leave", label: "Leave Management", path: "/erp/hr/leave" },
      { id: "shifts", label: "Shift Requests", path: "/erp/hr/shifts" },
      { id: "birthdays", label: "Birthday Management", path: "/erp/hr/birthdays" },
    ],
  },
  {
    key: "workforce",
    label: "Ofia Workforce Manager",
    category: "Enterprise Suite",
    description: "Recruitment pipelines, academy training, work tasks, attendance, competency matrices, client deployment, and service delivery.",
    href: "/erp/admin/workforce",
    iconName: "Network",
    badge: "OS",
    tabs: [
      { id: "command", label: "Command Center", path: "/erp/admin/workforce" },
      { id: "recruitment", label: "Recruitment & Talent", path: "/erp/admin/workforce/recruitment" },
      { id: "people", label: "People & Directory", path: "/erp/admin/workforce/people" },
      { id: "academy", label: "Talent Academy / LMS", path: "/erp/admin/workforce/academy" },
      { id: "tasks", label: "Work & Tasks", path: "/erp/admin/workforce/tasks" },
      { id: "attendance", label: "Time & Attendance", path: "/erp/admin/workforce/attendance" },
      { id: "performance", label: "Performance & Competency", path: "/erp/admin/workforce/performance" },
      { id: "deployment", label: "Workforce Deployment", path: "/erp/admin/workforce/deployment" },
      { id: "service-delivery", label: "Service Delivery", path: "/erp/admin/workforce/service-delivery" },
      { id: "compensation", label: "Compensation & Costing", path: "/erp/admin/workforce/compensation" },
      { id: "reports", label: "Reports & Analytics", path: "/erp/admin/workforce/reports" },
    ],
  },
  {
    key: "strategy",
    label: "Strategy & Operations",
    category: "Enterprise Suite",
    description: "General Manager operational command module: annual missions, departmental execution, monthly checkpoints, field agents, and management intelligence.",
    href: "/erp/strategy",
    iconName: "Target",
    badge: "GM",
    tabs: [
      { id: "overview", label: "Mission Control", path: "/erp/strategy" },
      { id: "inbox", label: "My Operations Inbox", path: "/erp/strategy/inbox" },
      { id: "roadmap", label: "Strategic Roadmap", path: "/erp/strategy/roadmap" },
      { id: "wizard", label: "Mission Setup Wizard", path: "/erp/strategy/roadmap/wizard" },
      { id: "calendar", label: "Mission Calendar", path: "/erp/strategy/calendar" },
      { id: "campaigns", label: "Campaign Operations", path: "/erp/strategy/campaigns" },
      { id: "departments", label: "Department Missions", path: "/erp/strategy/departments" },
      { id: "deliverables", label: "Deliverables & Assignments", path: "/erp/strategy/deliverables" },
      { id: "checkpoints", label: "Monthly Checkpoints", path: "/erp/strategy/checkpoints" },
      { id: "field-ops", label: "Field Operations", path: "/erp/strategy/field-ops" },
      { id: "intelligence", label: "Management Intelligence", path: "/erp/strategy/intelligence" },
      { id: "admin", label: "Administration", path: "/erp/strategy/admin" },
    ],
  },
  {
    key: "users",
    label: "User & Staff Governance",
    category: "Enterprise Suite",
    description: "Corporate staff directory, departmental hierarchies, and mass staff notifications.",
    href: "/erp/admin/users",
    iconName: "UserCheck",
    badge: "Staff",
    tabs: [
      { id: "users", label: "Staff Directory", path: "/erp/admin/users" },
      { id: "departments", label: "Department Hierarchy", path: "/erp/admin/departments" },
      { id: "mass-messaging", label: "Mass Messaging", path: "/erp/admin/users/mass-messaging" },
    ],
  },
  {
    key: "employee",
    label: "Employee Workspace Portal",
    category: "Portals & Team",
    description: "Staff self-service, personal performance reviews, quests, and career profile.",
    href: "/erp/employee",
    iconName: "UserCheck",
    tabs: [
      { id: "overview", label: "My Overview", path: "/erp/employee" },
      { id: "reviews", label: "Performance Reviews", path: "/erp/employee/reviews" },
      { id: "quests", label: "Team Quests", path: "/erp/employee/quests" },
      { id: "profile", label: "My Profile & Growth", path: "/erp/employee/profile" },
    ],
  },
  {
    key: "manager",
    label: "Line Manager Portal",
    category: "Portals & Team",
    description: "Supervisor subordinate review calibrations, scoring validations, and notes.",
    href: "/erp/manager",
    iconName: "Sliders",
    tabs: [
      { id: "overview", label: "Manager Overview", path: "/erp/manager" },
      { id: "reviews", label: "Team Reviews", path: "/erp/manager/reviews" },
      { id: "employee", label: "Self-Service View", path: "/erp/employee" },
    ],
  },
  {
    key: "md",
    label: "Executive Directorate (MD)",
    category: "Portals & Team",
    description: "Enterprise rankings, departmental deep dive, and executive audit.",
    href: "/erp/md",
    iconName: "TrendingUp",
    tabs: [
      { id: "cockpit", label: "Executive Cockpit", path: "/erp/md" },
      { id: "department", label: "Department Details", path: "/erp/md/department/detail" },
      { id: "employee", label: "Self-Service View", path: "/erp/employee" },
    ],
  },
  {
    key: "aec",
    label: "AEC Practice Manager",
    category: "Enterprise Suite",
    description: "Architecture & Engineering consultancy studio manager: RIBA stage gates, drawing register, scale-of-fees, site supervision, IPCs, and compliance.",
    href: "/erp/admin/aec",
    iconName: "Compass",
    badge: "AEC",
    tabs: [
      { id: "aec_projects", label: "Projects & Stage Gates", path: "/erp/admin/aec/projects" },
      { id: "aec_drawings", label: "Drawing Register", path: "/erp/admin/aec/drawings" },
      { id: "aec_fees", label: "Fees & Variations", path: "/erp/admin/aec/fees" },
      { id: "aec_site", label: "Site Supervision", path: "/erp/admin/aec/site" },
      { id: "aec_ipcs", label: "Contractor IPCs", path: "/erp/admin/aec/ipcs" },
      { id: "aec_utilization", label: "Timesheets & P&L", path: "/erp/admin/aec/utilization" },
      { id: "aec_consultants", label: "Sub-Consultants", path: "/erp/admin/aec/consultants" },
      { id: "aec_compliance", label: "Permits & Compliance", path: "/erp/admin/aec/compliance" },
      { id: "aec_client_portal", label: "Client Portal", path: "/erp/client" },
    ],
  },
];

export const DEFAULT_DEPARTMENT_ACCESS: DepartmentAccessItem[] = [
  {
    departmentCode: "DEPT-FIN",
    departmentName: "Finance & Accounts",
    accessiblePages: ["accounting", "shop", "employee"],
    accessibleTabs: {
      accounting: ["overview", "coa", "invoices", "expenses", "trial-balance", "income-statement", "financial-position", "banking", "reconcile", "payroll", "tax", "audit-trail"],
      shop: ["overview", "orders", "inventory", "pos"],
      employee: ["overview", "reviews", "quests", "profile"],
    },
    isEnabled: true,
  },
  {
    departmentCode: "DEPT-FLT",
    departmentName: "Fleet Operations & Maintenance",
    accessiblePages: ["mobility", "dispatch", "employee"],
    accessibleTabs: {
      mobility: ["command", "vehicles", "drivers", "maintenance", "routes", "pricing", "shuttle", "interstate", "on-demand", "rental", "school", "staff"],
      dispatch: ["command", "operator"],
      employee: ["overview", "reviews", "quests", "profile"],
    },
    isEnabled: true,
  },
  {
    departmentCode: "DEPT-IT",
    departmentName: "Systems & IT / ERP",
    accessiblePages: [
      "overview", "ai", "marketplace", "shop", "mobility",
      "dispatch", "crm", "social", "accounting", "hr", "workforce", "strategy", "aec", "users",
      "employee", "manager", "md"
    ],
    accessibleTabs: {},
    isEnabled: true,
  },
  {
    departmentCode: "DEPT-HR",
    departmentName: "Human Resources & Talent",
    accessiblePages: ["hr", "workforce", "users", "manager", "employee"],
    accessibleTabs: {
      hr: ["overview", "users", "objectives", "cycle", "reports", "quests"],
      workforce: ["command", "recruitment", "people", "academy", "tasks", "attendance", "performance", "deployment", "service-delivery", "compensation", "reports"],
      users: ["users", "departments", "mass-messaging"],
      manager: ["overview", "reviews"],
      employee: ["overview", "reviews", "quests", "profile"],
    },
    isEnabled: true,
  },
  {
    departmentCode: "DEPT-MKT",
    departmentName: "Commercial & Growth",
    accessiblePages: ["crm", "social", "ai", "marketplace", "shop", "employee"],
    accessibleTabs: {
      crm: ["command", "lists", "blasts", "marketing", "calls", "leads", "quotations", "pipeline", "contacts"],
      social: ["overview", "accounts", "calendar", "composer", "media", "inbox", "automation", "bio", "roi", "listening", "creators", "advocacy"],
      ai: ["command", "campaigns", "studio", "strategy", "knowledge", "analytics", "team", "telegram"],
      marketplace: ["overview", "shop", "bookings", "leads", "deals", "articles"],
      shop: ["catalog", "referrals"],
      employee: ["overview", "reviews", "quests", "profile"],
    },
    isEnabled: true,
  },
  {
    departmentCode: "DEPT-EXE",
    departmentName: "Executive Directorate",
    accessiblePages: ["overview", "md", "strategy", "accounting", "hr", "workforce", "mobility", "crm", "social", "shop", "manager", "employee"],
    accessibleTabs: {
      overview: ["dashboard"],
      md: ["cockpit", "department"],
      accounting: ["overview", "trial-balance", "income-statement", "financial-position"],
      hr: ["overview", "reports"],
      workforce: ["command", "recruitment", "people", "academy", "tasks", "attendance", "performance", "deployment", "service-delivery", "compensation", "reports"],
      mobility: ["command", "pricing"],
      crm: ["command", "pipeline"],
      social: ["overview", "roi", "listening"],
      shop: ["overview"],
      manager: ["overview", "reviews"],
      employee: ["overview", "reviews", "quests", "profile"],
    },
    isEnabled: true,
  },
  {
    departmentCode: "DEPT-ARC",
    departmentName: "Architecture Studio",
    accessiblePages: ["aec", "manager", "employee"],
    accessibleTabs: {
      aec: ["aec_projects", "aec_drawings", "aec_site", "aec_utilization", "aec_compliance"],
      employee: ["overview", "reviews", "quests", "profile"],
    },
    isEnabled: true,
  },
  {
    departmentCode: "DEPT-ENG",
    departmentName: "Civil / Structural / MEP Engineering",
    accessiblePages: ["aec", "manager", "employee"],
    accessibleTabs: {
      aec: ["aec_projects", "aec_drawings", "aec_site", "aec_utilization", "aec_consultants", "aec_compliance"],
      employee: ["overview", "reviews", "quests", "profile"],
    },
    isEnabled: true,
  },
  {
    departmentCode: "DEPT-QS",
    departmentName: "Quantity Surveying & Costing",
    accessiblePages: ["aec", "accounting", "employee"],
    accessibleTabs: {
      aec: ["aec_projects", "aec_fees", "aec_ipcs", "aec_utilization", "aec_consultants"],
      accounting: ["overview", "invoices", "aged-receivables", "aged-payables"],
      employee: ["overview", "reviews", "quests", "profile"],
    },
    isEnabled: true,
  },
  {
    departmentCode: "DEPT-PM",
    departmentName: "Project Management & Site Supervision",
    accessiblePages: ["aec", "strategy", "manager", "employee"],
    accessibleTabs: {
      aec: ["aec_projects", "aec_drawings", "aec_fees", "aec_site", "aec_ipcs", "aec_utilization", "aec_consultants", "aec_compliance", "aec_client_portal"],
      employee: ["overview", "reviews", "quests", "profile"],
    },
    isEnabled: true,
  },
];
