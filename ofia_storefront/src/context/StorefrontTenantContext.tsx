"use client";

import React, { createContext, useContext, useEffect, useState, useMemo } from "react";
import { TenantStorefrontHandshake, VendorStore, VerticalType } from "@/types/storefront";
import {
  extractSubdomainFromHost,
  resolveTenantFromHostAndQuery,
  resolveTenantVertical,
  buildDynamicVendorStore,
  SEED_TENANT_HANDSHAKES,
} from "@/lib/storefront-tenant";
import { MOCK_STORES } from "@/data/mockStores";
import StorefrontLoadingScreen from "@/components/common/StorefrontLoadingScreen";
import UnprovisionedStorefrontErrorView from "@/components/common/UnprovisionedStorefrontErrorView";

export interface TenantResolutionError {
  code?: number;
  title?: string;
  message?: string;
  slug?: string;
}

interface StorefrontTenantContextType {
  tenantSlug: string | null;
  handshake: TenantStorefrontHandshake | null;
  store: VendorStore | null;
  vertical: VerticalType;
  isShopEnabled: boolean;
  isDispatchEnabled: boolean;
  isEscrowEnabled: boolean;
  isFeatureEnabled: (featureKey: string) => boolean;
  isLoading: boolean;
  tenantError: TenantResolutionError | null;
}

const StorefrontTenantContext = createContext<StorefrontTenantContextType | undefined>(undefined);

export function StorefrontTenantProvider({
  children,
  initialTenantSlug = null,
  initialVertical = null,
}: {
  children: React.ReactNode;
  initialTenantSlug?: string | null;
  initialVertical?: string | null;
}) {
  const [tenantSlug, setTenantSlug] = useState<string | null>(() => {
    if (initialTenantSlug) return initialTenantSlug.toLowerCase().trim();
    if (typeof window !== "undefined") {
      const resolution = resolveTenantFromHostAndQuery(window.location.host);
      return resolution.tenantSlug;
    }
    return null;
  });

  const [handshake, setHandshake] = useState<TenantStorefrontHandshake | null>(() => {
    // If local studio cache exists on client, load for immediate reactivity
    if (typeof window !== "undefined") {
      const queryTenant = new URLSearchParams(window.location.search).get("tenant") || new URLSearchParams(window.location.search).get("slug");
      const slug =
        initialTenantSlug ||
        resolveTenantFromHostAndQuery(window.location.host, queryTenant).tenantSlug;
      if (slug) {
        try {
          const raw = localStorage.getItem(`tenant_storefront_config_${slug}`);
          if (raw) {
            const cachedStudioConfig = JSON.parse(raw);
            const seed = SEED_TENANT_HANDSHAKES[slug];
            const vert = (cachedStudioConfig.vertical as VerticalType) || seed?.vertical || "fashion";
            return {
              tenantId: seed?.tenantId || `org-${slug}`,
              slug,
              name: cachedStudioConfig.storeName || seed?.name || slug,
              domain: seed?.domain || `${slug}.ofia.ng`,
              subdomain: slug,
              vertical: vert,
              provisioning: seed?.provisioning || {
                isShopEnabled: true,
                planTier: "GROWTH",
                shopSubModules: {
                  pos: true,
                  store: true,
                  orders: true,
                  catalog: true,
                  services: true,
                  inventory: true,
                  referrals: true,
                },
              },
              storefrontConfig: {
                storeName: cachedStudioConfig.storeName || seed?.name || slug,
                headline: cachedStudioConfig.hero?.headline || cachedStudioConfig.storeHeadline || "",
                description: cachedStudioConfig.hero?.description || cachedStudioConfig.description || "",
                primaryColor: cachedStudioConfig.primaryColor || "#0069FF",
                secondaryColor: cachedStudioConfig.secondaryColor || "#0F172A",
                logoUrl: cachedStudioConfig.logoUrl || "",
                bannerUrl: cachedStudioConfig.hero?.image || cachedStudioConfig.bannerUrl || "",
                currency: cachedStudioConfig.currency || "₦",
                contact: cachedStudioConfig.contact || {
                  email: `contact@${slug}.ofia.ng`,
                  phone: "",
                  address: "",
                  whatsapp: "",
                  operatingHours: "Mon-Sat: 9am - 8pm WAT",
                },
                allowEscrow: cachedStudioConfig.allowEscrow,
                sectionVisibility: cachedStudioConfig.sectionVisibility || {
                  hero: true,
                  collections: true,
                  valueBadges: true,
                  products: true,
                  services: true,
                  featureBanner: true,
                  reviews: true,
                  dispatchBooking: true,
                  escrowOption: false,
                  announcement: false,
                },
                announcement: cachedStudioConfig.announcement || { enabled: false, text: "", link: "" },
                header: cachedStudioConfig.header || {},
                hero: cachedStudioConfig.hero || {},
                collections: cachedStudioConfig.collections || {},
                valueBadges: cachedStudioConfig.valueBadges || [],
                featuredSection: cachedStudioConfig.featuredSection || {},
                featureBanner: cachedStudioConfig.featureBanner || {},
                footer: cachedStudioConfig.footer || {},
                badges: cachedStudioConfig.badges || [],
              },
            };
          }
        } catch {}
      }
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState<boolean>(() => {
    const queryTenant = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tenant") || new URLSearchParams(window.location.search).get("slug") : null;
    const slug =
      initialTenantSlug ||
      (typeof window !== "undefined"
        ? resolveTenantFromHostAndQuery(window.location.host, queryTenant).tenantSlug
        : null);
    return Boolean(slug);
  });

  const [tenantError, setTenantError] = useState<TenantResolutionError | null>(null);
  const [isMounted, setIsMounted] = useState<boolean>(false);

  useEffect(() => {
    setIsMounted(true);
    let resolvedSlug: string | null = initialTenantSlug;

    if (!resolvedSlug && typeof window !== "undefined") {
      const queryTenant = new URLSearchParams(window.location.search).get("tenant") || new URLSearchParams(window.location.search).get("slug");
      const resolution = resolveTenantFromHostAndQuery(window.location.host, queryTenant);
      resolvedSlug = resolution.tenantSlug;
    }

    setTenantSlug(resolvedSlug);

    async function loadTenantHandshake(slug: string) {
      try {
        let cachedStudioConfig: any = null;
        if (typeof window !== "undefined") {
          const raw = localStorage.getItem(`tenant_storefront_config_${slug}`);
          if (raw) {
            try {
              cachedStudioConfig = JSON.parse(raw);
            } catch {}
          }
        }

        // Fetch authoritative handshake from storefront config API
        const res = await fetch(`/api/storefront/config?tenant=${encodeURIComponent(slug)}`, {
          cache: "no-store",
        });

        if (res.ok) {
          const data = await res.json();
          if (data?.handshake) {
            let activeHandshake: TenantStorefrontHandshake = data.handshake;

            // Merge local studio cache if present (preserves active tenant's real vertical)
            // Authoritative SuperAdmin shop_sub_modules overrides cached studio toggles
            if (cachedStudioConfig) {
              const adminDispatchEnabled =
                activeHandshake.provisioning.shopSubModules?.storefront_dispatch !== false;
              const adminEscrowEnabled =
                activeHandshake.provisioning.shopSubModules?.storefront_escrow !== false;

              activeHandshake = {
                ...activeHandshake,
                storefrontConfig: {
                  ...activeHandshake.storefrontConfig,
                  storeName: cachedStudioConfig.storeName || activeHandshake.storefrontConfig.storeName,
                  headline: cachedStudioConfig.hero?.headline || cachedStudioConfig.storeHeadline || activeHandshake.storefrontConfig.headline,
                  description: cachedStudioConfig.hero?.description || cachedStudioConfig.description || activeHandshake.storefrontConfig.description,
                  primaryColor: cachedStudioConfig.primaryColor || activeHandshake.storefrontConfig.primaryColor,
                  secondaryColor: cachedStudioConfig.secondaryColor || activeHandshake.storefrontConfig.secondaryColor,
                  logoUrl: cachedStudioConfig.logoUrl || activeHandshake.storefrontConfig.logoUrl,
                  bannerUrl: cachedStudioConfig.hero?.image || cachedStudioConfig.bannerUrl || activeHandshake.storefrontConfig.bannerUrl,
                  contact: {
                    ...activeHandshake.storefrontConfig.contact,
                    ...(cachedStudioConfig.contact || {}),
                  },
                  allowEscrow: adminEscrowEnabled
                    ? (cachedStudioConfig.allowEscrow ?? activeHandshake.storefrontConfig.allowEscrow)
                    : false,
                  sectionVisibility: {
                    ...activeHandshake.storefrontConfig.sectionVisibility,
                    ...(cachedStudioConfig.sectionVisibility || {}),
                    dispatchBooking:
                      adminDispatchEnabled &&
                      (cachedStudioConfig.sectionVisibility?.dispatchBooking ??
                        activeHandshake.storefrontConfig.sectionVisibility.dispatchBooking) !== false,
                    escrowOption: adminEscrowEnabled
                      ? (cachedStudioConfig.sectionVisibility?.escrowOption ??
                        activeHandshake.storefrontConfig.sectionVisibility.escrowOption)
                      : false,
                  },
                  announcement: activeHandshake.storefrontConfig.announcement || cachedStudioConfig.announcement,
                  header: activeHandshake.storefrontConfig.header || cachedStudioConfig.header,
                  hero: activeHandshake.storefrontConfig.hero || cachedStudioConfig.hero,
                  collections: activeHandshake.storefrontConfig.collections || cachedStudioConfig.collections,
                  valueBadges: activeHandshake.storefrontConfig.valueBadges || cachedStudioConfig.valueBadges,
                  featuredSection: activeHandshake.storefrontConfig.featuredSection || cachedStudioConfig.featuredSection,
                  featureBanner: activeHandshake.storefrontConfig.featureBanner || cachedStudioConfig.featureBanner,
                  footer: activeHandshake.storefrontConfig.footer || cachedStudioConfig.footer,
                },
              };
            }

            setHandshake(activeHandshake);
            setTenantError(null);

            // Synchronize tenant cookies for edge middleware
            if (typeof document !== "undefined") {
              try {
                document.cookie = `ofia_tenant_slug=${encodeURIComponent(slug)}; path=/; max-age=2592000; SameSite=Lax`;
                document.cookie = `ofia_tenant_vertical=${encodeURIComponent(activeHandshake.vertical)}; path=/; max-age=2592000; SameSite=Lax`;
              } catch {}
            }

            // Apply dynamic brand colors to CSS variables
            if (activeHandshake.storefrontConfig.primaryColor) {
              document.documentElement.style.setProperty("--primary-color", activeHandshake.storefrontConfig.primaryColor);
            }
            if (activeHandshake.storefrontConfig.secondaryColor) {
              document.documentElement.style.setProperty("--accent-color", activeHandshake.storefrontConfig.secondaryColor);
            }

            return;
          }
        }

        // Fallback to seed preset
        if (SEED_TENANT_HANDSHAKES[slug]) {
          setHandshake(SEED_TENANT_HANDSHAKES[slug]);
          setTenantError(null);
          return;
        }

        // Slug is NOT provisioned on the platform: fail fast with technical error
        const errData = await res.json().catch(() => null);
        setTenantError({
          code: res.status === 404 ? 404 : 400,
          title: "Storefront Workspace Not Provisioned",
          message: errData?.error || `The merchant workspace '${slug}' has not been provisioned or is inactive on Ofia Platform.`,
          slug: slug,
        });
        setHandshake(null);
      } catch (err) {
        console.warn("[Storefront Tenant Context] Failed to resolve handshake:", err);
      } finally {
        setIsLoading(false);
      }
    }

    if (resolvedSlug) {
      loadTenantHandshake(resolvedSlug);
    } else {
      setIsLoading(false);
    }
  }, [initialTenantSlug]);

  // Synchronize document title to Tenant's name
  useEffect(() => {
    if (handshake?.name && typeof document !== "undefined") {
      document.title = handshake.name;
    }
  }, [handshake]);

  const vertical: VerticalType = useMemo(() => {
    if (handshake?.vertical) return handshake.vertical;
    if (tenantSlug) return resolveTenantVertical(tenantSlug);
    return (initialVertical as VerticalType) || "fashion";
  }, [handshake, tenantSlug, initialVertical]);

  const isShopEnabled = useMemo(() => {
    if (!handshake) return true;
    return handshake.provisioning.isShopEnabled !== false;
  }, [handshake]);

  const isDispatchEnabled = useMemo(() => {
    if (!handshake) return true;
    const subAllowed = handshake.provisioning.shopSubModules?.storefront_dispatch !== false;
    const sectionAllowed = handshake.storefrontConfig.sectionVisibility?.dispatchBooking !== false;
    return subAllowed && sectionAllowed;
  }, [handshake]);

  const isEscrowEnabled = useMemo(() => {
    if (!handshake) return true;
    return handshake.provisioning.shopSubModules?.storefront_escrow !== false;
  }, [handshake]);

  // Dynamic store only exists when an authentic handshake is loaded.
  // When no tenant is resolved, returns null so generic templates render their own vertical defaults
  const store: VendorStore | null = useMemo(() => {
    if (handshake) {
      const built = buildDynamicVendorStore(handshake, MOCK_STORES[handshake.vertical]);
      if (!isDispatchEnabled || !isEscrowEnabled) {
        return {
          ...built,
          badges: built.badges.filter(
            (b) =>
              (isDispatchEnabled || !/dispatch/i.test(b)) &&
              (isEscrowEnabled || !/escrow/i.test(b))
          ),
          features: built.features.filter(
            (f) =>
              (isDispatchEnabled || !/dispatch/i.test(f)) &&
              (isEscrowEnabled || !/escrow/i.test(f))
          ),
        };
      }
      return built;
    }
    return null;
  }, [handshake, isDispatchEnabled, isEscrowEnabled]);

  const isFeatureEnabled = (featureKey: string): boolean => {
    if (!handshake) return true;

    if (featureKey === "dispatchBooking" || featureKey === "dispatch" || featureKey === "storefront_dispatch") {
      return isDispatchEnabled;
    }

    if (featureKey === "escrow" || featureKey === "escrowOption" || featureKey === "storefront_escrow") {
      return isEscrowEnabled;
    }

    // Check sub-module provisioning first
    if (featureKey in handshake.provisioning.shopSubModules) {
      if (handshake.provisioning.shopSubModules[featureKey] === false) {
        return false;
      }
    }

    // Check store studio section visibility
    if (featureKey === "services") {
      const isSubProvisioned = handshake.provisioning.shopSubModules.services !== false;
      const isSectionVisible = handshake.storefrontConfig.sectionVisibility.services !== false;
      return isSubProvisioned && isSectionVisible;
    }

    if (featureKey === "reviews") {
      return handshake.storefrontConfig.sectionVisibility.reviews !== false;
    }

    if (featureKey === "hero") {
      return handshake.storefrontConfig.sectionVisibility.hero !== false;
    }

    return true;
  };

  const contextValue = useMemo(
    () => ({
      tenantSlug,
      handshake,
      store,
      vertical,
      isShopEnabled,
      isDispatchEnabled,
      isEscrowEnabled,
      isFeatureEnabled,
      isLoading,
      tenantError,
    }),
    [tenantSlug, handshake, store, vertical, isShopEnabled, isDispatchEnabled, isEscrowEnabled, isLoading, tenantError]
  );

  // 1. If tenant resolution failed with an unprovisioned slug error: render dedicated 404 view
  if (tenantError) {
    return (
      <StorefrontTenantContext.Provider value={contextValue}>
        <UnprovisionedStorefrontErrorView error={tenantError} />
      </StorefrontTenantContext.Provider>
    );
  }

  // 2. While resolving tenant credentials: display smooth loading screen (NO mock pictures flash)
  if (tenantSlug && (isLoading || !handshake)) {
    return (
      <StorefrontTenantContext.Provider value={contextValue}>
        <StorefrontLoadingScreen tenantSlug={tenantSlug} />
      </StorefrontTenantContext.Provider>
    );
  }

  // 3. For tenant workspaces before client mount: keep displaying loading screen
  if (tenantSlug && !isMounted) {
    return (
      <StorefrontTenantContext.Provider value={contextValue}>
        <StorefrontLoadingScreen tenantSlug={tenantSlug} />
      </StorefrontTenantContext.Provider>
    );
  }

  return (
    <StorefrontTenantContext.Provider value={contextValue}>
      {children}
    </StorefrontTenantContext.Provider>
  );
}

export function useStorefrontTenant() {
  const context = useContext(StorefrontTenantContext);
  if (!context) {
    throw new Error("useStorefrontTenant must be used within a StorefrontTenantProvider");
  }
  return context;
}
