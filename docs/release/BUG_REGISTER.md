# Ofia Platform — Bug Register

**Last Updated:** 2026-12-26  
**Severities:** `P0` Critical (Release Blocker) | `P1` High | `P2` Medium | `P3` Low

---

## Active & Resolved Bugs

| Bug ID | App / Service | Feature | Severity | Status | Summary |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BUG-001** | `mobile_storefront_vendor` | Merchant Mobile App Implementation | `P0` | `OPEN` | `mobile_storefront_vendor/lib/main.dart` is still the default Flutter counter template stub (`_incrementCounter`); blocks mobile vendor catalog, inventory, POS, and order fulfillment sync. |
| **BUG-002** | `mobile_storefront_customer` | Live Tenant API Sync & Zero-Unsplash Compliance | `P1` | `OPEN` | Uses static `lib/data/commerce_data.dart` and `mock_data.dart` containing `images.unsplash.com` URLs instead of live dedicated-tenant APIs and Cloudinary assets. |
| **BUG-003** | `mobile_mobility_go` | White-Label Mobility Sync & Zero-Unsplash Compliance | `P1` | `OPEN` | Uses static `lib/data/transport_mock_data.dart` and a `plus.unsplash.com` URL in `rental_vehicle_details_screen.dart` instead of dynamic tenant branding, tariffs, and live bookings. |
| **BUG-004** | `mobile_mobility_driver` | Live Driver Roster, Compliance & Manifest Sync | `P1` | `OPEN` | Uses static `lib/data/mock_data.dart` instead of live Mobility Manager driver auth, `/maintenance` compliance lockouts, and QR manifest APIs. |
| **BUG-005** | `ofia_erp` | `client` Role Edge Middleware Isolation | `P2` | `OPEN` | `ofia_erp/src/middleware.ts` (`getRoleHomeRoute`/`isRouteAllowedForRole`) has no explicit `case "client"` branch and relies on `nexa_assigned_pages` containing `"client"` for `/erp/client` routing and isolation. |
