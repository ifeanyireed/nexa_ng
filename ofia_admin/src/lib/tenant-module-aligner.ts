import { neon } from "@neondatabase/serverless";
import { MASTER_CONNECTION_STRING, getTenantDatabaseConfig, invalidateTenantDbCache } from "./tenant-db-resolver";
import { randomUUID } from "crypto";

const USER_SERVICE_DB_URL =
  process.env.USERS_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "";

export interface TenantModulePreset {
  erpModules: Record<string, boolean>;
  shopSubModules: Record<string, boolean>;
  mobilitySubModules: Record<string, boolean>;
  socialSubModules: Record<string, boolean>;
  voiceSubModules: Record<string, boolean>;
  aecSubModules: Record<string, boolean>;
}

export const SUPER_ADMIN_MODULE_KEYS = [
  "ai",
  "crm",
  "social",
  "marketplace",
  "shop",
  "accounting",
  "hr",
  "workforce",
  "strategy",
  "aec",
  "mobility",
  "dispatch",
  "users",
] as const;

export const SHOP_SUB_MODULE_KEYS = [
  "pos",
  "inventory",
  "catalog",
  "services",
  "orders",
  "store",
  "referrals",
] as const;

export const MOBILITY_SUB_MODULE_KEYS = [
  "ops",
  "vehicles",
  "drivers",
  "maintenance",
  "routes",
  "finance",
  "shuttle",
  "interstate",
  "on_demand",
  "rental",
  "school",
  "staff",
  "mobility_ops",
  "dispatch_ops",
] as const;

export const SOCIAL_SUB_MODULE_KEYS = [
  "social_accounts",
  "social_calendar",
  "social_catalog_sync",
  "social_inbox",
  "social_automation",
  "social_ai_studio",
  "social_media_kit",
  "social_approvals",
  "social_strategy_sync",
  "social_roi_accounting",
  "social_listening",
  "social_analytics",
  "social_creators",
  "social_link_in_bio",
  "social_advocacy",
] as const;

export const VOICE_SUB_MODULE_KEYS = [
  "voice_agents",
  "voice_knowledge",
  "voice_workflows",
  "voice_telephony",
  "voice_campaigns",
  "voice_calls",
  "voice_analytics",
  "voice_demos",
] as const;

export const AEC_SUB_MODULE_KEYS = [
  "aec_projects",
  "aec_drawings",
  "aec_fees",
  "aec_site",
  "aec_ipcs",
  "aec_utilization",
  "aec_consultants",
  "aec_compliance",
  "aec_client_portal",
] as const;

export function buildAecSubModuleDefaults(mode: boolean | "growth"): Record<string, boolean> {
  if (mode === "growth") {
    return {
      aec_projects: true,
      aec_drawings: false,
      aec_fees: true,
      aec_site: true,
      aec_ipcs: false,
      aec_utilization: true,
      aec_consultants: false,
      aec_compliance: false,
      aec_client_portal: false,
    };
  }
  const result: Record<string, boolean> = {};
  for (const key of AEC_SUB_MODULE_KEYS) {
    result[key] = Boolean(mode);
  }
  return result;
}

export function buildVoiceSubModuleDefaults(mode: boolean | "growth"): Record<string, boolean> {
  if (mode === "growth") {
    return {
      voice_agents: true,
      voice_knowledge: true,
      voice_workflows: false,
      voice_telephony: true,
      voice_campaigns: false,
      voice_calls: true,
      voice_analytics: false,
      voice_demos: true,
    };
  }
  const result: Record<string, boolean> = {};
  for (const key of VOICE_SUB_MODULE_KEYS) {
    result[key] = Boolean(mode);
  }
  return result;
}

export function buildSocialSubModuleDefaults(mode: boolean | "growth"): Record<string, boolean> {
  if (mode === "growth") {
    return {
      social_accounts: true,
      social_calendar: true,
      social_catalog_sync: true,
      social_inbox: true,
      social_automation: true,
      social_ai_studio: true,
      social_media_kit: true,
      social_approvals: true,
      social_strategy_sync: false,
      social_roi_accounting: false,
      social_listening: false,
      social_analytics: true,
      social_creators: false,
      social_link_in_bio: true,
      social_advocacy: false,
    };
  }
  const result: Record<string, boolean> = {};
  for (const key of SOCIAL_SUB_MODULE_KEYS) {
    result[key] = Boolean(mode);
  }
  return result;
}

export const ALL_ROLES = [
  "tenant_provision",
  "admin",
  "md",
  "general_manager",
  "manager",
  "employee",
  "hr",
  "accountant",
  "marketer",
  "sales_closer",
  "dispatcher",
] as const;

/**
 * Derives default module access based on the tenant's business vertical and optional subscription plan tier.
 */
export function getDefaultModulesForVertical(vertical: string = "retail", planTier?: string): TenantModulePreset {
  const norm = (vertical || "retail").toLowerCase().trim();
  const normTier = (planTier || "").toUpperCase().trim();

  const isAecVertical =
    norm === "architecture" ||
    norm === "engineering" ||
    norm === "construction" ||
    norm === "professional_services";

  // When a planTier is explicitly provided, gate advanced modules by tier
  if (normTier === "FREE_TRIAL" || normTier === "STARTER") {
    const isMobility = norm === "cars" || norm === "logistics" || norm === "transport" || norm === "fleet";
    return {
      erpModules: {
        ai: false,
        crm: true,
        social: false,
        marketplace: true,
        shop: !isMobility && !isAecVertical,
        accounting: false,
        hr: false,
        workforce: false,
        strategy: false,
        aec: false,
        users: true,
        mobility: isMobility,
        dispatch: isMobility,
      },
      shopSubModules: {
        pos: !isMobility,
        inventory: !isMobility,
        catalog: !isMobility,
        services: false,
        orders: !isMobility,
        store: !isMobility,
        referrals: false,
        storefront_dispatch: !isMobility,
        storefront_escrow: !isMobility,
      },
      mobilitySubModules: {
        ops: isMobility,
        vehicles: isMobility,
        drivers: isMobility,
        maintenance: isMobility,
        routes: isMobility,
        finance: false,
        shuttle: false,
        interstate: false,
        on_demand: isMobility,
        rental: isMobility,
        school: false,
        staff: false,
        mobility_ops: isMobility,
        dispatch_ops: isMobility,
      },
      socialSubModules: buildSocialSubModuleDefaults(false),
      voiceSubModules: buildVoiceSubModuleDefaults(false),
      aecSubModules: buildAecSubModuleDefaults(false),
    };
  }

  if (normTier === "GROWTH") {
    const isMobility = norm === "cars" || norm === "logistics" || norm === "transport" || norm === "fleet";
    return {
      erpModules: {
        ai: true,
        crm: true,
        social: true,
        marketplace: true,
        shop: !isMobility && !isAecVertical,
        accounting: true,
        hr: true,
        workforce: false,
        strategy: true,
        aec: isAecVertical,
        users: true,
        mobility: isMobility,
        dispatch: isMobility,
      },
      shopSubModules: {
        pos: !isMobility,
        inventory: !isMobility,
        catalog: !isMobility,
        services: !isMobility,
        orders: !isMobility,
        store: !isMobility,
        referrals: false,
        storefront_dispatch: !isMobility,
        storefront_escrow: !isMobility,
      },
      mobilitySubModules: {
        ops: isMobility,
        vehicles: isMobility,
        drivers: isMobility,
        maintenance: isMobility,
        routes: isMobility,
        finance: isMobility,
        shuttle: false,
        interstate: false,
        on_demand: isMobility,
        rental: isMobility,
        school: false,
        staff: false,
        mobility_ops: isMobility,
        dispatch_ops: isMobility,
      },
      socialSubModules: buildSocialSubModuleDefaults("growth"),
      voiceSubModules: buildVoiceSubModuleDefaults("growth"),
      aecSubModules: buildAecSubModuleDefaults(isAecVertical ? "growth" : false),
    };
  }

  if (normTier === "SCALE" || normTier === "ENTERPRISE") {
    const isMobility = norm === "cars" || norm === "logistics" || norm === "transport" || norm === "fleet";
    return {
      erpModules: {
        ai: true,
        crm: true,
        social: true,
        marketplace: true,
        shop: !isAecVertical,
        accounting: true,
        hr: true,
        workforce: true,
        strategy: true,
        aec: true,
        users: true,
        mobility: isMobility || normTier === "ENTERPRISE",
        dispatch: true,
      },
      shopSubModules: {
        pos: true,
        inventory: true,
        catalog: true,
        services: true,
        orders: true,
        store: true,
        referrals: true,
        storefront_dispatch: true,
        storefront_escrow: true,
      },
      mobilitySubModules: {
        ops: isMobility || normTier === "ENTERPRISE",
        vehicles: isMobility || normTier === "ENTERPRISE",
        drivers: isMobility || normTier === "ENTERPRISE",
        maintenance: isMobility || normTier === "ENTERPRISE",
        routes: isMobility || normTier === "ENTERPRISE",
        finance: isMobility || normTier === "ENTERPRISE",
        shuttle: isMobility || normTier === "ENTERPRISE",
        interstate: isMobility || normTier === "ENTERPRISE",
        on_demand: isMobility || normTier === "ENTERPRISE",
        rental: isMobility || normTier === "ENTERPRISE",
        school: isMobility || normTier === "ENTERPRISE",
        staff: isMobility || normTier === "ENTERPRISE",
        mobility_ops: isMobility || normTier === "ENTERPRISE",
        dispatch_ops: true,
      },
      socialSubModules: buildSocialSubModuleDefaults(true),
      voiceSubModules: buildVoiceSubModuleDefaults(true),
      aecSubModules: buildAecSubModuleDefaults(true),
    };
  }

  // Retail, fashion, food, lifestyle & consumer service workspaces
  if (
    norm === "fashion" ||
    norm === "retail" ||
    norm === "supermarket" ||
    norm === "restaurant" ||
    norm === "beauty" ||
    norm === "home-services" ||
    norm === "health-wellness" ||
    norm === "services"
  ) {
    return {
      erpModules: {
        ai: true,
        crm: true,
        social: true,
        marketplace: true,
        shop: true,
        accounting: true,
        hr: true,
        workforce: true,
        strategy: true,
        aec: false,
        users: true,
        mobility: false,
        dispatch: false,
      },
      shopSubModules: {
        pos: true,
        inventory: true,
        catalog: true,
        services: true,
        orders: true,
        store: true,
        referrals: true,
        storefront_dispatch: true,
        storefront_escrow: true,
      },
      mobilitySubModules: {
        ops: false,
        vehicles: false,
        drivers: false,
        maintenance: false,
        routes: false,
        finance: false,
        shuttle: false,
        interstate: false,
        on_demand: false,
        rental: false,
        school: false,
        staff: false,
        mobility_ops: false,
        dispatch_ops: false,
      },
      socialSubModules: buildSocialSubModuleDefaults(true),
      voiceSubModules: buildVoiceSubModuleDefaults(true),
      aecSubModules: buildAecSubModuleDefaults(false),
    };
  }

  // Transportation, automotive, logistics & fleet dispatch workspaces
  if (norm === "cars" || norm === "logistics" || norm === "transport" || norm === "fleet") {
    return {
      erpModules: {
        ai: true,
        crm: true,
        social: true,
        marketplace: true,
        shop: false,
        accounting: true,
        hr: true,
        workforce: true,
        strategy: true,
        aec: false,
        users: true,
        mobility: true,
        dispatch: true,
      },
      shopSubModules: {
        pos: false,
        inventory: false,
        catalog: false,
        services: false,
        orders: false,
        store: false,
        referrals: false,
      },
      mobilitySubModules: {
        ops: true,
        vehicles: true,
        drivers: true,
        maintenance: true,
        routes: true,
        finance: true,
        shuttle: true,
        interstate: true,
        on_demand: true,
        rental: true,
        school: true,
        staff: true,
        mobility_ops: true,
        dispatch_ops: true,
      },
      socialSubModules: buildSocialSubModuleDefaults(true),
      voiceSubModules: buildVoiceSubModuleDefaults(true),
      aecSubModules: buildAecSubModuleDefaults(false),
    };
  }

  // Architecture, Engineering, Construction & Professional Services workspaces
  if (isAecVertical) {
    return {
      erpModules: {
        ai: true,
        crm: true,
        social: true,
        marketplace: false,
        shop: false,
        accounting: true,
        hr: true,
        workforce: true,
        strategy: true,
        aec: true,
        users: true,
        mobility: false,
        dispatch: false,
      },
      shopSubModules: {
        pos: false,
        inventory: false,
        catalog: false,
        services: false,
        orders: false,
        store: false,
        referrals: false,
      },
      mobilitySubModules: {
        ops: false,
        vehicles: false,
        drivers: false,
        maintenance: false,
        routes: false,
        finance: false,
        shuttle: false,
        interstate: false,
        on_demand: false,
        rental: false,
        school: false,
        staff: false,
        mobility_ops: false,
        dispatch_ops: false,
      },
      socialSubModules: buildSocialSubModuleDefaults(true),
      voiceSubModules: buildVoiceSubModuleDefaults(true),
      aecSubModules: buildAecSubModuleDefaults(true),
    };
  }

  // Generic enterprise fallback (shop-enabled, transport-disabled)
  return {
    erpModules: {
      ai: true,
      crm: true,
      social: true,
      marketplace: true,
      shop: true,
      accounting: true,
      hr: true,
      workforce: true,
      aec: false,
      users: true,
      mobility: false,
      dispatch: false,
    },
    shopSubModules: {
      pos: true,
      inventory: true,
      catalog: true,
      services: true,
      orders: true,
      store: true,
      referrals: true,
      storefront_dispatch: true,
      storefront_escrow: true,
    },
    mobilitySubModules: {
      ops: false,
      vehicles: false,
      drivers: false,
      maintenance: false,
      routes: false,
      finance: false,
      shuttle: false,
      interstate: false,
      on_demand: false,
      rental: false,
      school: false,
      staff: false,
      mobility_ops: false,
      dispatch_ops: false,
    },
    socialSubModules: buildSocialSubModuleDefaults(true),
    voiceSubModules: buildVoiceSubModuleDefaults(true),
    aecSubModules: buildAecSubModuleDefaults(false),
  };
}

/**
 * Ensures the TenantRolePermission table and index exist in a given database.
 */
async function ensureRBACTable(targetSql: any) {
  await targetSql`
    CREATE TABLE IF NOT EXISTS "TenantRolePermission" (
      id VARCHAR(191) PRIMARY KEY,
      "tenantId" VARCHAR(191) NOT NULL,
      role VARCHAR(50) NOT NULL,
      "moduleKey" VARCHAR(100) NOT NULL,
      "isEnabled" BOOLEAN NOT NULL DEFAULT true,
      "allowedActions" JSON DEFAULT '[]'::json,
      "createdAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
  `;

  await targetSql`
    CREATE UNIQUE INDEX IF NOT EXISTS tenant_role_module_uniq 
    ON "TenantRolePermission" ("tenantId", role, "moduleKey");
  `;
}

/**
 * Builds the granular role-by-role RBAC permission matrix for a tenant.
 */
function buildRoleMatrix(
  tenantSlug: string,
  erpModules: Record<string, boolean>,
  shopSubs: Record<string, boolean>,
  mobilitySubs: Record<string, boolean>,
  socialSubs: Record<string, boolean>,
  voiceSubs: Record<string, boolean> = buildVoiceSubModuleDefaults(true),
  aecSubs: Record<string, boolean> = buildAecSubModuleDefaults(false)
): Array<{ id: string; tenantId: string; role: string; moduleKey: string; isEnabled: boolean }> {
  const records: Array<{ id: string; tenantId: string; role: string; moduleKey: string; isEnabled: boolean }> = [];

  const isShopActive = Boolean(erpModules.shop);
  const isMobilityActive = Boolean(erpModules.mobility);
  const isDispatchActive = Boolean(erpModules.dispatch);
  const isCrmActive = Boolean(erpModules.crm);
  const isSocialActive = Boolean(erpModules.social);
  const isAccountingActive = Boolean(erpModules.accounting);
  const isHrActive = Boolean(erpModules.hr);
  const isWorkforceActive = Boolean(erpModules.workforce);
  const isStrategyActive = Boolean(erpModules.strategy);
  const isAecActive = Boolean(erpModules.aec);
  const isAiActive = Boolean(erpModules.ai);
  const isMarketplaceActive = Boolean(erpModules.marketplace);
  const isUsersActive = Boolean(erpModules.users);

  // All module keys to evaluate
  const allModuleKeys: string[] = [
    ...SUPER_ADMIN_MODULE_KEYS,
    ...SHOP_SUB_MODULE_KEYS,
    ...MOBILITY_SUB_MODULE_KEYS,
    ...SOCIAL_SUB_MODULE_KEYS,
    ...VOICE_SUB_MODULE_KEYS,
    ...AEC_SUB_MODULE_KEYS,
    "sales_closer",
    "employee",
    "manager",
    "md",
    "mission",
    "overview",
  ];

  ALL_ROLES.forEach((role) => {
    allModuleKeys.forEach((key) => {
      let isEnabled = false;

      // 1. Super Admin baseline ('tenant_provision') and Tenant Administrator ('admin')
      if (role === "tenant_provision" || role === "admin") {
        if (key === "mission" || key === "overview") {
          isEnabled = true;
        } else if (key === "shop") {
          isEnabled = isShopActive;
        } else if (key === "mobility") {
          isEnabled = isMobilityActive;
        } else if (key === "dispatch") {
          isEnabled = isDispatchActive;
        } else if (key === "crm") {
          isEnabled = isCrmActive;
        } else if (key === "social") {
          isEnabled = isSocialActive;
        } else if (key === "accounting") {
          isEnabled = isAccountingActive;
        } else if (key === "hr") {
          isEnabled = isHrActive;
        } else if (key === "workforce") {
          isEnabled = isWorkforceActive;
        } else if (key === "strategy") {
          isEnabled = isStrategyActive;
        } else if (key === "aec") {
          isEnabled = isAecActive;
        } else if (AEC_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAecActive && Boolean(aecSubs[key]);
        } else if (key === "ai") {
          isEnabled = isAiActive;
        } else if (VOICE_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAiActive && Boolean(voiceSubs[key]);
        } else if (key === "marketplace") {
          isEnabled = isMarketplaceActive;
        } else if (key === "users") {
          isEnabled = isUsersActive;
        } else if (key === "sales_closer") {
          isEnabled = isCrmActive;
        } else if (key === "mobility_ops") {
          isEnabled = isMobilityActive;
        } else if (key === "dispatch_ops") {
          isEnabled = isDispatchActive;
        } else if (SHOP_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isShopActive && Boolean(shopSubs[key]);
        } else if (MOBILITY_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isMobilityActive && Boolean(mobilitySubs[key]);
        } else if (SOCIAL_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isSocialActive && Boolean(socialSubs[key]);
        } else if (VOICE_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAiActive && Boolean(voiceSubs[key]);
        } else if (key === "employee" || key === "manager" || key === "md") {
          isEnabled = isUsersActive;
        }
      } else if (role === "md") {
        // MD Executive Role
        if (key === "mission" || key === "overview") {
          isEnabled = true;
        } else if (key === "md" || key === "employee" || key === "manager") {
          isEnabled = isUsersActive;
        } else if (key === "accounting") {
          isEnabled = isAccountingActive;
        } else if (key === "hr") {
          isEnabled = isHrActive;
        } else if (key === "workforce") {
          isEnabled = isWorkforceActive;
        } else if (key === "strategy") {
          isEnabled = isStrategyActive;
        } else if (key === "aec") {
          isEnabled = isAecActive;
        } else if (AEC_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAecActive && Boolean(aecSubs[key]);
        } else if (key === "crm") {
          isEnabled = isCrmActive;
        } else if (key === "social") {
          isEnabled = isSocialActive;
        } else if (SOCIAL_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isSocialActive && Boolean(socialSubs[key]);
        } else if (VOICE_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAiActive && Boolean(voiceSubs[key]);
        } else if (key === "shop") {
          isEnabled = isShopActive;
        } else if (key === "mobility" || key === "mobility_ops") {
          isEnabled = isMobilityActive;
        }
      } else if (role === "general_manager") {
        // General Manager (Primary owner of Strategy & Operations)
        if (key === "mission" || key === "overview") {
          isEnabled = true;
        } else if (key === "strategy") {
          isEnabled = isStrategyActive;
        } else if (key === "aec") {
          isEnabled = isAecActive;
        } else if (AEC_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAecActive && Boolean(aecSubs[key]);
        } else if (key === "employee" || key === "manager") {
          isEnabled = isUsersActive;
        } else if (key === "accounting") {
          isEnabled = isAccountingActive;
        } else if (key === "hr") {
          isEnabled = isHrActive;
        } else if (key === "crm") {
          isEnabled = isCrmActive;
        } else if (key === "social") {
          isEnabled = isSocialActive;
        } else if (SOCIAL_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isSocialActive && Boolean(socialSubs[key]);
        } else if (VOICE_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAiActive && Boolean(voiceSubs[key]);
        }
      } else if (role === "manager") {
        // Line Manager
        if (key === "mission") {
          isEnabled = true;
        } else if (key === "strategy") {
          isEnabled = isStrategyActive;
        } else if (key === "aec") {
          isEnabled = isAecActive;
        } else if (AEC_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAecActive && Boolean(aecSubs[key]);
        } else if (key === "manager" || key === "employee") {
          isEnabled = isUsersActive;
        } else if (key === "hr") {
          isEnabled = isHrActive;
        } else if (key === "workforce") {
          isEnabled = isWorkforceActive;
        } else if (key === "social") {
          isEnabled = isSocialActive;
        } else if (SOCIAL_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isSocialActive && Boolean(socialSubs[key]);
        } else if (VOICE_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAiActive && Boolean(voiceSubs[key]);
        }
      } else if (role === "accountant") {
        // Chief Accountant
        if (key === "mission") {
          isEnabled = true;
        } else if (key === "strategy") {
          isEnabled = isStrategyActive;
        } else if (key === "aec") {
          isEnabled = isAecActive;
        } else if (AEC_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAecActive && Boolean(aecSubs[key]);
        } else if (key === "employee") {
          isEnabled = isUsersActive;
        } else if (key === "accounting") {
          isEnabled = isAccountingActive;
        } else if (key === "orders" || key === "store") {
          isEnabled = isShopActive;
        } else if (key === "social_roi_accounting") {
          isEnabled = isSocialActive && Boolean(socialSubs.social_roi_accounting);
        } else if (key === "voice_analytics") {
          isEnabled = isAiActive && Boolean(voiceSubs.voice_analytics);
        }
      } else if (role === "hr") {
        // HR Director
        if (key === "mission" || key === "hr") {
          isEnabled = true;
        } else if (key === "strategy") {
          isEnabled = isStrategyActive;
        } else if (key === "aec") {
          isEnabled = isAecActive;
        } else if (AEC_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAecActive && Boolean(aecSubs[key]);
        } else if (key === "workforce") {
          isEnabled = isWorkforceActive;
        } else if (key === "users" || key === "employee") {
          isEnabled = isUsersActive;
        }
      } else if (role === "sales_closer") {
        // Sales Closer Portal
        if (key === "mission") {
          isEnabled = true;
        } else if (key === "employee") {
          isEnabled = isUsersActive;
        } else if (key === "sales_closer" || key === "crm") {
          isEnabled = isCrmActive;
        } else if (key === "social_inbox") {
          isEnabled = isSocialActive && Boolean(socialSubs.social_inbox);
        } else if (key === "voice_calls") {
          isEnabled = isAiActive && Boolean(voiceSubs.voice_calls);
        }
      } else if (role === "marketer") {
        // Growth Marketer
        if (key === "mission") {
          isEnabled = true;
        } else if (key === "employee") {
          isEnabled = isUsersActive;
        } else if (key === "crm" || key === "sales_closer") {
          isEnabled = isCrmActive;
        } else if (key === "social") {
          isEnabled = isSocialActive;
        } else if (SOCIAL_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isSocialActive && Boolean(socialSubs[key]);
        } else if (VOICE_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAiActive && Boolean(voiceSubs[key]);
        } else if (key === "marketplace") {
          isEnabled = isMarketplaceActive;
        } else if (key === "ai") {
          isEnabled = isAiActive;
        } else if (VOICE_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAiActive && Boolean(voiceSubs[key]);
        }
      } else if (role === "dispatcher") {
        // Fleet Dispatcher
        if (key === "mission") {
          isEnabled = true;
        } else if (key === "employee") {
          isEnabled = isUsersActive;
        } else if (key === "dispatch" || key === "dispatch_ops") {
          isEnabled = isDispatchActive;
        } else if (key === "mobility" || key === "mobility_ops") {
          isEnabled = isMobilityActive;
        } else if (key === "social_listening") {
          isEnabled = isSocialActive && Boolean(socialSubs.social_listening);
        } else if (key === "voice_calls") {
          isEnabled = isAiActive && Boolean(voiceSubs.voice_calls);
        }
      } else if (role === "employee") {
        // General Employee
        if (key === "mission") {
          isEnabled = true;
        } else if (key === "strategy") {
          isEnabled = isStrategyActive;
        } else if (key === "aec") {
          isEnabled = isAecActive;
        } else if (AEC_SUB_MODULE_KEYS.includes(key as any)) {
          isEnabled = isAecActive && Boolean(aecSubs[key]);
        } else if (key === "employee") {
          isEnabled = isUsersActive;
        } else if (key === "social_advocacy") {
          isEnabled = isSocialActive && Boolean(socialSubs.social_advocacy);
        }
      }

      records.push({
        id: `${tenantSlug}_${role}_${key}`,
        tenantId: tenantSlug,
        role,
        moduleKey: key,
        isEnabled,
      });
    });
  });

  return records;
}

/**
 * Persists the permission records into a target PostgreSQL database.
 */
async function syncRecordsToDatabase(targetSql: any, tenantSlug: string, records: ReturnType<typeof buildRoleMatrix>) {
  await ensureRBACTable(targetSql);

  const jsonStr = JSON.stringify(records);
  await targetSql`
    INSERT INTO "TenantRolePermission" (
      id, "tenantId", role, "moduleKey", "isEnabled", "createdAt", "updatedAt"
    )
    SELECT 
      x.id,
      x."tenantId",
      x.role,
      x."moduleKey",
      x."isEnabled",
      NOW(),
      NOW()
    FROM json_to_recordset(${jsonStr}::json) AS x(
      id VARCHAR(191),
      "tenantId" VARCHAR(191),
      role VARCHAR(50),
      "moduleKey" VARCHAR(100),
      "isEnabled" BOOLEAN
    )
    ON CONFLICT ("tenantId", role, "moduleKey")
    DO UPDATE SET
      "isEnabled" = EXCLUDED."isEnabled",
      "updatedAt" = NOW();
  `;
}

/**
 * Automatically inspects a tenant's configured modules, resolves vertical alignments,
 * and forces synchronization into:
 * 1. Master platform_tenants registry (Master DB)
 * 2. Tenant's dedicated PostgreSQL database (Tenant DB)
 * 3. Central user-service database (service_users DB)
 */
let socialColumnEnsured = false;

export async function alignTenantModules(
  tenantSlug: string,
  customModules?: {
    erpModules?: Record<string, boolean>;
    shopSubModules?: Record<string, boolean>;
    mobilitySubModules?: Record<string, boolean>;
    socialSubModules?: Record<string, boolean>;
    voiceSubModules?: Record<string, boolean>;
    aecSubModules?: Record<string, boolean>;
  },
  planTierOverride?: string
): Promise<{
  success: boolean;
  tenantSlug: string;
  erpModules: Record<string, boolean>;
  shopSubModules: Record<string, boolean>;
  mobilitySubModules: Record<string, boolean>;
  socialSubModules: Record<string, boolean>;
  voiceSubModules: Record<string, boolean>;
  aecSubModules: Record<string, boolean>;
  recordsSynced: number;
}> {
  const cleanSlug = (tenantSlug || "").toLowerCase().trim();
  if (!cleanSlug) {
    throw new Error("tenantSlug parameter is required for module alignment");
  }

  const masterSql = neon(MASTER_CONNECTION_STRING);

  if (!socialColumnEnsured) {
    try {
      await masterSql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS social_sub_modules JSONB DEFAULT '{}'::jsonb;`;
      await masterSql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS voice_sub_modules JSONB DEFAULT '{}'::jsonb;`;
      await masterSql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS aec_sub_modules JSONB DEFAULT '{}'::jsonb;`;
      socialColumnEnsured = true;
    } catch {}
  }

  // 1. Fetch current tenant record from platform_tenants
  const rows = await masterSql`
    SELECT id, name, slug, vertical, plan_tier, database_url, erp_modules, shop_sub_modules, mobility_sub_modules, social_sub_modules, voice_sub_modules, aec_sub_modules
    FROM platform_tenants
    WHERE LOWER(slug) = ${cleanSlug} OR id = ${tenantSlug}
    LIMIT 1;
  `;

  if (!rows || rows.length === 0) {
    throw new Error(`Tenant '${cleanSlug}' not found in platform_tenants registry`);
  }

  const tenant = rows[0];
  const canonicalSlug = (tenant.slug || cleanSlug).toLowerCase().trim();
  const vertical = tenant.vertical || "retail";
  const effectiveTier = planTierOverride ? planTierOverride.toUpperCase().trim() : undefined;
  const defaultPreset = getDefaultModulesForVertical(vertical, effectiveTier);

  // 2. Resolve effective modules (when planTierOverride is set, use tier preset as baseline; otherwise merge existing DB config)
  let erpModules: Record<string, boolean> = effectiveTier
    ? { ...defaultPreset.erpModules, ...(customModules?.erpModules || {}) }
    : { ...defaultPreset.erpModules, ...(tenant.erp_modules || {}), ...(customModules?.erpModules || {}) };

  let shopSubModules: Record<string, boolean> = effectiveTier
    ? { ...defaultPreset.shopSubModules, ...(customModules?.shopSubModules || {}) }
    : { ...defaultPreset.shopSubModules, ...(tenant.shop_sub_modules || {}), ...(customModules?.shopSubModules || {}) };

  let mobilitySubModules: Record<string, boolean> = effectiveTier
    ? { ...defaultPreset.mobilitySubModules, ...(customModules?.mobilitySubModules || {}) }
    : { ...defaultPreset.mobilitySubModules, ...(tenant.mobility_sub_modules || {}), ...(customModules?.mobilitySubModules || {}) };

  let socialSubModules: Record<string, boolean> = effectiveTier
    ? { ...defaultPreset.socialSubModules, ...(customModules?.socialSubModules || {}) }
    : { ...defaultPreset.socialSubModules, ...(tenant.social_sub_modules || {}), ...(customModules?.socialSubModules || {}) };

  let voiceSubModules: Record<string, boolean> = effectiveTier
    ? { ...defaultPreset.voiceSubModules, ...(customModules?.voiceSubModules || {}) }
    : { ...defaultPreset.voiceSubModules, ...(tenant.voice_sub_modules || {}), ...(customModules?.voiceSubModules || {}) };

  let aecSubModules: Record<string, boolean> = effectiveTier
    ? { ...defaultPreset.aecSubModules, ...(customModules?.aecSubModules || {}) }
    : { ...defaultPreset.aecSubModules, ...(tenant.aec_sub_modules || {}), ...(customModules?.aecSubModules || {}) };

  // Guardrail: Enforce vertical boundaries if not explicitly customized
  const normVertical = vertical.toLowerCase().trim();
  if (
    (normVertical === "fashion" || normVertical === "retail" || normVertical === "supermarket") &&
    !customModules?.erpModules?.mobility &&
    effectiveTier !== "ENTERPRISE"
  ) {
    erpModules.mobility = false;
    erpModules.dispatch = false;
    Object.keys(mobilitySubModules).forEach((k) => {
      mobilitySubModules[k] = false;
    });
  }

  const tierMrrMap: Record<string, number> = {
    FREE_TRIAL: 0,
    STARTER: 25000,
    GROWTH: 75000,
    SCALE: 200000,
    ENTERPRISE: 650000,
  };
  const nextMrr = effectiveTier && tierMrrMap[effectiveTier] !== undefined ? tierMrrMap[effectiveTier] : undefined;

  // 3. Update master registry platform_tenants table
  await masterSql`
    UPDATE platform_tenants
    SET erp_modules = ${JSON.stringify(erpModules)}::jsonb,
        shop_sub_modules = ${JSON.stringify(shopSubModules)}::jsonb,
        mobility_sub_modules = ${JSON.stringify(mobilitySubModules)}::jsonb,
        social_sub_modules = ${JSON.stringify(socialSubModules)}::jsonb,
        voice_sub_modules = ${JSON.stringify(voiceSubModules)}::jsonb,
        aec_sub_modules = ${JSON.stringify(aecSubModules)}::jsonb,
        plan_tier = COALESCE(${effectiveTier || null}, plan_tier),
        mrr = COALESCE(${nextMrr ?? null}, mrr),
        updated_at = NOW()
    WHERE LOWER(slug) = ${canonicalSlug};
  `;

  // 4. Build granular permission matrix
  const permissionRecords = buildRoleMatrix(canonicalSlug, erpModules, shopSubModules, mobilitySubModules, socialSubModules, voiceSubModules, aecSubModules);

  // 5. Sync to dedicated tenant database
  const dedicatedConfig = await getTenantDatabaseConfig(canonicalSlug);
  if (dedicatedConfig && dedicatedConfig.connectionString) {
    try {
      const dedicatedSql = neon(dedicatedConfig.connectionString);
      await syncRecordsToDatabase(dedicatedSql, canonicalSlug, permissionRecords);
    } catch (err: any) {
      console.warn(`[Module Aligner] Dedicated DB sync warning for '${canonicalSlug}':`, err.message);
    }
  }

  // 6. Sync to central users database (service_users)
  try {
    const userSql = neon(USER_SERVICE_DB_URL);
    await syncRecordsToDatabase(userSql, canonicalSlug, permissionRecords);
  } catch (err: any) {
    console.warn(`[Module Aligner] Central Users DB sync warning for '${canonicalSlug}':`, err.message);
  }

  // Invalidate in-memory caches
  invalidateTenantDbCache(canonicalSlug);

  return {
    success: true,
    tenantSlug: canonicalSlug,
    erpModules,
    shopSubModules,
    mobilitySubModules,
    socialSubModules,
    voiceSubModules,
    aecSubModules,
    recordsSynced: permissionRecords.length,
  };
}

/**
 * Inspects all platform tenants and forces alignment for any tenant missing RBAC records.
 */
export async function alignAllTenants(): Promise<number> {
  const masterSql = neon(MASTER_CONNECTION_STRING);
  const rows = await masterSql`SELECT slug, vertical, database_url FROM platform_tenants;`;

  let alignedCount = 0;
  for (const t of rows) {
    try {
      await alignTenantModules(t.slug);
      alignedCount++;
    } catch (err: any) {
      console.warn(`[Module Aligner] Auto-align skipped for '${t.slug}':`, err.message);
    }
  }

  return alignedCount;
}
