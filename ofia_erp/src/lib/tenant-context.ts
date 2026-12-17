"use client";

import { useState, useEffect, useCallback } from "react";
import { slugToTenantName } from "./tenant-utils";
import { cleanDomainInput, isCustomDomain } from "./domain-utils";

export interface DatabaseTenant {
  id: string;
  name: string;
  slug: string;
  domain: string;
  company: string;
  ownerName?: string;
  ownerEmail?: string;
  status?: string;
  planTier?: string;
  logo?: string;
  favicon?: string;
  primaryColor?: string;
  secondaryColor?: string;
  loginImage?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  erpEnabled?: boolean;
  shopEnabled?: boolean;
  vertical?: string;
  shopSubModules?: Record<string, boolean>;
}

let cachedTenants: DatabaseTenant[] | null = null;
let lastFetchTime = 0;
const CACHE_TTL_MS = 30_000; // 30 seconds
const resolvedTenantCache = new Map<string, { tenant: DatabaseTenant | null; expiresAt: number }>();

/**
 * Formats a slug dynamically (e.g. "acme-corp" -> "Acme Corp")
 */
export { slugToTenantName };

/**
 * Extracts the tenant slug dynamically from URL query (?tenant=) or subdomain
 */
export function extractSubdomainOrParam(searchParamSlug?: string | null): string {
  if (searchParamSlug) {
    return searchParamSlug.toLowerCase().trim();
  }

  if (typeof window !== "undefined") {
    // 1. Check URL query params
    const urlParams = new URLSearchParams(window.location.search);
    const param =
      urlParams.get("tenant") ||
      urlParams.get("tenant_slug") ||
      urlParams.get("org") ||
      urlParams.get("orgId") ||
      urlParams.get("tenantId") ||
      urlParams.get("org_id");
    if (param) return param.toLowerCase().trim();

    // 2. If canonical tenant slug was already resolved and cached for this exact hostname, use it
    const currentHostname = window.location.hostname.toLowerCase();
    const storedHost = localStorage.getItem("tenant_slug_host");
    const hostMatchedSlug =
      localStorage.getItem("nexa_tenant_slug") || localStorage.getItem("tenant_slug");
    if (
      storedHost === currentHostname &&
      hostMatchedSlug &&
      !["www", "ofia", "app", "nexa", "erp", "admin"].includes(hostMatchedSlug.toLowerCase())
    ) {
      return hostMatchedSlug.toLowerCase().trim();
    }

    // 3. Check Hostname Subdomain or Custom Domain
    const cleanHost = cleanDomainInput(window.location.host);
    const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "ofia.ng")
      .toLowerCase()
      .trim()
      .replace(/^erp\./, "");
    const isLocal =
      cleanHost === "localhost" ||
      cleanHost.endsWith(".localhost") ||
      cleanHost.startsWith("127.0.0.1");

    if (cleanHost.endsWith(".localhost")) {
      const sub = cleanHost.replace(/\.localhost$/, "").split(".")[0];
      if (sub && !["erp", "admin", "www", "app"].includes(sub)) {
        return sub;
      }
    } else if (
      cleanHost.endsWith(".ofia.ng") ||
      cleanHost.endsWith(".ofia.shop") ||
      cleanHost.endsWith(`.${rootDomain}`) ||
      cleanHost.endsWith(".nip.io") ||
      cleanHost.endsWith(".sslip.io")
    ) {
      const sub = cleanHost.split(".")[0];
      if (sub && !["erp", "admin", "www", "app", "ofia"].includes(sub)) {
        return sub;
      }
    } else if (!isLocal && isCustomDomain(cleanHost)) {
      // Return full custom domain (e.g. portal.clientbrand.com) so backend/API resolves it by domain
      return cleanHost;
    }

    // 4. Check active tenant persisted in localStorage
    const storedSlug =
      localStorage.getItem("nexa_tenant_slug") ||
      localStorage.getItem("tenant_slug") ||
      localStorage.getItem("nexa_org_id");
    if (storedSlug && !["www", "ofia", "app", "nexa", "erp", "admin"].includes(storedSlug.toLowerCase())) {
      return storedSlug.toLowerCase().trim();
    }

    try {
      const storedUser = localStorage.getItem("erp_current_user");
      if (storedUser) {
        const u = JSON.parse(storedUser);
        if (u?.tenantSlug) return u.tenantSlug.toLowerCase().trim();
        if (u?.company && !["ofia", "ofia erp", "erp"].includes(u.company.toLowerCase())) {
          return u.company.toLowerCase().trim().replace(/[^a-z0-9]/g, "");
        }
        if (u?.email && u.email.includes("@")) {
          const dom = u.email.split("@")[1].split(".")[0].toLowerCase().trim();
          if (!["gmail", "yahoo", "outlook", "hotmail", "icloud", "ofia", "erp", "admin", "app"].includes(dom)) {
            return dom;
          }
        }
      }
    } catch {}
  }

  return "";
}

const DEFAULT_TENANT_ADMINS: Record<string, { name: string; email: string }> = {};

export const DEFAULT_TENANT_BRANDING: Record<
  string,
  {
    logo?: string;
    favicon?: string;
    primaryColor?: string;
    secondaryColor?: string;
    loginImage?: string;
    heroTitle?: string;
    heroSubtitle?: string;
  }
> = {};

/**
 * Dynamically applies a tenant's brand colors to CSS variables and updates the browser tab favicon
 */
export function applyTenantBranding(tenant: DatabaseTenant | null | undefined) {
  if (typeof window === "undefined" || !tenant) return;

  // 1. Dynamic Primary and Secondary Colors
  if (tenant.primaryColor) {
    const hex = tenant.primaryColor;
    document.documentElement.style.setProperty("--nexa-brand", hex);
    document.documentElement.style.setProperty("--color-nexa-brand", hex);
    document.documentElement.style.setProperty("--nexa-brand-light", `${hex}1a`);
    document.documentElement.style.setProperty("--nexa-brand-glow", `${hex}33`);
  }
  if (tenant.secondaryColor) {
    const hex = tenant.secondaryColor;
    document.documentElement.style.setProperty("--nexa-accent", hex);
    document.documentElement.style.setProperty("--color-nexa-accent", hex);
  }

  // 2. Dynamic Browser Tab Favicon
  const faviconUrl = tenant.favicon || tenant.logo;
  if (faviconUrl && typeof document !== "undefined") {
    const selectors = ["link[rel='icon']", "link[rel='shortcut icon']", "link[rel='apple-touch-icon']"];
    let foundIcon = false;
    selectors.forEach((sel) => {
      const el = document.querySelector(sel) as HTMLLinkElement | null;
      if (el) {
        el.href = faviconUrl;
        if (sel === "link[rel='icon']") foundIcon = true;
      }
    });
    if (!foundIcon) {
      const link = document.createElement("link");
      link.rel = "icon";
      link.href = faviconUrl;
      document.head.appendChild(link);
    }
  }

  // 3. Dynamic Browser Tab Title ensuring Tenant Name is always first
  if (tenant.name && typeof document !== "undefined") {
    if (!document.title.startsWith(tenant.name)) {
      const parts = document.title.split(/\s+[|—–]\s+/);
      const suffix =
        parts.length > 1
          ? parts.filter((p) => !p.toLowerCase().includes("ofia erp")).join(" — ")
          : parts[0];
      const pagePart =
        suffix && !suffix.toLowerCase().includes("ofia")
          ? suffix
          : "Enterprise Workspace";
      document.title = `${tenant.name} — ${pagePart} | Ofia ERP`;
    }
  }
}

export async function fetchResolvedTenant(
  domainOrSlug: string,
  forceRefresh = false
): Promise<DatabaseTenant | null> {
  const cleanKey = cleanDomainInput(domainOrSlug || "");
  if (!cleanKey) return null;

  const now = Date.now();
  const cached = resolvedTenantCache.get(cleanKey);
  if (!forceRefresh && cached && cached.expiresAt > now) {
    return cached.tenant;
  }

  try {
    const res = await fetch(
      `/api/tenant/resolve?domain=${encodeURIComponent(cleanKey)}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.success && data?.tenant) {
        const t = data.tenant as DatabaseTenant;
        const normalized: DatabaseTenant = {
          ...t,
          company: t.company || t.name,
          favicon: t.favicon || t.logo || "",
        };
        resolvedTenantCache.set(cleanKey, {
          tenant: normalized,
          expiresAt: now + CACHE_TTL_MS,
        });
        if (normalized.slug) {
          resolvedTenantCache.set(normalized.slug.toLowerCase(), {
            tenant: normalized,
            expiresAt: now + CACHE_TTL_MS,
          });
        }
        return normalized;
      }
    }
  } catch (err) {
    console.warn("Authoritative tenant resolve error:", err);
  }

  return null;
}

/**
 * Batched lookup: Fetches all tenant organizations directly from the database via /api/organizations
 */
export async function fetchDatabaseTenants(forceRefresh = false): Promise<DatabaseTenant[]> {
  const now = Date.now();
  if (!forceRefresh && cachedTenants && cachedTenants.length > 0 && now - lastFetchTime < CACHE_TTL_MS) {
    return cachedTenants;
  }

  try {
    const res = await fetch("/api/organizations", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const mapped: DatabaseTenant[] = data.map((org: any, idx: number) => {
          const rawSlug = org.slug || org.Slug || (org.name || org.Name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
          const savedTenantName =
            typeof window !== "undefined"
              ? localStorage.getItem("tenant_name_" + rawSlug) ||
                localStorage.getItem("tenant_name_" + (org.id || "")) ||
                localStorage.getItem("nexa_tenant_name")
              : null;
          const rawName = savedTenantName || org.name || org.Name || slugToTenantName(rawSlug || `org-${idx + 1}`);
          const rawDomain = org.domain || org.Domain || `${rawSlug}.ofia.ng`;
          const ownerObj = org.owner || org.Owner || {};
          const fallbackAdmin = DEFAULT_TENANT_ADMINS[rawSlug] || DEFAULT_TENANT_ADMINS[org.id || ""] || {
            name: "Workspace Admin",
            email: `admin@${rawSlug}.ng`,
          };

          const rawOwnerName =
            org.ownerName ||
            org.OwnerName ||
            org.owner_name ||
            org.adminName ||
            org.admin_name ||
            ownerObj.name ||
            ownerObj.Name ||
            ownerObj.fullName ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_admin_name_" + rawSlug) ||
                localStorage.getItem("tenant_admin_name_" + org.id) ||
                localStorage.getItem("nexa_user_name")
              : null) ||
            fallbackAdmin.name;

          const rawOwnerEmail =
            org.ownerEmail ||
            org.OwnerEmail ||
            org.owner_email ||
            org.adminEmail ||
            org.admin_email ||
            org.email ||
            ownerObj.email ||
            ownerObj.Email ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_admin_email_" + rawSlug) ||
                localStorage.getItem("tenant_admin_email_" + org.id) ||
                localStorage.getItem("nexa_user_email")
              : null) ||
            fallbackAdmin.email;

          const defaultBranding = DEFAULT_TENANT_BRANDING[rawSlug] || DEFAULT_TENANT_BRANDING[org.id || ""] || {};

          const rawLogo =
            org.logo ||
            org.Logo ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_logo_" + rawSlug) ||
                localStorage.getItem("tenant_logo_" + org.id) ||
                localStorage.getItem("nexa_tenant_logo")
              : null) ||
            defaultBranding.logo ||
            "";

          const rawFavicon =
            org.favicon ||
            org.Favicon ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_favicon_" + rawSlug) ||
                localStorage.getItem("tenant_favicon_" + org.id) ||
                localStorage.getItem("tenant_logo_" + rawSlug)
              : null) ||
            defaultBranding.favicon ||
            rawLogo ||
            "";

          const rawPrimaryColor =
            org.primaryColor ||
            org.primary_color ||
            org.PrimaryColor ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_primary_color_" + rawSlug) ||
                localStorage.getItem("tenant_primary_color_" + org.id) ||
                localStorage.getItem("nexa_tenant_primary_color")
              : null) ||
            defaultBranding.primaryColor ||
            "#1A56DB";

          const rawSecondaryColor =
            org.secondaryColor ||
            org.secondary_color ||
            org.SecondaryColor ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_secondary_color_" + rawSlug) ||
                localStorage.getItem("tenant_secondary_color_" + org.id) ||
                localStorage.getItem("nexa_tenant_secondary_color")
              : null) ||
            defaultBranding.secondaryColor ||
            "#0E9F6E";

          const rawLoginImage =
            org.loginImage ||
            org.login_image ||
            org.loginBgUrl ||
            org.backgroundImage ||
            org.background_image ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_login_image_" + rawSlug) ||
                localStorage.getItem("tenant_login_image_" + (org.id || "")) ||
                localStorage.getItem("nexa_tenant_login_image")
              : null) ||
            defaultBranding.loginImage ||
            "";

          const rawHeroTitle =
            org.heroTitle ||
            org.hero_title ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_hero_title_" + rawSlug) ||
                localStorage.getItem("tenant_hero_title_" + (org.id || "")) ||
                localStorage.getItem("nexa_tenant_hero_title")
              : null) ||
            defaultBranding.heroTitle ||
            "";

          const rawHeroSubtitle =
            org.heroSubtitle ||
            org.hero_subtitle ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_hero_subtitle_" + rawSlug) ||
                localStorage.getItem("tenant_hero_subtitle_" + (org.id || "")) ||
                localStorage.getItem("nexa_tenant_hero_subtitle")
              : null) ||
            defaultBranding.heroSubtitle ||
            "";

          return {
            id: org.id || org.ID || `org-${idx + 1}`,
            name: rawName,
            slug: rawSlug,
            domain: rawDomain,
            company: rawName,
            ownerName: rawOwnerName,
            ownerEmail: rawOwnerEmail,
            status: org.status || org.Status || "Active",
            planTier: org.planTier || org.PlanTier || "Enterprise",
            logo: rawLogo,
            favicon: rawFavicon,
            primaryColor: rawPrimaryColor,
            secondaryColor: rawSecondaryColor,
            loginImage: rawLoginImage,
            heroTitle: rawHeroTitle,
            heroSubtitle: rawHeroSubtitle,
            erpEnabled: org.erpEnabled !== undefined ? org.erpEnabled : (org.erp_enabled !== undefined ? org.erp_enabled : true),
            shopEnabled: org.shopEnabled !== undefined ? org.shopEnabled : (org.shop_enabled !== undefined ? org.shop_enabled : true),
            vertical: org.vertical || org.Vertical || (typeof window !== "undefined" ? localStorage.getItem("tenant_vertical_" + rawSlug) : null) || (rawSlug === "neweratransports" ? "cars" : rawSlug === "reedbreed" ? "gadgets" : "retail"),
            shopSubModules: org.shopSubModules || org.shop_sub_modules || {
              pos: true,
              inventory: true,
              catalog: true,
              services: true,
              orders: true,
              store: true,
              referrals: true,
            },
          };
        });

        cachedTenants = mapped;
        lastFetchTime = now;
        return mapped;
      }
    }
  } catch (err) {
    console.error("Batched tenant lookup error:", err);
  }

  return cachedTenants || [];
}

/**
 * Resolves active tenant from a list of database-fetched organizations or extracts dynamically from URL/Email
 */
export function resolveTenantFromList(
  tenants: DatabaseTenant[],
  userEmail?: string | null,
  searchParamSlug?: string | null
): DatabaseTenant {
  let effectiveEmail = userEmail;
  if (!effectiveEmail && typeof window !== "undefined") {
    effectiveEmail = localStorage.getItem("nexa_user_email");
    if (!effectiveEmail) {
      try {
        const storedUser = localStorage.getItem("erp_current_user");
        if (storedUser) {
          const u = JSON.parse(storedUser);
          if (u?.email) effectiveEmail = u.email;
        }
      } catch {}
    }
  }

  const targetSlug = extractSubdomainOrParam(searchParamSlug);

  // 1. If tenants are available from the database, match against them
  if (tenants && tenants.length > 0) {
    if (targetSlug) {
      const cleanTarget = cleanDomainInput(targetSlug);
      const strippedTarget = cleanTarget.replace(/^www\./, "");
      const found = tenants.find((t) => {
        const cleanTenantDomain = cleanDomainInput(t.domain || "");
        const strippedTenantDomain = cleanTenantDomain.replace(/^www\./, "");
        return (
          t.slug.toLowerCase() === targetSlug ||
          t.id.toLowerCase() === targetSlug ||
          (cleanTenantDomain && cleanTenantDomain === cleanTarget) ||
          (strippedTenantDomain && strippedTenantDomain === strippedTarget) ||
          t.name.toLowerCase().replace(/[^a-z0-9]/g, "") === targetSlug.replace(/[^a-z0-9]/g, "")
        );
      });
      if (found) {
        const savedLogo =
          typeof window !== "undefined"
            ? localStorage.getItem("tenant_logo_" + targetSlug) ||
              localStorage.getItem("tenant_logo_" + found.id) ||
              localStorage.getItem("tenant_logo_" + found.slug) ||
              localStorage.getItem("nexa_tenant_logo")
            : null;
        const defaultLogo =
          DEFAULT_TENANT_BRANDING[found.slug]?.logo ||
          DEFAULT_TENANT_BRANDING[found.id]?.logo ||
          DEFAULT_TENANT_BRANDING[targetSlug]?.logo ||
          "";

        const resolvedLogo = found.logo || savedLogo || defaultLogo || "";
        const defaultFavicon =
          DEFAULT_TENANT_BRANDING[found.slug]?.favicon ||
          DEFAULT_TENANT_BRANDING[found.id]?.favicon ||
          resolvedLogo;

        return {
          ...found,
          logo: resolvedLogo,
          favicon: found.favicon || resolvedLogo || defaultFavicon,
          primaryColor: found.primaryColor || DEFAULT_TENANT_BRANDING[found.slug]?.primaryColor || "#0069FF",
          secondaryColor: found.secondaryColor || DEFAULT_TENANT_BRANDING[found.slug]?.secondaryColor || "#0E9F6E",
          loginImage: found.loginImage || DEFAULT_TENANT_BRANDING[found.slug]?.loginImage || "",
          heroTitle:
            found.heroTitle ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_hero_title_" + found.slug) ||
                localStorage.getItem("tenant_hero_title_" + found.id) ||
                localStorage.getItem("nexa_tenant_hero_title")
              : null) ||
            DEFAULT_TENANT_BRANDING[found.slug]?.heroTitle ||
            "",
          heroSubtitle:
            found.heroSubtitle ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_hero_subtitle_" + found.slug) ||
                localStorage.getItem("tenant_hero_subtitle_" + found.id) ||
                localStorage.getItem("nexa_tenant_hero_subtitle")
              : null) ||
            DEFAULT_TENANT_BRANDING[found.slug]?.heroSubtitle ||
            "",
        };
      }
    }

    // Match from user email domain
    if (effectiveEmail && effectiveEmail.includes("@")) {
      const domainPart = effectiveEmail.split("@")[1].toLowerCase();
      const domainSlug = domainPart.split(".")[0];
      const found = tenants.find(
        (t) =>
          t.slug.toLowerCase() === domainSlug ||
          t.ownerEmail?.toLowerCase() === effectiveEmail!.toLowerCase() ||
          t.domain.toLowerCase().includes(domainPart)
      );
      if (found) {
        const savedLogo =
          typeof window !== "undefined"
            ? localStorage.getItem("tenant_logo_" + domainSlug) ||
              localStorage.getItem("tenant_logo_" + found.id) ||
              localStorage.getItem("tenant_logo_" + found.slug) ||
              localStorage.getItem("nexa_tenant_logo")
            : null;
        const defaultLogo =
          DEFAULT_TENANT_BRANDING[found.slug]?.logo ||
          DEFAULT_TENANT_BRANDING[found.id]?.logo ||
          DEFAULT_TENANT_BRANDING[domainSlug]?.logo ||
          "";

        const resolvedLogo = found.logo || savedLogo || defaultLogo || "";

        return {
          ...found,
          logo: resolvedLogo,
          favicon: found.favicon || resolvedLogo,
          primaryColor: found.primaryColor || DEFAULT_TENANT_BRANDING[found.slug]?.primaryColor || "#0069FF",
          secondaryColor: found.secondaryColor || DEFAULT_TENANT_BRANDING[found.slug]?.secondaryColor || "#0E9F6E",
          loginImage: found.loginImage || DEFAULT_TENANT_BRANDING[found.slug]?.loginImage || "",
          heroTitle:
            found.heroTitle ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_hero_title_" + found.slug) ||
                localStorage.getItem("tenant_hero_title_" + domainSlug) ||
                localStorage.getItem("nexa_tenant_hero_title")
              : null) ||
            DEFAULT_TENANT_BRANDING[found.slug]?.heroTitle ||
            "",
          heroSubtitle:
            found.heroSubtitle ||
            (typeof window !== "undefined"
              ? localStorage.getItem("tenant_hero_subtitle_" + found.slug) ||
                localStorage.getItem("tenant_hero_subtitle_" + domainSlug) ||
                localStorage.getItem("nexa_tenant_hero_subtitle")
              : null) ||
            DEFAULT_TENANT_BRANDING[found.slug]?.heroSubtitle ||
            "",
        };
      }
    }

    if (!targetSlug && !effectiveEmail) {
      const defaultTenant =
        tenants.find(
          (t) =>
            t.slug === "neweratransports" ||
            t.id === "1aa8c687-b71d-4188-9de2-371aa5dfa9e6"
        ) || tenants[0];

      if (defaultTenant) {
        return {
          ...defaultTenant,
          primaryColor: defaultTenant.primaryColor || DEFAULT_TENANT_BRANDING[defaultTenant.slug]?.primaryColor || "#0069FF",
          secondaryColor: defaultTenant.secondaryColor || DEFAULT_TENANT_BRANDING[defaultTenant.slug]?.secondaryColor || "#0E9F6E",
          loginImage: defaultTenant.loginImage || DEFAULT_TENANT_BRANDING[defaultTenant.slug]?.loginImage || "",
          heroTitle: defaultTenant.heroTitle || DEFAULT_TENANT_BRANDING[defaultTenant.slug]?.heroTitle || "",
          heroSubtitle: defaultTenant.heroSubtitle || DEFAULT_TENANT_BRANDING[defaultTenant.slug]?.heroSubtitle || "",
        };
      }

      return {
        id: "1aa8c687-b71d-4188-9de2-371aa5dfa9e6",
        name: "New Era Transports",
        slug: "neweratransports",
        domain: "neweratransports.ofia.ng",
        company: "New Era Transports",
        status: "ACTIVE",
        planTier: "Enterprise",
        logo: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790736847/ofia_ng_assets/emfgp9dinkhpkaevpnsx.png",
        favicon: "https://res.cloudinary.com/ihfqdysu/image/upload/v1790736847/ofia_ng_assets/emfgp9dinkhpkaevpnsx.png",
        primaryColor: "#1A56DB",
        secondaryColor: "#0E9F6E",
      };
    }
  }

  // 2. If targetSlug was found from URL/Subdomain, construct tenant dynamically from the slug
  if (targetSlug) {
    const fallbackAdmin = DEFAULT_TENANT_ADMINS[targetSlug] || { name: "Workspace Admin", email: `admin@${targetSlug}.ng` };
    const defaultBranding = DEFAULT_TENANT_BRANDING[targetSlug] || {};
    const savedName =
      typeof window !== "undefined"
        ? localStorage.getItem("tenant_admin_name_" + targetSlug) || localStorage.getItem("nexa_user_name")
        : null;
    const savedEmail =
      typeof window !== "undefined"
        ? localStorage.getItem("tenant_admin_email_" + targetSlug) || localStorage.getItem("nexa_user_email")
        : null;
    const savedTenantName =
      typeof window !== "undefined"
        ? localStorage.getItem("tenant_name_" + targetSlug) || localStorage.getItem("nexa_tenant_name")
        : null;
    const savedLogo =
      typeof window !== "undefined"
        ? localStorage.getItem("tenant_logo_" + targetSlug) || localStorage.getItem("nexa_tenant_logo")
        : null;
    const savedPrimaryColor =
      typeof window !== "undefined"
        ? localStorage.getItem("tenant_primary_color_" + targetSlug) || localStorage.getItem("nexa_tenant_primary_color")
        : null;
    const savedSecondaryColor =
      typeof window !== "undefined"
        ? localStorage.getItem("tenant_secondary_color_" + targetSlug) || localStorage.getItem("nexa_tenant_secondary_color")
        : null;
    const savedLoginImage =
      typeof window !== "undefined"
        ? localStorage.getItem("tenant_login_image_" + targetSlug) || localStorage.getItem("nexa_tenant_login_image")
        : null;
    const savedHeroTitle =
      typeof window !== "undefined"
        ? localStorage.getItem("tenant_hero_title_" + targetSlug) || localStorage.getItem("nexa_tenant_hero_title")
        : null;
    const savedHeroSubtitle =
      typeof window !== "undefined"
        ? localStorage.getItem("tenant_hero_subtitle_" + targetSlug) || localStorage.getItem("nexa_tenant_hero_subtitle")
        : null;

    const resolvedName = savedTenantName || slugToTenantName(targetSlug);
    const resolvedLogo = savedLogo || defaultBranding.logo || "";

    return {
      id: targetSlug,
      name: resolvedName,
      slug: targetSlug,
      domain: `${targetSlug}.ofia.ng`,
      company: resolvedName,
      ownerName: savedName || fallbackAdmin.name,
      ownerEmail: savedEmail || userEmail || fallbackAdmin.email,
      status: "ACTIVE",
      planTier: "Enterprise",
      logo: resolvedLogo,
      favicon: resolvedLogo || defaultBranding.favicon || "",
      primaryColor: savedPrimaryColor || defaultBranding.primaryColor || "#0069FF",
      secondaryColor: savedSecondaryColor || defaultBranding.secondaryColor || "#0E9F6E",
      loginImage: savedLoginImage || defaultBranding.loginImage || "",
      heroTitle: savedHeroTitle || defaultBranding.heroTitle || "",
      heroSubtitle: savedHeroSubtitle || defaultBranding.heroSubtitle || "",
    };
  }

  // 3. If user email has domain
  if (userEmail && userEmail.includes("@")) {
    const domainPart = userEmail.split("@")[1].toLowerCase();
    const domainSlug = domainPart.split(".")[0];
    if (domainSlug && domainSlug !== "gmail" && domainSlug !== "yahoo" && domainSlug !== "outlook" && domainSlug !== "hotmail") {
      const fallbackAdmin = DEFAULT_TENANT_ADMINS[domainSlug] || { name: "Workspace Admin", email: userEmail };
      const defaultBranding = DEFAULT_TENANT_BRANDING[domainSlug] || {};
      const savedName =
        typeof window !== "undefined"
          ? localStorage.getItem("tenant_admin_name_" + domainSlug) || localStorage.getItem("nexa_user_name")
          : null;
      const savedLogo =
        typeof window !== "undefined"
          ? localStorage.getItem("tenant_logo_" + domainSlug) || localStorage.getItem("nexa_tenant_logo")
          : null;
      const resolvedLogo = savedLogo || defaultBranding.logo || "";

      return {
        id: domainSlug,
        name: slugToTenantName(domainSlug),
        slug: domainSlug,
        domain: `${domainSlug}.ofia.ng`,
        company: slugToTenantName(domainSlug),
        ownerName: savedName || fallbackAdmin.name,
        ownerEmail: userEmail,
        status: "ACTIVE",
        planTier: "Enterprise",
        logo: resolvedLogo,
        favicon: resolvedLogo || defaultBranding.favicon || "",
        primaryColor: defaultBranding.primaryColor || "#0069FF",
        secondaryColor: defaultBranding.secondaryColor || "#0E9F6E",
        loginImage: defaultBranding.loginImage || "",
      };
    }
  }

  // 4. Fallback empty structure
  return {
    id: "",
    name: "",
    slug: "",
    domain: "",
    company: "",
    status: "Active",
    planTier: "Enterprise",
    logo: "",
    favicon: "",
    primaryColor: "#0069FF",
    secondaryColor: "#0E9F6E",
  };
}

/**
 * React hook: Batched tenant loader and active tenant state
 */
export function useActiveTenant(userEmail?: string | null, searchParamSlug?: string | null) {
  const [tenants, setTenants] = useState<DatabaseTenant[]>(cachedTenants || []);
  const [activeTenant, setActiveTenant] = useState<DatabaseTenant>(() =>
    resolveTenantFromList(cachedTenants || [], userEmail, searchParamSlug)
  );
  const [isLoading, setIsLoading] = useState<boolean>(!cachedTenants);

  const loadTenants = useCallback(async (force = false) => {
    setIsLoading(true);
    try {
      const hostOrParam =
        searchParamSlug ||
        (typeof window !== "undefined" && isCustomDomain(window.location.hostname)
          ? cleanDomainInput(window.location.hostname)
          : extractSubdomainOrParam(searchParamSlug));

      const [list, authoritative] = await Promise.all([
        fetchDatabaseTenants(force),
        hostOrParam ? fetchResolvedTenant(hostOrParam, force) : Promise.resolve(null),
      ]);

      setTenants(list);
      let active = resolveTenantFromList(list, userEmail, authoritative?.slug || searchParamSlug);

      if (authoritative) {
        active = {
          ...active,
          ...authoritative,
          logo: authoritative.logo || active.logo,
          favicon: authoritative.favicon || authoritative.logo || active.favicon || active.logo,
          loginImage: authoritative.loginImage || active.loginImage,
          heroTitle: authoritative.heroTitle || active.heroTitle,
          heroSubtitle: authoritative.heroSubtitle || active.heroSubtitle,
          domain: authoritative.domain || active.domain,
        };
      }

      if (typeof window !== "undefined" && active?.slug) {
        localStorage.setItem("nexa_tenant_slug", active.slug);
        localStorage.setItem("tenant_slug", active.slug);
        localStorage.setItem("tenant_slug_host", window.location.hostname.toLowerCase());
      }

      setActiveTenant(active);
    } catch (e) {
      console.error("Error loading tenants:", e);
    } finally {
      setIsLoading(false);
    }
  }, [userEmail, searchParamSlug]);

  useEffect(() => {
    loadTenants();
  }, [loadTenants]);

  useEffect(() => {
    if (activeTenant) {
      applyTenantBranding(activeTenant);
    }
  }, [activeTenant]);

  return {
    tenants,
    activeTenant,
    setActiveTenant,
    isLoading,
    reloadTenants: () => loadTenants(true),
  };
}

export { detectImageBrightness } from "./image-brightness";
