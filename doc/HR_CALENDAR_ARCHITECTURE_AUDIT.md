# HR Calendar & Employee Management — Architecture Audit (`HR_CALENDAR_ARCHITECTURE_AUDIT.md`)

**Date:** 2026-12-07  
**Scope:** Monorepo-wide audit for the **HR Calendar, Leave Management, Shift Request, and Birthday Management** module in `ofia_erp`.

---

## 1. Existing Applications & Services Involved

| Application / Service | Role in HR Calendar Module | Location |
| :--- | :--- | :--- |
| **`ofia_erp`** (Next.js 16.3.1, Port 3002) | Primary ERP frontend, Next.js API routes (`/api/erp/*`), `DEDICATED` Neon DB resolver (`getTenantSql`), tenant-aware SMTP (`email-service.ts`), Cloudinary uploads (`/api/upload`). | [`ofia_erp/`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp) |
| **`service_erp`** (Go, Port 8084) | Core Go ERP microservice managing `"User"`, `"Department"`, `"ReviewCycle"`, `"Objective"`, `"PerformanceReview"`, `"TenantRolePermission"`, and background ticker workers (`StartScheduledBlastWorker`). Proxied by `ofia_erp/src/app/api/erp/[...path]/route.ts`. | [`service_erp/`](file:///Volumes/ReedBreedCC/ofia_ng/service_erp) |
| **`service_users`** (Go, Port 8081) | Central identity, JWT auth, `Organization` (tenant registry), `WorkspaceMember`, and `Subscription` / `PlanTier` enforcement. | [`service_users/`](file:///Volumes/ReedBreedCC/ofia_ng/service_users) |
| **`ofia_admin`** | Super-admin control plane governing `platform_tenants` (`database_url`, `cloudinary_url`). | [`ofia_admin/`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_admin) |

---

## 2. Audit of Existing Employee Data & HR Tables

### 2.1 Employee Models & Database Tables
1. **`"User"` table** ([`service_erp/handlers/db.go`](file:///Volumes/ReedBreedCC/ofia_ng/service_erp/handlers/db.go#L475-L512), [`ofia_erp/src/app/api/erp/users/route.ts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/api/erp/users/route.ts)):
   - **Existing fields**: `id`, `tenantSlug`, `name`, `email`, `role`, `department`, `avatar`, `managerName`, `managerId`, `ratingTrend`, `designation`, `gradeLevel`, `employmentDate` (commencement date), `company`, `location`, `password`, `assignedPages`.
   - **Missing fields**: `date_of_birth` / `birthday`, `birthday_status` / verification metadata, `probation_end_date`, `contract_end_date`, `notification_preferences`.
2. **`workforce_people` table** ([`ofia_erp/src/app/api/erp/workforce/route.ts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/api/erp/workforce/route.ts#L150-L173)):
   - **Existing fields**: `id`, `tenant_slug`, `tenant_id`, `name`, `email`, `phone`, `role`, `designation`, `department`, `cohort`, `status`, `location`, `join_date`, `current_client`, `manager_name`, `competency_score`, `skills`, `active_tasks_count`, `attendance_rate`, `avatar`.
   - **Missing fields**: `date_of_birth`, `birthday_status`.
3. **Frontend Employee Profile & HR Directory**:
   - [`ofia_erp/src/app/erp/employee/profile/page.tsx`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/employee/profile/page.tsx): Displays reviews, avatar modal, and basic info; no birthday submission/display UI.
   - [`ofia_erp/src/app/erp/hr/users/page.tsx`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/hr/users/page.tsx): Staff directory & role/department management; no DOB/birthday field.

### 2.2 Existing Leave & Shift Capabilities
1. **Leave Management (Partial in WorkforceOS)**:
   - `workforce_leave_requests` table already exists in [`ofia_erp/src/app/api/erp/workforce/route.ts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/api/erp/workforce/route.ts#L259-L276) (`id`, `tenant_slug`, `person_name`, `department`, `leave_type`, `start_date`, `end_date`, `days_count`, `reason`, `status`).
   - UI exists as a tab in [`ofia_erp/src/app/erp/admin/workforce/attendance/page.tsx`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/admin/workforce/attendance/page.tsx).
   - **Gaps**: No leave entitlements/balances table, no configurable leave types/policies, no document attachment column, no availability intelligence (monthly departmental quota vs. concurrent absence limit vs. minimum staffing % vs. restricted periods), no multi-stage `Employee → Line Manager → HR → MD` approval chain/history, and no restricted leave calendar.
2. **Shift Management (UI Stub Only)**:
   - `ofia_erp/src/app/erp/admin/workforce/attendance/page.tsx` renders static shift cards (`Morning Operations Shift`, etc.). **No backend shift schedule or shift request/swap tables exist.**

---

## 3. Existing Reusable Infrastructure

| Capability | Existing Implementation | Reuse Strategy |
| :--- | :--- | :--- |
| **Tenant DB Resolution** | [`getTenantSql(tenantSlug)`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/lib/tenant-db-resolver.ts) (`DEDICATED` Neon Postgres) | Use for all new HR Calendar, Leave, Shift, and Birthday tables/queries. |
| **RBAC & Edge Gating** | [`access-control.ts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/lib/access-control.ts), [`department-access-constants.ts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/lib/department-access-constants.ts), [`middleware.ts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/middleware.ts) | Add HR Calendar / Leave / Shift / Birthday tabs & routes to `ERP_PAGE_CATALOG` and enforce role checks in backend API handlers. |
| **Tenant-Aware Email** | [`email-service.ts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/lib/email-service.ts) (`tenant_smtp_settings`, `tenant_sender_profiles`) | Reuse for birthday emails, leave/shift approval alerts, and event reminders. |
| **Notifications & Audit Logs** | `workforce_notifications` & `workforce_audit_logs` in `workforce/route.ts` | Extend/reuse for in-app + email notification delivery history and sensitive HR audit trails. |
| **Document Uploads** | [`/api/upload`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/api/upload/route.ts) (tenant-scoped Cloudinary) | Reuse for leave supporting documents. |
| **Scheduled Jobs** | Cron endpoints (`/api/erp/mass-email/cron`) & Go ticker (`StartScheduledBlastWorker`) | Add `/api/erp/hr-calendar/cron` for scheduled birthday & event reminders with idempotency. |

---

## 4. Missing Functionality & Proposed Implementation Locations

1. **Database Migrations (`"User"` + new HR Calendar tables)**:
   - Extend `"User"` (and `workforce_people` where applicable) with `date_of_birth DATE`, `birthday_status VARCHAR(32)`, `birthday_verified_by`, `birthday_verified_at`.
   - New tenant-scoped tables (all with `tenant_slug`, `tenant_id`, and `LOWER(tenant_slug)` indexes):
     - `hr_calendar_events` (events, categories, recurrence, visibility, reminders, annual planner status/template year)
     - `hr_leave_policies`, `hr_leave_balances`, `hr_leave_approvals` (extending `workforce_leave_requests` or unified `hr_leave_requests` linked to `workforce_leave_requests`)
     - `hr_shift_assignments`, `hr_shift_requests` (shift change & swap requests + approval workflow)
     - `hr_birthday_change_logs`, `hr_birthday_templates`, `hr_notification_logs`
2. **Backend API Routes (`ofia_erp/src/app/api/erp/hr-calendar/*`)**:
   - Events & Annual Planner (`/events`, `/planner`)
   - Leave Management & Policies (`/leave`, `/leave/policies`, `/leave/balances`, `/leave/approve`)
   - Shift Requests (`/shifts`, `/shifts/requests`, `/shifts/approve`)
   - Birthdays & Verification (`/birthdays`, `/birthdays/verify`, `/birthdays/template`)
   - Cron / Reminder Dispatcher (`/cron`)
3. **Frontend Screens (`ofia_erp/src/app/erp/`)**:
   - HR Admin: `/erp/hr/calendar`, `/erp/hr/leave`, `/erp/hr/shifts`, `/erp/hr/birthdays`
   - Employee: `/erp/employee/calendar`, `/erp/employee/leave`, `/erp/employee/shifts`, plus birthday submission in `/erp/employee/profile`
   - Manager & MD: Approval views integrated into `/erp/manager` and `/erp/md` (and `/erp/hr/leave`)

---

## 5. Migration Risks & Mitigations

- **Timezone Drift on Birthdays**: Store `date_of_birth` as `DATE` (not `TIMESTAMPTZ`) and compare `EXTRACT(MONTH/DAY)` against the tenant's configured timezone/date string (`YYYY-MM-DD`) so birthdays never shift by +/-1 day.
- **Duplicate Birthday Emails**: Enforce a unique delivery key `(LOWER(tenant_slug), user_id, notification_year, notification_type)` in `hr_notification_logs`.
- **Cross-Tenant Leakage**: Every API route must require and validate `tenantSlug`, resolve `getTenantSql(tenantSlug)`, and verify that referenced `employeeId` / `department` belong to the same `tenantSlug`.
