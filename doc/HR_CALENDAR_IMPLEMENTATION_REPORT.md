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

---

## 6. Leave Duration, Entitlement Balances & Unpaid Leave Extensions (2026-12-07)
- **Maximum Consecutive Leave Days & Working-Day Engine (`hr-calendar-db.ts`, `leave/route.ts`)**:
  - Added `countWorkingDays` (excludes Sat/Sun and published `public_holiday` events in `hr_calendar_events`).
  - Added `max_consecutive_days` (default `5` working days) and `exempt_from_max_duration` (enabled for `maternity` & `paternity` by default) to `hr_leave_policies`, plus `blackout_months` (default `[1, 12]` Jan & Dec) and `is_paid_category`.
- **Authoritative Leave Balance Engine & Entitlement Matrix (`computeEmployeeLeaveBalances`, `/api/erp/hr-calendar/leave/entitlements`)**:
  - Added `hr_entitlement_groups` and `hr_employee_entitlements` (group assignment, `%` adjustment, fixed-day override).
  - Balances (`entitledDays`, `usedDays`, `pendingDays`, `remainingBalance`, `availableBalance`, `unpaidUsedDays`) are computed authoritatively from entitlement groups + `hr_leave_requests`, automatically excluding rejected/cancelled/unpaid applications.
- **Excess Leave & Unpaid Leave Classification**:
  - Employees with insufficient paid balance receive a `409` explanation with `canSubmitAsExcess: true` and can submit (`confirmExcessRequest: true`) without being forced into Unpaid Leave.
  - HR can explicitly classify excess requests as `unpaid` (`action: "classify_unpaid"`) with justification and employee notification; unpaid leave never deducts from paid entitlement.
- **Frontend Updates**:
  - Updated [`/erp/hr/leave`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/hr/leave/page.tsx) (Approve as Unpaid, Policy Blackout Months & Max-Duration Exemption, Entitlement Matrix tab), [`/erp/employee/leave`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/app/erp/employee/leave/page.tsx) (working-day preview, full balance breakdown, Excess Leave submission), and added [`EmployeeEntitlementCard`](file:///Volumes/ReedBreedCC/ofia_ng/ofia_erp/src/components/erp/EmployeeEntitlementCard.tsx) to `/erp/employee/profile`.
- **Verified `curl` Results (`localhost:3002`, tenant `neweratransports`)**:
  - 5 working days → `201`; 6 working days (excl. Sat/Sun) → `400` (`maxDurationExceeded: true`).
  - Maternity leave (21 calendar / 15 working days) → `201` (exempt).
  - December blackout month → `409` conflict.
  - Fixed-day override (`2` days) → 2d pending (`available: 0`) → excess 1d blocked (`409`) → `confirmExcessRequest: true` (`201`) → HR `classify_unpaid` (`200`) → cancel 2d (`200`).
