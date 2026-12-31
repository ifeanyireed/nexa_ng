# Ofia Platform — Interactive Frontend & Mobile Test Report (Phase 4)

**Last Updated:** 2026-12-28  
**Target Environment:** Local / Staging (`dev` branch)  
**Status:** `NOT STARTED` — `FT-001`–`FT-017` pending interactive verification

---

## Summary Matrix

| Test ID | Application | Feature | Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `FT-001` | `ofia_admin` | Super-Admin Auth, Tenant Dedicated DB Provisioning & 51 Sub-Module Toggles | `PENDING` | Verify `platform_tenants` DB test/bootstrap, `erp_modules` [13], `shop`/`mobility`/`social`/`voice`/`aec` sub-module toggles, `/fleet`, `/support` |
| `FT-002` | `ofia_erp` | Auth, 24h JWT Expiry, `assignedPages` Gating & `/tenant/*` Settings | `PENDING` | Verify `service_users` JWT expiry (`?expired=1`), role home routing, and `/tenant/{billing,byok,payments,settings,team,usage}` |
| `FT-003` | `ofia_erp` | Shop 7 Sub-Modules, Verticalized `/shop/[vertical]/*`, Escrow & Refunds | `PENDING` | Verify SKU creation, `nexa_tenant_vertical` `307` redirect, POS checkout, IMS transfers, referrals, escrow release & `/api/erp/buyer-refunds` |
| `FT-004` | `ofia_erp` | Multi-Company Accounting (5 Groups), Signatories & FIRS 7.5% VAT | `PENDING` | Verify `/erp/accountant/accounting/companies`, AR/AP separation (`accounts_payable` vs `accounts_receivable`), banking, period close & 7.5% VAT |
| `FT-005` | `ofia_erp` | HR, Quests, Awards, WorkforceOS (`MF-01`/`MF-02`), CRM & Scheduled Blasts | `PENDING` | Verify HR appraisals/calendar, WorkforceOS `/erp/admin/workforce/*`, `sales_closer` vs `marketer` CRM scopes & scheduled blasts |
| `FT-006` | `ofia_erp` | Strategy & Operations 11-Stage Mission Wizard & 6 Command Groups | `PENDING` | Verify `/erp/strategy/*` wizard, 4-value deliverable separation, checkpoints, field-ops & GM/MD/Manager/Employee roll-ups |
| `FT-007` | `ofia_erp` | Social Media Manager (15 Sub-Modules, Multi-Brand, `/bio/[tenantSlug]`, Advocacy) | `PENDING` | Verify `/erp/admin/social/*` 4-step wizard, `maxBrands`, stock-zero auto-pause, DM-to-order, inbox → CRM, ROAS, `/erp/employee/advocacy` |
| `FT-008` | `ofia_erp` | Ofia Voice AI (8 Sub-Modules, Voicebip-Only, 15 ERP Tools, `/voice-demo/[vertical]`) | `PENDING` | Verify `/erp/admin/ai/*` 4-step wizard across 6 enterprise verticals, KB sync, Voicebip DIDs, DNC/clinical guardrails & metering |
| `FT-009` | `ofia_storefront`, `ofia_compass`, `ofia_landing` | Subdomain/Custom Domain Routing, Shared Core, Checkout & Discovery | `PENDING` | Verify `<slug>.localhost:3005`, `?tenant=` `307` redirect, `/templates` 404 on tenant subdomains, cart/checkout/escrow, `/unprovisioned`, Compass |
| `FT-010` | `mobile_storefront_customer`, `mobile_storefront_vendor`, `mobile_dispatch_rider`, `mobile_mobility_go`, `mobile_mobility_driver` | Flutter Mobile Parity & Pre-Release Mock/Stub Audit | `PENDING` | Verify `mobile_dispatch_rider` live sync (`service_logistics:8085`) and track resolution of `BUG-001` (`mobile_storefront_vendor` stub) & `BUG-002..004` (mock/Unsplash) |
| `FT-011` | `ofia_erp` | 15-Role RBAC & Negative Access Probes | `PENDING` | Test every `RoleKey` (`admin`, `md`, `general_manager`, `hr`, `accountant`, `accounts_payable`, `accounts_receivable`, `marketer`, `sales_closer`, `manager`, `employee`, `cashier`, `inventory_officer`, `dispatcher`, `client`) + forbidden URL redirects |
| `FT-012` | `ofia_erp` | Marketplace Manager, Role Portals & Public Portals | `PENDING` | Verify `/erp/admin/marketplace/*`, `/erp/{md,manager,employee,client}`, `/careers/*`, `/awards/[tenantSlug]/[year]`, `/quests/[slug]` |
| `FT-013` | `ofia_storefront` | All 11 Storefront Verticals Interactive Flows | `PENDING` | Verify Test Drive (`cars`), Catering (`food`), Tailoring (`fashion`), Rx Upload (`pharmacy`), kVA Calc (`hardware`), Viewing (`property`), Compare/Repairs (`gadgets`), Salon (`beauty`), Delivery (`home-living`), Custom (`retail`), Waybill (`dispatch`) |
| `FT-014` | `mobile_dispatch_rider`, `ofia_erp`, `ofia_storefront` | Live Rider Dispatch, GPS Telemetry & OTP POD Sync | `PENDING` | Assign job in `/erp/admin/dispatch` → accept in `mobile_dispatch_rider` → verify 10s/30s `/rider/telemetry` → confirm OTP delivery → verify `/order-tracking` |
| `FT-015` | `mobile_mobility_go`, `mobile_mobility_driver`, `ofia_erp` | Mobility 6-Service Sync (`shuttle`, `interstate`, `on_demand`, `rental`, `school`, `staff`) | `PENDING` | Verify `/erp/admin/mobility/services/*` & `/maintenance` compliance sync with `mobile_mobility_go` booking & `mobile_mobility_driver` QR manifest check-in |
| `FT-016` | `ofia_erp` | Ofia AEC Practice Manager (9 Sub-Modules, QR Verify, IPCs, VAT/WHT Sync & Collaborator Portal) | `PENDING` | Verify `/erp/admin/aec/*`, `/erp/employee/aec`, `/erp/client` AEC approvals, `/aec/verify/[qrToken]` (`AFC` vs `SUPERSEDED`), `/aec/collaborate/[token]`, RIBA stage gates, `409` invoice lock & IPC QS gate |
| `FT-017` | `ofia_landing`, `service_users` | Agency Services (`/agency`) & Calendly-Style Demo Booking (`/book`) | `PENDING` | Verify `/agency` Sprint/Retainer packages deep-link into `/book?session=agency-consultation`, cross-timezone WAT slot picker, `409` slot conflict handling, `sales@ofia.ng` SMTP + RFC 5545 `.ics` invite & Google/Outlook/Office365/Apple/Yahoo links |
