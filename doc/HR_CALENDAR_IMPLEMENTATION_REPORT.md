# HR Calendar & Employee Management — Implementation Report

**Date:** 2026-12-07  
**Target Branch:** `dev`  
**Architecture:** Strict `DEDICATED` Neon PostgreSQL per tenant (`getTenantSql`)

---

## 1. Original Architecture Discovered & Reused
- **Database**: `DEDICATED` Neon PostgreSQL per tenant resolved via `getTenantSql(tenantSlug)` in [`ofia_erp/src/lib/tenant-db-resolver.ts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/lib/tenant-db-resolver.ts).
- **Employee Model**: `"User"` table (`service_erp/handlers/db.go`) had `employmentDate`, `department`, `managerId`, `managerName`, `assignedPages` — **missing** `date_of_birth` / birthday fields.
- **Email & Audit**: Reused `getTenantSmtpSettings`, `createNodemailerTransporter`, `getPlatformAuthSmtp` (`email-service.ts`), `/api/upload` (Cloudinary), and `workforce_audit_logs`.

## 2. Database Changes & Migrations
Implemented idempotently in [`ofia_erp/src/lib/hr-calendar-db.ts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/lib/hr-calendar-db.ts) (`ensureHrCalendarTables`):
- Extended `"User"` with `date_of_birth DATE`, `birthday_status VARCHAR(32)`, `birthday_verified_by`, `birthday_verified_at`.
- Created tenant-scoped tables with `LOWER(tenant_slug)` indexes:
  - `hr_calendar_events`
  - `hr_leave_policies` (distinguishes `monthly_dept_quota` vs `concurrent_absence_limit`, `min_staffing_percent`, `restricted_periods`, `restricted_employee_ids`)
  - `hr_leave_balances`, `hr_leave_requests`, `hr_leave_approvals`
  - `hr_shift_definitions`, `hr_shift_assignments`, `hr_shift_requests`
  - `hr_birthday_change_logs`, `hr_birthday_templates`
  - `hr_notification_logs` (with `UNIQUE (tenant_slug, dedup_key)`)

## 3. Backend API Endpoints Implemented
- [`/api/erp/hr-calendar/events`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/api/erp/hr-calendar/events/route.ts) (`GET`, `POST`, `PATCH`, `DELETE`, `clone_year`, `publish_year`)
- [`/api/erp/hr-calendar/leave`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/api/erp/hr-calendar/leave/route.ts) (`GET`, `POST` with availability intelligence, `PATCH` sequential `line_manager -> hr -> md` + `cancel`)
- [`/api/erp/hr-calendar/leave/policies`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/api/erp/hr-calendar/leave/policies/route.ts) (`GET`, `POST`)
- [`/api/erp/hr-calendar/shifts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/api/erp/hr-calendar/shifts/route.ts) (`GET`, `POST` assign/request change/swap, `PATCH` approve/reject/withdraw)
- [`/api/erp/hr-calendar/birthdays`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/api/erp/hr-calendar/birthdays/route.ts) (`GET` self-restricted for employees, `POST` submit/template, `PATCH` verify)
- [`/api/erp/hr-calendar/cron`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/api/erp/hr-calendar/cron/route.ts) (`GET`/`POST` scheduled birthday & event reminder dispatcher with `dryRun` & `testDate`)

## 4. Frontend Screens Created / Modified
- **HR Admin**: [`/erp/hr/calendar`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/hr/calendar/page.tsx), [`/erp/hr/leave`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/hr/leave/page.tsx), [`/erp/hr/shifts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/hr/shifts/page.tsx), [`/erp/hr/birthdays`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/hr/birthdays/page.tsx)
- **Employee**: [`/erp/employee/calendar`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/employee/calendar/page.tsx), [`/erp/employee/leave`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/employee/leave/page.tsx), [`/erp/employee/shifts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/employee/shifts/page.tsx), plus [`EmployeeBirthdayCard`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/components/erp/EmployeeBirthdayCard.tsx) in `/erp/employee/profile`
- **Manager & MD**: [`/erp/manager/leave`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/manager/leave/page.tsx), [`/erp/md/leave`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/md/leave/page.tsx)
- **Navigation**: Updated [`ErpAdminShell.tsx`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/components/erp/ErpAdminShell.tsx) and [`department-access-constants.ts`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/lib/department-access-constants.ts)

## 5. Verification Status
- **Implemented & Verified Locally (`tsc --noEmit` + `curl` against `localhost:3002`)**:
  - Zero TypeScript errors in all new/modified HR Calendar files (`src/lib/redis.ts` has 2 pre-existing `@upstash/redis` missing-package errors).
  - Missing tenant guard returns `400`.
  - Employee event creation returns `403`; HR create (`201`) -> Employee read (`200`) -> HR delete (`200`).
  - Leave submission (`201`) -> out-of-sequence MD approval rejected (`409`) -> sequential `line_manager` -> `hr` -> `md` (`approved`).
  - Shift request (`201`) -> employee approval rejected (`403`) -> manager approval (`approved`, assignment updated).
  - Invalid future birthday rejected (`400`); employee `GET /birthdays` returns `restrictedToSelf: true`.
  - Leave policies (`7` seeded) and cron `dryRun` (`200`).
- **Pending Owner-Led Browser & Production Verification**:
  - Interactive browser testing locally and on production deployment (after `dev` deployment).
