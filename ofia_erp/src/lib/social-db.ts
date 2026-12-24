import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getTenantSql } from "@/lib/tenant-db-resolver";
import { getValidatedTenantSlug } from "@/lib/crm-tenant";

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

export type SocialSubModuleKey = (typeof SOCIAL_SUB_MODULE_KEYS)[number];

export interface SocialActor {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  assignedPages: string[];
}

const initializedSocialTenants = new Set<string>();
let masterSocialColumnEnsured = false;

function parseAssignedPages(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.map((x) => String(x || "").toLowerCase().trim()).filter(Boolean);
  }
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x || "").toLowerCase().trim()).filter(Boolean);
      }
    } catch {
      return val
        .split(",")
        .map((x) => x.toLowerCase().trim())
        .filter(Boolean);
    }
  }
  return [];
}

/**
 * Resolves and validates the tenant context + dedicated Neon DB for Social Media Manager routes.
 * Fails fast with HTTP 400 on missing tenant and HTTP 403 if the module/sub-module is disabled.
 */
export async function resolveSocialTenant(
  request: Request,
  body?: any,
  requiredSubModule?: SocialSubModuleKey
): Promise<
  | { ok: true; tenantSlug: string; sql: any }
  | { ok: false; response: NextResponse }
> {
  const url = new URL(request.url);
  const rawTenant =
    request.headers.get("x-tenant-slug") ||
    url.searchParams.get("tenant") ||
    url.searchParams.get("slug") ||
    body?.tenantSlug ||
    body?.tenant_slug ||
    getValidatedTenantSlug(request, body);

  if (!rawTenant || rawTenant.toLowerCase().trim() === "default") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          error: "tenant parameter is required for multi-tenant isolation",
        },
        { status: 400 }
      ),
    };
  }

  const tenantSlug = rawTenant.toLowerCase().trim();

  const masterUrl =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    "";

  if (masterUrl) {
    try {
      const masterSql = neon(masterUrl);
      if (!masterSocialColumnEnsured) {
        try {
          await masterSql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS social_sub_modules JSONB DEFAULT '{}'::jsonb;`;
          masterSocialColumnEnsured = true;
        } catch {}
      }

      const rows = await masterSql`
        SELECT erp_modules, social_sub_modules
        FROM platform_tenants
        WHERE LOWER(slug) = ${tenantSlug}
        LIMIT 1;
      `;

      if (rows.length > 0) {
        const erpModules = rows[0].erp_modules;
        const socialSubs = rows[0].social_sub_modules;

        if (erpModules && erpModules.social === false) {
          return {
            ok: false,
            response: NextResponse.json(
              {
                success: false,
                error: "Social Media Manager module is not provisioned for this tenant.",
              },
              { status: 403 }
            ),
          };
        }

        if (
          requiredSubModule &&
          socialSubs &&
          typeof socialSubs === "object" &&
          socialSubs[requiredSubModule] === false
        ) {
          return {
            ok: false,
            response: NextResponse.json(
              {
                success: false,
                error: `Sub-module '${requiredSubModule}' is disabled for this tenant.`,
              },
              { status: 403 }
            ),
          };
        }
      }
    } catch {
      // Master check non-fatal if registry table not reachable in isolated unit tests
    }
  }

  try {
    const sql = await getTenantSql(tenantSlug);
    await ensureSocialTables(sql, tenantSlug);
    return { ok: true, tenantSlug, sql };
  } catch (err: any) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: err?.message || "Failed to initialize Social database" },
        { status: 500 }
      ),
    };
  }
}

/**
 * Resolves the acting ERP user from headers/body and verifies against the tenant's User table when present.
 */
export async function resolveSocialActor(
  request: Request,
  sql: any,
  tenantSlug: string,
  body?: any
): Promise<SocialActor> {
  const headerId = request.headers.get("x-actor-id") || body?.actorId || "";
  const headerEmail = (request.headers.get("x-actor-email") || body?.actorEmail || "")
    .toLowerCase()
    .trim();
  const headerName = request.headers.get("x-actor-name") || body?.actorName || "";
  const headerRole = (request.headers.get("x-actor-role") || body?.actorRole || "employee")
    .toLowerCase()
    .trim();
  const headerDept = request.headers.get("x-actor-department") || body?.actorDepartment || "";

  if (headerId || headerEmail) {
    try {
      const rows = headerEmail
        ? await sql`
            SELECT id, name, email, role, COALESCE(department, '') AS department, COALESCE("assignedPages", '[]'::jsonb) AS "assignedPages"
            FROM "User"
            WHERE LOWER("tenantSlug") = ${tenantSlug}
              AND LOWER(email) = ${headerEmail}
            LIMIT 1;
          `
        : await sql`
            SELECT id, name, email, role, COALESCE(department, '') AS department, COALESCE("assignedPages", '[]'::jsonb) AS "assignedPages"
            FROM "User"
            WHERE LOWER("tenantSlug") = ${tenantSlug}
              AND id = ${headerId}
            LIMIT 1;
          `;
      if (rows && rows.length > 0) {
        const u = rows[0];
        return {
          id: String(u.id),
          name: String(u.name || headerName || "Staff"),
          email: String(u.email || headerEmail),
          role: String(u.role || headerRole).toLowerCase().trim(),
          department: String(u.department || headerDept),
          assignedPages: parseAssignedPages(u.assignedPages),
        };
      }
    } catch {
      // "User" table may reside in service_users; fall through to header context
    }
  }

  return {
    id: String(headerId || "system"),
    name: String(headerName || "Staff"),
    email: headerEmail,
    role: headerRole || "employee",
    department: String(headerDept || ""),
    assignedPages: [],
  };
}

/**
 * Enforces RBAC access for Social Media Manager and scoped sub-modules.
 */
export function canAccessSocialSubModule(
  actor: SocialActor,
  subModule?: SocialSubModuleKey
): boolean {
  const r = (actor.role || "").toLowerCase().trim();
  if (["admin", "md", "general_manager", "manager", "marketer"].includes(r)) {
    return true;
  }
  if (actor.assignedPages.includes("social")) {
    return true;
  }
  if (subModule && actor.assignedPages.includes(subModule)) {
    return true;
  }

  if (r === "sales_closer" && subModule === "social_inbox") return true;
  if (
    ["accountant", "accounts_payable", "accounts_receivable"].includes(r) &&
    subModule === "social_roi_accounting"
  ) {
    return true;
  }
  if (r === "dispatcher" && subModule === "social_listening") return true;
  if (r === "employee" && subModule === "social_advocacy") return true;

  return false;
}

/**
 * Idempotently creates all 16 per-tenant Social Media Manager tables and composite indexes.
 */
export async function ensureSocialTables(sql: any, tenantSlug: string): Promise<void> {
  const key = tenantSlug.toLowerCase().trim();
  if (initializedSocialTenants.has(key)) return;

  await sql`
    CREATE TABLE IF NOT EXISTS social_brands (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      name VARCHAR(255) NOT NULL,
      slug VARCHAR(191) NOT NULL,
      tagline TEXT DEFAULT '',
      industry VARCHAR(100) DEFAULT '',
      logo_url TEXT DEFAULT '',
      primary_color VARCHAR(32) DEFAULT '#E11D48',
      secondary_color VARCHAR(32) DEFAULT '#0F172A',
      tone_of_voice VARCHAR(64) DEFAULT 'professional',
      default_hashtags TEXT DEFAULT '',
      website_url TEXT DEFAULT '',
      is_default BOOLEAN NOT NULL DEFAULT FALSE,
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_social_brands_slug_uniq ON social_brands(LOWER(tenant_slug), LOWER(slug));`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_brands_tenant_status ON social_brands(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_accounts (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      brand_id VARCHAR(191) DEFAULT '',
      platform VARCHAR(32) NOT NULL,
      external_account_id VARCHAR(191) NOT NULL,
      account_handle VARCHAR(191) NOT NULL DEFAULT '',
      display_name VARCHAR(255) NOT NULL DEFAULT '',
      avatar_url TEXT DEFAULT '',
      access_token_enc TEXT NOT NULL DEFAULT '',
      refresh_token_enc TEXT NOT NULL DEFAULT '',
      token_expires_at TIMESTAMPTZ DEFAULT NULL,
      scopes JSONB DEFAULT '[]'::jsonb,
      status VARCHAR(32) NOT NULL DEFAULT 'connected',
      last_synced_at TIMESTAMPTZ DEFAULT NULL,
      last_error TEXT DEFAULT '',
      metadata JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`ALTER TABLE social_accounts ADD COLUMN IF NOT EXISTS brand_id VARCHAR(191) DEFAULT '';`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_social_accounts_uniq ON social_accounts(LOWER(tenant_slug), platform, external_account_id);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_accounts_tenant_status ON social_accounts(LOWER(tenant_slug), status);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_accounts_tenant_brand ON social_accounts(LOWER(tenant_slug), brand_id);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_assets (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      title VARCHAR(255) NOT NULL DEFAULT '',
      cloudinary_public_id VARCHAR(255) DEFAULT '',
      media_url TEXT NOT NULL,
      media_type VARCHAR(32) NOT NULL DEFAULT 'image',
      aspect_variants JSONB DEFAULT '{}'::jsonb,
      brand_kit_config JSONB DEFAULT '{}'::jsonb,
      linked_shop_sku VARCHAR(191) DEFAULT '',
      uploaded_by VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_assets_tenant_created ON social_assets(LOWER(tenant_slug), created_at DESC);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_assets_tenant_sku ON social_assets(LOWER(tenant_slug), linked_shop_sku);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_posts (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      title VARCHAR(255) DEFAULT '',
      caption TEXT NOT NULL DEFAULT '',
      media_asset_ids JSONB DEFAULT '[]'::jsonb,
      target_account_ids JSONB DEFAULT '[]'::jsonb,
      platform_overrides JSONB DEFAULT '{}'::jsonb,
      post_type VARCHAR(32) NOT NULL DEFAULT 'feed',
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      scheduled_at TIMESTAMPTZ DEFAULT NULL,
      published_at TIMESTAMPTZ DEFAULT NULL,
      external_post_ids JSONB DEFAULT '{}'::jsonb,
      linked_shop_skus JSONB DEFAULT '[]'::jsonb,
      utm_campaign VARCHAR(191) DEFAULT '',
      utm_params JSONB DEFAULT '{}'::jsonb,
      strategy_campaign_id VARCHAR(191) DEFAULT '',
      strategy_deliverable_id VARCHAR(191) DEFAULT '',
      ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
      author_id VARCHAR(191) DEFAULT '',
      retry_count INT NOT NULL DEFAULT 0,
      last_error TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_posts_tenant_status ON social_posts(LOWER(tenant_slug), status, scheduled_at);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_posts_tenant_strategy ON social_posts(LOWER(tenant_slug), strategy_campaign_id);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_post_approvals (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      post_id VARCHAR(191) NOT NULL,
      reviewer_id VARCHAR(191) NOT NULL DEFAULT '',
      reviewer_role VARCHAR(64) NOT NULL DEFAULT '',
      decision VARCHAR(32) NOT NULL,
      comment TEXT DEFAULT '',
      version_snapshot JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_approvals_tenant_post ON social_post_approvals(LOWER(tenant_slug), post_id, created_at DESC);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_inbox_messages (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      account_id VARCHAR(191) NOT NULL,
      platform VARCHAR(32) NOT NULL,
      message_type VARCHAR(32) NOT NULL DEFAULT 'dm',
      external_thread_id VARCHAR(191) DEFAULT '',
      external_message_id VARCHAR(191) NOT NULL,
      sender_handle VARCHAR(191) DEFAULT '',
      sender_name VARCHAR(255) DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      direction VARCHAR(16) NOT NULL DEFAULT 'inbound',
      sentiment VARCHAR(32) NOT NULL DEFAULT 'neutral',
      assigned_to_user_id VARCHAR(191) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'open',
      crm_lead_id VARCHAR(191) DEFAULT '',
      shop_order_id VARCHAR(191) DEFAULT '',
      sla_due_at TIMESTAMPTZ DEFAULT NULL,
      replied_at TIMESTAMPTZ DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_social_inbox_uniq ON social_inbox_messages(LOWER(tenant_slug), platform, external_message_id);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_inbox_tenant_status ON social_inbox_messages(LOWER(tenant_slug), status, sla_due_at);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_inbox_tenant_assignee ON social_inbox_messages(LOWER(tenant_slug), assigned_to_user_id);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_automation_rules (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      name VARCHAR(255) NOT NULL,
      account_id VARCHAR(191) DEFAULT '',
      trigger_surface VARCHAR(32) NOT NULL DEFAULT 'both',
      keywords JSONB DEFAULT '[]'::jsonb,
      match_mode VARCHAR(16) NOT NULL DEFAULT 'contains',
      public_reply_template TEXT DEFAULT '',
      dm_reply_template TEXT DEFAULT '',
      linked_shop_sku VARCHAR(191) DEFAULT '',
      storefront_checkout_url TEXT DEFAULT '',
      assign_to_closer_id VARCHAR(191) DEFAULT '',
      cooldown_minutes INT NOT NULL DEFAULT 60,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      trigger_count INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_auto_tenant_active ON social_automation_rules(LOWER(tenant_slug), is_active, account_id);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_bio_pages (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      slug VARCHAR(191) NOT NULL,
      headline VARCHAR(255) DEFAULT '',
      bio_text TEXT DEFAULT '',
      theme_config JSONB DEFAULT '{}'::jsonb,
      auto_sync_shop BOOLEAN NOT NULL DEFAULT TRUE,
      auto_sync_deals BOOLEAN NOT NULL DEFAULT TRUE,
      auto_sync_careers BOOLEAN NOT NULL DEFAULT FALSE,
      crm_lead_form_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      is_published BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_social_bio_pages_uniq ON social_bio_pages(LOWER(tenant_slug), slug);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_bio_links (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      bio_page_id VARCHAR(191) NOT NULL,
      block_type VARCHAR(32) NOT NULL DEFAULT 'custom_link',
      title VARCHAR(255) NOT NULL,
      target_url TEXT NOT NULL,
      reference_id VARCHAR(191) DEFAULT '',
      utm_source VARCHAR(100) DEFAULT 'social',
      utm_medium VARCHAR(100) DEFAULT 'bio',
      utm_campaign VARCHAR(191) DEFAULT '',
      sort_order INT NOT NULL DEFAULT 0,
      click_count INT NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_bio_links_tenant_page ON social_bio_links(LOWER(tenant_slug), bio_page_id, sort_order);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_listening_monitors (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      name VARCHAR(255) NOT NULL,
      monitor_type VARCHAR(32) NOT NULL DEFAULT 'keyword',
      query_terms JSONB DEFAULT '[]'::jsonb,
      platforms JSONB DEFAULT '[]'::jsonb,
      auto_escalate_negative BOOLEAN NOT NULL DEFAULT TRUE,
      escalation_target_role VARCHAR(32) NOT NULL DEFAULT 'manager',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_listen_tenant_active ON social_listening_monitors(LOWER(tenant_slug), is_active);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_mentions (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      monitor_id VARCHAR(191) NOT NULL,
      platform VARCHAR(32) NOT NULL,
      external_id VARCHAR(191) NOT NULL,
      author_handle VARCHAR(191) DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      permalink TEXT DEFAULT '',
      sentiment VARCHAR(32) NOT NULL DEFAULT 'neutral',
      sentiment_score NUMERIC(4,2) DEFAULT 0,
      escalated_to_role VARCHAR(32) DEFAULT '',
      escalation_ticket_id VARCHAR(191) DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'new',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_social_mentions_uniq ON social_mentions(LOWER(tenant_slug), platform, external_id);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_mentions_tenant_status ON social_mentions(LOWER(tenant_slug), status, sentiment);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_ad_spends (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      campaign_name VARCHAR(255) NOT NULL,
      account_id VARCHAR(191) DEFAULT '',
      post_id VARCHAR(191) DEFAULT '',
      strategy_campaign_id VARCHAR(191) DEFAULT '',
      utm_campaign VARCHAR(191) DEFAULT '',
      currency VARCHAR(10) NOT NULL DEFAULT 'NGN',
      budget_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
      actual_spend NUMERIC(14,2) NOT NULL DEFAULT 0,
      period_start DATE DEFAULT NULL,
      period_end DATE DEFAULT NULL,
      accounting_bill_id VARCHAR(191) DEFAULT '',
      verified_orders_count INT NOT NULL DEFAULT 0,
      verified_revenue_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_ad_spends_tenant_period ON social_ad_spends(LOWER(tenant_slug), period_start, period_end);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_ad_spends_tenant_utm ON social_ad_spends(LOWER(tenant_slug), utm_campaign);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_creators (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      full_name VARCHAR(255) NOT NULL,
      handle VARCHAR(191) NOT NULL,
      platform VARCHAR(32) NOT NULL,
      email VARCHAR(255) DEFAULT '',
      phone VARCHAR(64) DEFAULT '',
      referral_code VARCHAR(100) NOT NULL,
      commission_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
      payout_bank_details JSONB DEFAULT '{}'::jsonb,
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_social_creators_ref_uniq ON social_creators(LOWER(tenant_slug), referral_code);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_creators_tenant_status ON social_creators(LOWER(tenant_slug), status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_creator_campaigns (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      creator_id VARCHAR(191) NOT NULL,
      campaign_name VARCHAR(255) NOT NULL,
      brief TEXT DEFAULT '',
      deliverable_urls JSONB DEFAULT '[]'::jsonb,
      usage_rights_granted BOOLEAN NOT NULL DEFAULT FALSE,
      attributed_orders_count INT NOT NULL DEFAULT 0,
      attributed_revenue NUMERIC(14,2) NOT NULL DEFAULT 0,
      commission_earned NUMERIC(14,2) NOT NULL DEFAULT 0,
      payout_status VARCHAR(32) NOT NULL DEFAULT 'pending',
      accounting_ap_id VARCHAR(191) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_creator_camp_tenant ON social_creator_campaigns(LOWER(tenant_slug), creator_id, payout_status);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_advocacy_kits (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      title VARCHAR(255) NOT NULL,
      caption_template TEXT NOT NULL DEFAULT '',
      media_url TEXT DEFAULT '',
      target_url TEXT NOT NULL DEFAULT '',
      utm_campaign VARCHAR(191) DEFAULT '',
      eligible_audience VARCHAR(32) NOT NULL DEFAULT 'all_staff',
      hr_quest_id VARCHAR(191) DEFAULT '',
      expires_at TIMESTAMPTZ DEFAULT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_advocacy_kits_tenant ON social_advocacy_kits(LOWER(tenant_slug), is_active, expires_at);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_advocacy_shares (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      kit_id VARCHAR(191) NOT NULL,
      user_id VARCHAR(191) NOT NULL,
      user_role VARCHAR(64) DEFAULT '',
      tracking_code VARCHAR(100) NOT NULL,
      channel VARCHAR(32) NOT NULL DEFAULT 'whatsapp_status',
      clicks_count INT NOT NULL DEFAULT 0,
      conversions_count INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_social_advocacy_shares_uniq ON social_advocacy_shares(LOWER(tenant_slug), tracking_code);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_advocacy_shares_user ON social_advocacy_shares(LOWER(tenant_slug), user_id);`;

  await sql`
    CREATE TABLE IF NOT EXISTS social_analytics_daily (
      id VARCHAR(191) PRIMARY KEY,
      tenant_slug VARCHAR(191) NOT NULL,
      tenant_id VARCHAR(191) DEFAULT '',
      metric_date DATE NOT NULL,
      account_id VARCHAR(191) DEFAULT '',
      post_id VARCHAR(191) DEFAULT '',
      impressions INT NOT NULL DEFAULT 0,
      reach INT NOT NULL DEFAULT 0,
      engagements INT NOT NULL DEFAULT 0,
      link_clicks INT NOT NULL DEFAULT 0,
      crm_leads_count INT NOT NULL DEFAULT 0,
      verified_orders_count INT NOT NULL DEFAULT 0,
      verified_revenue NUMERIC(14,2) NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_social_analytics_tenant_date ON social_analytics_daily(LOWER(tenant_slug), metric_date DESC, account_id);`;

  initializedSocialTenants.add(key);
}
