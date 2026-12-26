import { NextResponse, type NextRequest } from "next/server";
import {
  resolveTenantFromHostAndQuery,
  resolveTenantVertical,
  isGlobalStorefrontRoute,
  SEED_TENANT_HANDSHAKES,
} from "./lib/storefront-tenant";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";

  // 1. Bypass Next.js static files, public assets, common icons, and unprovisioned error view
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/unprovisioned") ||
    pathname === "/favicon.ico" ||
    pathname === "/icon.png" ||
    pathname === "/robots.txt" ||
    pathname === "/llms.txt" ||
    pathname === "/ofia-logo.png" ||
    pathname === "/ofia-admin-logo.png" ||
    pathname === "/logo.png" ||
    pathname === "/logo-icon.svg" ||
    /\.(svg|png|jpg|jpeg|gif|webp|woff|woff2|ttf|eot|css|js|map|json|txt)$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  // 2. Resolve tenant identity from host subdomain, custom domain, or query parameter (?tenant= / ?store= / ?slug=)
  const queryTenant =
    request.nextUrl.searchParams.get("tenant") ||
    request.nextUrl.searchParams.get("store") ||
    request.nextUrl.searchParams.get("slug");
  const cookieTenant = request.cookies.get("ofia_tenant_slug")?.value;
  const cookieVertical = request.cookies.get("ofia_tenant_vertical")?.value;

  const { tenantSlug, source, domain, subdomain } = resolveTenantFromHostAndQuery(
    host,
    queryTenant,
    cookieTenant
  );

  // 3. If no tenant is resolved from host (e.g. bare localhost:3005 or ofia.shop), serve platform landing page
  if (!tenantSlug) {
    return NextResponse.next();
  }

  // 4. Resolve the tenant's vertical archetype (e.g. cars, gadgets, pharmacy, fashion)
  let vertical = resolveTenantVertical(tenantSlug, cookieVertical);

  // 5. Inject multi-tenant context headers for server components, SSR layouts, and API routes
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-tenant-slug", tenantSlug);
  requestHeaders.set("x-tenant-vertical", vertical);
  requestHeaders.set("x-tenant-source", source || "unknown");
  if (domain) requestHeaders.set("x-tenant-domain", domain);
  if (subdomain) requestHeaders.set("x-tenant-subdomain", subdomain);

  // 6. API routes: Inject tenant headers and pass through without route rewriting
  if (pathname.startsWith("/api/")) {
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  // 6.5. Always enforce merchant subdomain redirection for page navigations when accessed via query parameter
  // Redirects bare localhost:3005?tenant=<slug> -> <slug>.localhost:3005
  // or ofia.ng?tenant=<slug> -> <slug>.ofia.ng
  if (source === "query" && tenantSlug) {
    const cleanHost = host.split(":")[0].toLowerCase().trim();
    const port = host.includes(":") ? `:${host.split(":")[1]}` : "";
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.searchParams.delete("tenant");
    redirectUrl.searchParams.delete("store");
    redirectUrl.searchParams.delete("slug");

    if (cleanHost === "localhost" || cleanHost === "127.0.0.1") {
      redirectUrl.protocol = "http:";
      redirectUrl.host = `${tenantSlug}.localhost${port || ":3005"}`;
      return NextResponse.redirect(redirectUrl, { status: 307 });
    } else {
      const baseRoot = cleanHost.replace(/^www\./, "").replace(/^[a-z0-9_-]+\./, "");
      redirectUrl.protocol = "https:";
      redirectUrl.host = `${tenantSlug}.${baseRoot || "ofia.ng"}`;
      return NextResponse.redirect(redirectUrl, { status: 307 });
    }
  }

  // 7. Prepare rewritten URL preserving path and tenant identity
  const rewriteUrl = request.nextUrl.clone();
  rewriteUrl.searchParams.delete("tenant");
  rewriteUrl.searchParams.delete("store");
  rewriteUrl.searchParams.delete("slug");

  // Strict tenant isolation: hide '/templates' page on merchant tenant workspaces
  // Merchants on their own subdomains or custom domains must never expose the platform templates catalog.
  if (pathname === "/templates" || pathname.startsWith("/templates/")) {
    rewriteUrl.pathname = `/${vertical}/_not_found_templates`;
    return NextResponse.rewrite(rewriteUrl, {
      request: {
        headers: requestHeaders,
      },
    });
  }

  // Case A: Root path "/" on a tenant subdomain, custom domain, or ?tenant= URL
  // Rewrites internally to the merchant's provisioned vertical (e.g. /cars or /pharmacy)
  // while keeping the browser address bar cleanly at "/" (e.g. https://neweratransports.ofia.ng/)
  if (pathname === "/" || pathname === "") {
    // If it's a known seed preset, rewrite directly to vertical
    if (SEED_TENANT_HANDSHAKES[tenantSlug]) {
      rewriteUrl.pathname = `/${vertical}`;
      const response = NextResponse.rewrite(rewriteUrl, {
        request: {
          headers: requestHeaders,
        },
      });

      // Set cookies for fast edge resolution on subsequent navigations
      response.cookies.set("ofia_tenant_slug", tenantSlug, {
        path: "/",
        maxAge: 2592000,
        sameSite: "lax",
      });
      response.cookies.set("ofia_tenant_vertical", vertical, {
        path: "/",
        maxAge: 2592000,
        sameSite: "lax",
      });
      return response;
    }

    // For non-seed tenants, pass through to page.tsx to verify against PostgreSQL platform_tenants
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  // Case B: Global commerce routes (e.g. /checkout, /order-confirmed, /order-tracking, /search)
  // or vertical paths already matching standard taxonomy (e.g. /cars/listings, /pharmacy/prescription)
  if (isGlobalStorefrontRoute(pathname)) {
    const response = NextResponse.rewrite(rewriteUrl, {
      request: {
        headers: requestHeaders,
      },
    });
    response.cookies.set("ofia_tenant_slug", tenantSlug, {
      path: "/",
      maxAge: 2592000,
      sameSite: "lax",
    });
    response.cookies.set("ofia_tenant_vertical", vertical, {
      path: "/",
      maxAge: 2592000,
      sameSite: "lax",
    });
    return response;
  }

  // Case C: Vertical-relative shorthand sub-routes (e.g. /listings -> /cars/listings, /catalog -> /gadgets/catalog)
  // Provides clean, vanity URLs for tenants hosted on their own subdomains or custom domains
  rewriteUrl.pathname = `/${vertical}${pathname}`;
  const response = NextResponse.rewrite(rewriteUrl, {
    request: {
      headers: requestHeaders,
    },
  });
  response.cookies.set("ofia_tenant_slug", tenantSlug, {
    path: "/",
    maxAge: 2592000,
    sameSite: "lax",
  });
  response.cookies.set("ofia_tenant_vertical", vertical, {
    path: "/",
    maxAge: 2592000,
    sameSite: "lax",
  });
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - static asset extensions (.svg, .png, .jpg, .jpeg, .gif, .webp, .woff, .woff2, .css, .js)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff|woff2|ttf|eot|css|js|map|txt)$).*)",
  ],
};
