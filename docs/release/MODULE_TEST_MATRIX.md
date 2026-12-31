# Ofia Platform — Module & Task Progress Tracker

**Last Updated:** 2026-12-28  
**Scope:** All 15 Ofia surfaces (5 Next.js web apps, 5 Go microservices, 5 Flutter mobile apps), 15 ERP `RoleKey` roles, 51 sub-module toggles, and 11 storefront verticals.  
**Status Legend:** `PASSED` | `FAILED` | `BLOCKED` | `PENDING`

---

## 1. `ofia_admin` (Control Plane)

| Task ID | Module / Area | Routes | Performable Tasks to Verify | Status |
| :--- | :--- | :--- | :--- | :--- |
| `OA-01` | Auth, `platform_tenants` & Dedicated DB Bootstrap | `/`, `/tenants`, `/onboarding`, `/api/admin/tenants/test-db`, `/api/admin/tenants/provision-db` | Sign in as Super Admin (`verifySuperAdminJWT`); test Neon DB connection; bootstrap dedicated tenant schema with `LOWER(tenant_slug)` indexes | `PENDING` |
| `OA-02` | Sub-Module Toggles & Custom Domain Routing | `/tenants`, `/api/organizations/[orgId]/rbac` | Toggle `erp_modules` [13], `shop_sub_modules` [7], `mobility_sub_modules` [12], `social_sub_modules` [15], `voice_sub_modules` [8], `aec_sub_modules` [9]; configure custom domain & `invalidateTenantDbCache` | `PENDING` |
| `OA-03` | Fleet & Support Consoles | `/fleet`, `/support` | Provision transport fleet tenant in `/fleet`; review platform support tickets & tenant diagnostics | `PENDING` |

---

## 2. `ofia_erp` (Enterprise ERP Cockpit — `:3002`)

| Task ID | Module / Area | Routes | Performable Tasks to Verify | Status |
| :--- | :--- | :--- | :--- | :--- |
| `OE-01` | Auth, 15-Role RBAC & Tenant Settings | `/login`, `/erp/admin`, `/tenant/*` | Verify 24h `service_users` JWT expiry, `ofia_erp/src/middleware.ts` gating across all 15 `RoleKey` roles + `assignedPages`, and `/tenant/{billing,byok,payments,settings,team,usage}` | `PENDING` |
| `OE-02` | Shop, POS, IMS & Escrow/Wallet | `/erp/admin/shop/*`, `/api/erp/escrow`, `/api/erp/wallet`, `/api/erp/buyer-refunds` | Manage SKU inventory (`UNIQUE(tenant_slug, sku)`), process POS sale, verify atomic stock decrement, escrow release & refunds | `PENDING` |
| `OE-03` | Multi-Company Accounting & FIRS 7.5% VAT | `/erp/accountant/*` (Overview, Billing AR, Expense AP, Core/Multi-Company, Budget, Payroll/Tax, Reporting) | Switch subsidiaries in `/accounting/companies`, issue AR quotes/invoices/receipts, execute AP payments (`accounts_payable` vs `accounts_receivable` separation), post balanced journals, close period, verify FIRS 7.5% VAT & audit trail | `PENDING` |
| `OE-04` | HR, Quests, Awards & WorkforceOS (`MF-01` / `MF-02`) | `/erp/hr/*`, `/erp/admin/workforce/*`, `/erp/client` | Verify HR appraisals, leave/shifts, Team Quests, Awards voting, MF-01 hiring/LMS/SHA-256 cert, and MF-02 client deployment/timesheet sign-off | `PENDING` |
| `OE-05` | CRM, Sales Closer, Marketer & Email Blasts | `/erp/admin/crm/*`, `/erp/marketer/*`, `/erp/admin/crm/sales_closer` | Manage leads, pipeline stages, `sales_closer` scoped workspace (blocked from `lists`/`marketing`), `marketer` portal, and scheduled email blasts (`service_erp` worker) | `PENDING` |
| `OE-06` | Strategy & Operations (6 Groups + 11-Stage Wizard) | `/erp/strategy/*`, `/erp/md/strategy`, `/erp/manager/strategy`, `/erp/employee/strategy` | Complete 11-stage mission wizard as GM; verify inbox, roadmap, calendar, campaigns, departments, deliverables, checkpoints, field-ops, intelligence & 4-value separation | `PENDING` |
| `OE-07` | Social Media Manager (15 Sub-Modules + Multi-Brand) | `/erp/admin/social/*`, `/erp/employee/advocacy`, `/bio/[tenantSlug]`, `/api/advocacy/[tenantSlug]/[code]` | Complete 4-step wizard & `maxBrands` limits (1/1/2/5/25); test all 15 `social_sub_modules` (OAuth vault, Redis NX calendar, catalog sync stock-zero auto-pause, inbox → CRM, DM-to-order, AI studio, media, approvals, strategy sync, AP/ROAS ROI, listening, analytics PDF, creators, bio open-redirect check, advocacy) | `PENDING` |
| `OE-08` | Ofia Voice AI (8 Sub-Modules, Voicebip-Only, 6 Verticals) | `/erp/admin/ai/{agents,wizard,knowledge,workflows,telephony,campaigns,calls,analytics,settings}`, `/voice-demo/[vertical]`, `/api/webhooks/voice/voicebip` | Complete 4-step wizard across 6 enterprise verticals (strictly zero school/education); test all 8 `voice_sub_modules`, KB sync, 15 live ERP tools (incl. AEC), Voicebip-only DIDs, DNC (`403`), minute cap (`402`), clinical/hospitality guardrails & PDF export | `PENDING` |
| `OE-09` | Mobility Core & Independent Dispatch | `/erp/admin/mobility`, `/erp/admin/dispatch`, `/erp/ops/dispatch` | Verify Fleet Command (`ops`), vehicles, drivers, routes, pricing engine (`finance`) & independent dispatch waybill assignment to `mobile_dispatch_rider` | `PENDING` |
| `OE-10` | Executive Command & User/Staff Governance | `/erp/admin`, `/erp/admin/components`, `/erp/admin/users`, `/erp/admin/users/departments`, `/erp/admin/users/mass-messaging` | Verify Admin Command Center KPIs, 15-role staff invites, `assignedPages` assignment, departmental hierarchy & mass messaging | `PENDING` |
| `OE-11` | Ofia Marketplace Manager | `/erp/admin/marketplace/{,shop,bookings,leads,deals,articles,articles/new,availability,messages,analytics,profile,wallet,settings}` | Publish deals/articles, manage booking availability, reply in `/messages`, inspect `/wallet` & sync with `ofia_compass` & `service_marketplace` | `PENDING` |
| `OE-12` | Dedicated Role Portals & 15-Role Negative RBAC | `/erp/employee/*`, `/erp/manager/*`, `/erp/md/*`, `/erp/client` | Verify each of 15 `RoleKey` roles lands on canonical home and fails closed (redirect/`403`) on unauthorized routes, including `client` isolation on `/erp/client` | `PENDING` |
| `OE-13` | Public ERP & Candidate Portals | `/careers/*`, `/awards/[tenantSlug]/[year]`, `/quests/[slug]`, `/quests/[slug]/scoreboard`, `/crm/unsubscribe` | Verify job application, token interview/offer/onboarding, cert hash verification, public awards voting, quest scoreboard & email unsubscribe suppression | `PENDING` |
| `OE-14` | Shop 7 Sub-Modules & Verticalized Route Sync | `/erp/admin/shop/{catalog,services,orders,store,pos,inventory,referrals}` & `/erp/admin/shop/[vertical]/*` | Verify all 7 `shop_sub_modules`, `nexa_tenant_vertical` `307` middleware redirect, `cashier` vs `inventory_officer` isolation & `ofia_storefront` sync | `PENDING` |
| `OE-15` | Mobility 6 Service Sub-Modules & Compliance Hub | `/erp/admin/mobility/maintenance`, `/erp/admin/mobility/services/{shuttle,interstate,on-demand,rental,school,staff}` | Verify inspection/statutory papers compliance warnings in `maintenance` and all 6 transport service configurations synced with `mobile_mobility_go` & `mobile_mobility_driver` | `PENDING` |
| `OE-16` | Ofia AEC Practice Manager — Core Studio, RIBA Stage Gates, Fees/VAT/WHT & Project P&L | `/erp/admin/aec`, `/erp/admin/aec/{projects,projects/[id],fees,utilization}`, `/erp/employee/aec` | Verify CRM deal-to-project conversion, RIBA 0–7 stage gates, ARCON/COREN/NIQS scale of fees, Variation Orders, Redis-locked idempotent AR invoice sync (`409` on duplicate) with FIRS 7.5% VAT + WHT, staff timesheets, reimbursable expenses & Project P&L | `PENDING` |
| `OE-17` | Ofia AEC Practice Manager — Drawings/QR, Site Ops, IPCs, Sub-Consultants, Compliance & External Portals | `/erp/admin/aec/{drawings,site,ipcs,consultants,compliance}`, `/erp/client`, `/aec/verify/[qrToken]`, `/aec/collaborate/[token]` | Verify drawing revision supersede & QR `AFC`/`SUPERSEDED` check, numbered PDF transmittals, site reports/RFIs/submittals/AI-EI/snags, sequential IPC certification (`qs_verified` gate), deliverable-gated sub-consultant AP bills, LASPPPA/ARCON/COREN/PII compliance, `/erp/client` approvals & hashed collaborator token expiry/revocation | `PENDING` |

---

## 3. `ofia_storefront`, `ofia_compass` & `ofia_landing`

| Task ID | Module / Area | Routes | Performable Tasks to Verify | Status |
| :--- | :--- | :--- | :--- | :--- |
| `OS-01` | Storefront Core Routing & Subdomain Isolation | `/`, `/search`, `/info`, `/templates`, `/unprovisioned` | Resolve `<slug>.localhost:3005` / `<slug>.ofia.ng` / custom domain; verify `?tenant=` `307` redirect, `/templates` 404 on tenant subdomains, `/unprovisioned` fallback & 400 on missing tenant | `PENDING` |
| `OS-02` | Customer Account, Checkout (BYOK/Escrow) & Tracking | `/account`, `/checkout`, `/order-confirmed`, `/order-tracking` | Verify customer login/orders, Paystack/Nomba sandbox checkout (BYOK/Managed/Escrow), server-side price validation & live order/dispatch tracking | `PENDING` |
| `OS-03` | Vertical: Cars & Automotive (`cars`) | `/cars`, `/cars/listings`, `/cars/listing/[id]`, `/cars/inspection`, `/cars/book-test-drive/[id]` | Verify VIN/spec filters, pre-purchase inspection form, test-drive slot booking & sync to `ofia_erp` `/erp/admin/shop/cars/*` & CRM | `PENDING` |
| `OS-04` | Vertical: Food & Groceries (`food`) | `/food`, `/food/menu`, `/food/item/[id]`, `/food/custom-order` | Verify menu portions/add-ons, catering custom order form, out-of-stock block & sync to `ofia_erp` `/erp/admin/shop/food/*` & Dispatch | `PENDING` |
| `OS-05` | Vertical: Fashion & Apparel (`fashion`) | `/fashion`, `/fashion/catalog`, `/fashion/product/[id]`, `/fashion/lookbook`, `/fashion/custom-tailoring` | Verify seasonal lookbook, size/color matrix, bespoke tailoring measurements & sync to `ofia_erp` `/erp/admin/shop/fashion/*` & Social Catalog Sync | `PENDING` |
| `OS-06` | Vertical: Health & Pharmacy (`pharmacy`) | `/pharmacy`, `/pharmacy/catalog`, `/pharmacy/product/[id]`, `/pharmacy/prescription`, `/pharmacy/consultation` | Verify dosage display, Cloudinary Rx prescription upload validation, pharmacist consultation booking & sync to `ofia_erp` `/erp/admin/shop/pharmacy/*` | `PENDING` |
| `OS-07` | Vertical: Hardware, Energy & Industrial (`hardware`) | `/hardware`, `/hardware/catalog`, `/hardware/product/[id]`, `/hardware/calculator`, `/hardware/services` | Verify solar kVA/watt sizing calculator, installation contractor RFQ & sync to `ofia_erp` `/erp/admin/shop/hardware/*` & CRM quotes | `PENDING` |
| `OS-08` | Vertical: Property Rentals (`property`) | `/property`, `/property/listings`, `/property/listing/[id]`, `/property/schedule-viewing/[id]` | Verify property filters, amenities/lease terms, viewing scheduler (reject past dates) & sync to `ofia_erp` `/erp/admin/shop/property/*` & CRM | `PENDING` |
| `OS-09` | Vertical: Gadgets & Tech (`gadgets`) | `/gadgets`, `/gadgets/catalog`, `/gadgets/product/[id]`, `/gadgets/compare`, `/gadgets/repairs` | Verify device spec comparison (`/gadgets/compare`), repair diagnostics intake (`/gadgets/repairs`) & sync to `ofia_erp` `/erp/admin/shop/gadgets/*` | `PENDING` |
| `OS-10` | Vertical: Beauty & Personal Care (`beauty`) | `/beauty`, `/beauty/products`, `/beauty/product/[id]`, `/beauty/services`, `/beauty/book-appointment` | Verify beauty catalog, service menu, stylist time-slot conflict check & sync to `ofia_erp` `/erp/admin/shop/beauty/*` | `PENDING` |
| `OS-11` | Vertical: Home & Living (`home-living`) | `/home-living`, `/home-living/catalog`, `/home-living/product/[id]`, `/home-living/delivery-options`, `/home-living/services` | Verify furniture dimensions/materials, heavy-item delivery zone/assembly fee calculation & sync to `ofia_erp` `/erp/admin/shop/home-living/*` | `PENDING` |
| `OS-12` | Vertical: General Retail & Specialty (`retail`) | `/retail`, `/retail/catalog`, `/retail/product/[id]`, `/retail/customization` | Verify multi-department catalog, custom bundle/engraving configuration, referral redemption & sync to `ofia_erp` `/erp/admin/shop/retail/*` | `PENDING` |
| `OS-13` | Vertical: Courier & Fleet Dispatch (`dispatch`) | `/dispatch`, `/dispatch/confirmed` | Verify pickup/dropoff rate quote, waybill generation (`/dispatch/confirmed`) & live sync to `ofia_erp` Dispatch, `service_logistics` & `mobile_dispatch_rider` | `PENDING` |
| `OC-01` | Ofia Compass Discovery Portal | `/` | Browse hyper-local businesses & verified services; filter and search marketplace listings | `PENDING` |
| `OL-01` | Ofia Landing & Onboarding | `/`, `/products`, `/pricing`, `/onboarding`, `/waitlist`, `/blog` | Verify marketing pages, zero Unsplash assets, and tenant/vertical onboarding entrypoints | `PENDING` |
| `OL-02` | Ofia Landing — Agency Services & Demo Scheduler | `/agency`, `/book`, `/api/book`, `/api/book/availability`, `/api/book/ics` | Verify `/agency` packages deep-link into `/book?session=agency-consultation`; test all 4 session types, WAT cross-timezone slot picker, `409` overlap conflict guard, `sales@ofia.ng` + lead SMTP/`.ics` invite delivery & Google/Outlook/Microsoft 365/Apple/Yahoo calendar links | `PENDING` |

---

## 4. Go Microservices (`service_*`)

| Task ID | Module / Area | Routes | Performable Tasks to Verify | Status |
| :--- | :--- | :--- | :--- | :--- |
| `GS-01` | `service_users` (`:8081`) | `/health`, `/api/v1/auth/*`, `/api/v1/organizations/*`, `/api/v1/demo-bookings` | Verify `go test ./...`, JWT issuance/parity, `Organization`/`WorkspaceMember`, `SubscriptionHelper` tier quotas, and `DemoBooking` CRUD + overlap guard | `PENDING` |
| `GS-02` | `service_ai` (`:8082`) | `/health`, `/api/v1/ai/*` | Verify `go build ./...`, autonomous AI GTM agents, model gateway, lead intelligence & voice integration | `PENDING` |
| `GS-03` | `service_marketplace` (`:8083`) | `/health`, `/api/v1/marketplace/*` | Verify `go build ./...`, service discovery, bookings, and live messaging endpoints | `PENDING` |
| `GS-04` | `service_erp` (`:8084`) | `/healthz`, `/api/v1/erp/*` | Verify `go build ./...`, `"User"`/`"Department"`, appraisals, quests, `StartScheduledBlastWorker`, accounting tables | `PENDING` |
| `GS-05` | `service_logistics` (`:8085`) | `/healthz`, `/api/v1/logistics/*` | Verify `go test ./...` (incl. Redis isolation), waybill generation, dispatch routing & courier coordination | `PENDING` |

---

## 5. Flutter Mobile Apps (`mobile_*`)

| Task ID | Module / Area | Routes | Performable Tasks to Verify | Status |
| :--- | :--- | :--- | :--- | :--- |
| `MB-01` | `mobile_storefront_customer` (UI Built — Mock Data Flag) | `flutter analyze`, `flutter test`, 14 Customer Screens | Wire live tenant APIs replacing `commerce_data.dart`/`mock_data.dart` & Unsplash URLs; verify sync with `ofia_storefront` (11 verticals), `ofia_compass`, `ofia_erp` Shop/Dispatch & `mobile_dispatch_rider` | `PENDING` |
| `MB-02` | `mobile_storefront_vendor` (Unimplemented Stub — P0 Blocker) | `lib/main.dart` (Counter Stub), Vendor Flows | **BLOCKED (BUG-001)**: Implement merchant screens & live sync with `ofia_erp` Shop (`catalog`, `inventory`, `orders`, `pos`, `services`), Marketplace & `ofia_storefront` | `BLOCKED` |
| `MB-03` | `mobile_dispatch_rider` (Live Wired to `service_logistics:8085`) | `flutter analyze`, `flutter test`, 13 Rider Screens + 13 APIs | Verify `service_logistics` `/rider/*` auth, job offers/accept/pickup/deliver OTP POD, 10s/30s GPS telemetry, payout methods & sync with `ofia_erp` Dispatch & Storefront `/order-tracking` | `PENDING` |
| `MB-04` | `mobile_mobility_go` (UI Built — 24 Screens, Mock Data Flag) | `flutter analyze`, `flutter test`, 6 Mobility Services + 10 Profile Screens | Wire dynamic tenant branding/tariffs replacing `transport_mock_data.dart` & `plus.unsplash.com`; verify 1:1 sync with `ofia_erp` Mobility (`shuttle`, `interstate`, `on_demand`, `rental`, `school`, `staff`, `routes`, `finance`) & `mobile_mobility_driver` | `PENDING` |
| `MB-05` | `mobile_mobility_driver` (UI Built — 14 Screens, Mock Data Flag) | `flutter analyze`, `flutter test`, Driver Manifest & Telemetry | Wire live driver auth, `/maintenance` compliance lockouts & QR manifest check-in replacing `mock_data.dart`; verify sync with `ofia_erp` Mobility & `mobile_mobility_go` | `PENDING` |
| `MB-06` | Cross-App Mobile ↔ Web ↔ Microservice Sync | 6 Bidirectional E2E Mobile Sync Loops | Verify Commerce order loop, Independent dispatch & rider telemetry loop, Mobility shuttle/interstate QR manifest loop, On-demand/charter pricing loop, White-label tenant switch & Rider/Driver AP payout sync | `PENDING` |
