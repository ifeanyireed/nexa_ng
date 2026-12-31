import { neon } from "@neondatabase/serverless";
import { buildGlobalKey, redisDel } from "./redis";

export interface TenantDbConfig {
  tenantSlug: string;
  dbMode: "DEDICATED";
  connectionString: string;
  isCustom: boolean;
  resolvedAt: string;
}

export interface DbTestResult {
  success: boolean;
  latencyMs: number;
  version?: string;
  serverTime?: string;
  error?: string;
}

export const MASTER_REGISTRY_URL =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.NEON_DATABASE_URL ||
  "";

export const MASTER_CONNECTION_STRING = MASTER_REGISTRY_URL;

// In-memory cache for resolved dedicated database configs with 60-second TTL
const dbConfigCache = new Map<string, { config: TenantDbConfig; expiresAt: number }>();
// Client pool cache for Neon SQL tagged template functions
const clientPool = new Map<string, any>();

function getRegistrySql() {
  if (!clientPool.has(MASTER_REGISTRY_URL)) {
    clientPool.set(MASTER_REGISTRY_URL, neon(MASTER_REGISTRY_URL));
  }
  return clientPool.get(MASTER_REGISTRY_URL);
}

/**
 * Ensures the platform_tenants registry table exists in the master Neon database.
 */
let isSchemaInitialized = false;
async function ensurePlatformTenantsTable() {
  if (isSchemaInitialized) return;
  const sql = getRegistrySql();
  try {
    await sql`
      CREATE TABLE IF NOT EXISTS platform_tenants (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(191) NOT NULL UNIQUE,
        domain VARCHAR(255) DEFAULT '',
        owner_name VARCHAR(255) DEFAULT '',
        owner_email VARCHAR(255) DEFAULT '',
        plan_tier VARCHAR(50) DEFAULT 'GROWTH',
        status VARCHAR(50) DEFAULT 'Active',
        db_mode VARCHAR(50) DEFAULT 'DEDICATED',
        database_url TEXT NOT NULL DEFAULT '',
        cloudinary_url TEXT DEFAULT '',
        is_custom_db BOOLEAN DEFAULT TRUE,
        is_custom_storage BOOLEAN DEFAULT FALSE,
        mrr NUMERIC(15,2) DEFAULT 0,
        vertical VARCHAR(50) DEFAULT 'retail',
        logo TEXT DEFAULT '',
        login_image TEXT DEFAULT '',
        hero_title TEXT DEFAULT '',
        hero_subtitle TEXT DEFAULT '',
        erp_modules JSONB DEFAULT '{}'::jsonb,
        shop_sub_modules JSONB DEFAULT '{}'::jsonb,
        mobility_sub_modules JSONB DEFAULT '{}'::jsonb,
        social_sub_modules JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `;
    await sql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS social_sub_modules JSONB DEFAULT '{}'::jsonb;`.catch(() => {});
    await sql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS voice_sub_modules JSONB DEFAULT '{}'::jsonb;`.catch(() => {});
    await sql`ALTER TABLE platform_tenants ADD COLUMN IF NOT EXISTS aec_sub_modules JSONB DEFAULT '{}'::jsonb;`.catch(() => {});
    await sql`CREATE INDEX IF NOT EXISTS idx_platform_tenants_slug ON platform_tenants(LOWER(slug));`;
    await sql`CREATE INDEX IF NOT EXISTS idx_platform_tenants_domain ON platform_tenants(LOWER(domain));`;
    isSchemaInitialized = true;
  } catch (err) {
    console.warn("[Tenant DB Resolver] Warning initializing platform_tenants table:", err);
  }
}

/**
 * Dynamically resolves the DEDICATED database connection configuration for a tenant.
 * Strict Database-Per-Tenant Architecture: Every tenant must have an isolated, standalone
 * PostgreSQL database URL configured in ofia_admin under Tenant Management.
 */
export async function getTenantDatabaseConfig(tenantSlug: string): Promise<TenantDbConfig> {
  const cleanSlug = (tenantSlug || "").toLowerCase().trim();

  if (!cleanSlug) {
    throw new Error("[Tenant DB Resolver] Tenant slug is required to resolve dedicated database connection.");
  }

  // Check in-memory cache
  const cached = dbConfigCache.get(cleanSlug);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.config;
  }

  await ensurePlatformTenantsTable();
  const registrySql = getRegistrySql();

  try {
    const strippedDomain = cleanSlug.replace(/^www\./, "");
    const rows = await registrySql`
      SELECT slug, db_mode, database_url, is_custom_db
      FROM platform_tenants
      WHERE LOWER(slug) = ${cleanSlug}
         OR REPLACE(LOWER(slug), '-', '') = REPLACE(${cleanSlug}, '-', '')
         OR LOWER(domain) = ${cleanSlug}
         OR LOWER(domain) = ${strippedDomain}
         OR REPLACE(REPLACE(LOWER(domain), 'https://', ''), 'http://', '') = ${strippedDomain}
      LIMIT 1;
    `;

    if (rows && rows.length > 0) {
      const row = rows[0];
      const customUrl = (row.database_url || "").trim();
      if (!customUrl) {
        throw new Error(
          `[Tenant DB Resolver] No dedicated database_url configured for tenant '${cleanSlug}' in platform_tenants.`
        );
      }

      const config: TenantDbConfig = {
        tenantSlug: row.slug || cleanSlug,
        dbMode: "DEDICATED",
        connectionString: customUrl,
        isCustom: true,
        resolvedAt: new Date().toISOString(),
      };

      // Cache for 60 seconds
      dbConfigCache.set(cleanSlug, { config, expiresAt: now + 60000 });
      if (config.tenantSlug && config.tenantSlug.toLowerCase() !== cleanSlug) {
        dbConfigCache.set(config.tenantSlug.toLowerCase(), {
          config,
          expiresAt: now + 60000,
        });
      }
      return config;
    }
  } catch (err) {
    console.error(`[Tenant DB Resolver] Lookup failed for tenant '${cleanSlug}' in registry:`, err);
    throw err;
  }

  throw new Error(
    `[Tenant DB Resolver] No dedicated database_url configured for tenant '${cleanSlug}' in platform_tenants.`
  );
}

/**
 * Returns a Neon SQL tagged template query client connected STRICTLY to
 * the tenant's dedicated database.
 */
export async function getTenantSql(tenantSlug: string): Promise<any> {
  const config = await getTenantDatabaseConfig(tenantSlug);
  const connStr = config.connectionString;

  if (!clientPool.has(connStr)) {
    try {
      clientPool.set(connStr, neon(connStr));
    } catch (err) {
      console.error(`[Tenant DB Resolver] Failed to initialize dedicated client for tenant '${tenantSlug}':`, err);
      throw err;
    }
  }

  return clientPool.get(connStr);
}

/**
 * Clears the cached database configuration for a tenant (used after updates in ofia_admin).
 */
export function invalidateTenantDbCache(tenantSlug: string) {
  const cleanSlug = (tenantSlug || "").toLowerCase().trim();
  if (!cleanSlug) return;
  const stripped = cleanSlug.replace(/^www\./, "");
  const variants = new Set([cleanSlug, stripped, `www.${stripped}`]);
  for (const [key, entry] of dbConfigCache.entries()) {
    if (variants.has(key) || entry.config.tenantSlug.toLowerCase() === cleanSlug) {
      dbConfigCache.delete(key);
      variants.add(key);
    }
  }
  const services = ["storefront", "admin", "erp", "logistics", "users"];
  for (const key of variants) {
    dbConfigCache.delete(key);
    // Invalidate shared Redis cache across all web apps & Go microservices
    for (const svc of services) {
      redisDel(buildGlobalKey(svc, "tenant_db", key)).catch(() => {});
    }
  }
}

/**
 * Tests connection to a tenant's dedicated PostgreSQL connection string with roundtrip latency.
 */
export async function testDatabaseConnection(connectionString: string): Promise<DbTestResult> {
  const startTime = Date.now();
  try {
    if (!connectionString || !connectionString.trim()) {
      return {
        success: false,
        latencyMs: 0,
        error: "Dedicated database connection string cannot be empty",
      };
    }

    const testSql = neon(connectionString.trim());
    const [result] = await testSql`SELECT NOW() as now, version() as version;`;
    const latencyMs = Date.now() - startTime;

    return {
      success: true,
      latencyMs,
      version: String(result?.version || "PostgreSQL (Neon Dedicated)"),
      serverTime: String(result?.now || new Date().toISOString()),
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    return {
      success: false,
      latencyMs,
      error: err.message || "Failed to establish dedicated connection to database",
    };
  }
}

/**
 * Automatically provisions all required commerce & inventory tables on a dedicated tenant database.
 */
export async function bootstrapDedicatedTenantSchema(connectionString: string): Promise<{ success: boolean; message: string }> {
  try {
    const targetSql = neon(connectionString.trim());

    // 1. Orders schema
    await targetSql`
      CREATE TABLE IF NOT EXISTS shop_orders (
        id VARCHAR(64) PRIMARY KEY,
        order_number VARCHAR(100) NOT NULL UNIQUE,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        customer_name VARCHAR(255) NOT NULL,
        customer_email VARCHAR(255) DEFAULT '',
        customer_phone VARCHAR(50) DEFAULT '',
        channel VARCHAR(50) NOT NULL DEFAULT 'STOREFRONT',
        items_summary TEXT DEFAULT '',
        item_count INT NOT NULL DEFAULT 1,
        total_amount VARCHAR(100) NOT NULL,
        raw_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'NGN',
        status VARCHAR(50) NOT NULL DEFAULT 'CONFIRMED',
        payment_status VARCHAR(50) NOT NULL DEFAULT 'PAID',
        payment_method VARCHAR(50) NOT NULL DEFAULT 'CARD',
        delivery_method VARCHAR(50) DEFAULT 'DELIVERY',
        shipping_address TEXT DEFAULT '',
        city VARCHAR(100) DEFAULT '',
        notes TEXT DEFAULT '',
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // 2. Order items
    await targetSql`
      CREATE TABLE IF NOT EXISTS shop_order_items (
        id VARCHAR(64) PRIMARY KEY,
        order_id VARCHAR(64) NOT NULL,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        product_id VARCHAR(100) NOT NULL,
        title VARCHAR(255) NOT NULL,
        price NUMERIC(15,2) NOT NULL DEFAULT 0,
        quantity INT NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // 3. Inventory
    await targetSql`
      CREATE TABLE IF NOT EXISTS shop_inventory (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        product_id VARCHAR(100) NOT NULL,
        sku VARCHAR(100) NOT NULL,
        product_name VARCHAR(255) NOT NULL,
        category VARCHAR(100) DEFAULT 'General',
        warehouse VARCHAR(100) DEFAULT 'Ikeja Central Depot',
        current_stock INT NOT NULL DEFAULT 10,
        min_stock INT NOT NULL DEFAULT 3,
        unit_cost NUMERIC(15,2) DEFAULT 0,
        unit_price NUMERIC(15,2) DEFAULT 0,
        status VARCHAR(50) DEFAULT 'IN_STOCK',
        supplier VARCHAR(191) DEFAULT 'Official Manufacturer',
        image_url TEXT DEFAULT '',
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_dedicated_inventory_tenant_sku UNIQUE (tenant_slug, sku)
      );
    `;

    await targetSql`
      ALTER TABLE shop_inventory ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT '';
      ALTER TABLE shop_inventory ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;
    `;

    // 4. Notifications
    await targetSql`
      CREATE TABLE IF NOT EXISTS shop_order_notifications (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        order_id VARCHAR(64) NOT NULL,
        order_number VARCHAR(100) NOT NULL,
        channel VARCHAR(50) NOT NULL,
        recipient VARCHAR(191) NOT NULL,
        status_event VARCHAR(50) NOT NULL,
        subject VARCHAR(255) DEFAULT '',
        message TEXT NOT NULL,
        delivery_status VARCHAR(50) DEFAULT 'SENT',
        error_message TEXT DEFAULT '',
        tracking_url TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // 5. Bookings
    await targetSql`
      CREATE TABLE IF NOT EXISTS shop_bookings (
        id VARCHAR(64) PRIMARY KEY,
        booking_number VARCHAR(100) NOT NULL UNIQUE,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        service_id VARCHAR(100) NOT NULL,
        service_name VARCHAR(255) NOT NULL,
        customer_name VARCHAR(255) NOT NULL,
        customer_email VARCHAR(255) DEFAULT '',
        customer_phone VARCHAR(50) DEFAULT '',
        slot_date VARCHAR(50) NOT NULL,
        slot_time VARCHAR(50) NOT NULL,
        total_amount VARCHAR(100) NOT NULL,
        raw_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
        payment_status VARCHAR(50) NOT NULL DEFAULT 'PAID',
        notes TEXT DEFAULT '',
        is_escrow BOOLEAN DEFAULT FALSE,
        escrow_status VARCHAR(50) DEFAULT 'NONE',
        merchant_amount NUMERIC(15,2) DEFAULT 0,
        platform_fee NUMERIC(15,2) DEFAULT 0,
        settlement_status VARCHAR(50) DEFAULT 'AVAILABLE',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // 6. Tenant Wallets, Ledger & Payouts
    await targetSql`
      CREATE TABLE IF NOT EXISTS tenant_wallets (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        available_balance NUMERIC(15,2) NOT NULL DEFAULT 0,
        escrow_balance NUMERIC(15,2) NOT NULL DEFAULT 0,
        total_withdrawn NUMERIC(15,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'NGN',
        bank_name VARCHAR(100) DEFAULT '',
        account_number VARCHAR(50) DEFAULT '',
        account_name VARCHAR(150) DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_tenant_wallet_slug UNIQUE (tenant_slug)
      );

      CREATE TABLE IF NOT EXISTS tenant_wallet_transactions (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        type VARCHAR(50) NOT NULL,
        amount NUMERIC(15,2) NOT NULL,
        reference VARCHAR(100) NOT NULL,
        description TEXT NOT NULL,
        channel VARCHAR(50) DEFAULT 'STOREFRONT',
        is_escrow BOOLEAN DEFAULT FALSE,
        status VARCHAR(50) NOT NULL DEFAULT 'SUCCESS',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS tenant_payout_requests (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        amount NUMERIC(15,2) NOT NULL,
        bank_name VARCHAR(100) NOT NULL,
        account_number VARCHAR(50) NOT NULL,
        account_name VARCHAR(150) NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'PROCESSED',
        notes TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `;

    // 7. Strict Multi-Tenant Composite Indexes
    await targetSql`
      CREATE INDEX IF NOT EXISTS idx_shop_orders_tenant_created ON shop_orders(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_shop_orders_tenant_status ON shop_orders(LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_shop_order_items_tenant_order ON shop_order_items(LOWER(tenant_slug), order_id);
      CREATE INDEX IF NOT EXISTS idx_shop_inventory_tenant_sku ON shop_inventory(LOWER(tenant_slug), sku);
      CREATE INDEX IF NOT EXISTS idx_shop_inventory_tenant_status ON shop_inventory(LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_shop_notifs_tenant_order ON shop_order_notifications(LOWER(tenant_slug), order_id);
      CREATE INDEX IF NOT EXISTS idx_shop_bookings_tenant_created ON shop_bookings(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_shop_bookings_tenant_status ON shop_bookings(LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_tenant_wallets_tenant ON tenant_wallets(LOWER(tenant_slug));
      CREATE INDEX IF NOT EXISTS idx_wallet_tx_tenant_created ON tenant_wallet_transactions(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_payouts_tenant_created ON tenant_payout_requests(LOWER(tenant_slug), created_at DESC);
    `;

    // 7. Fleet & Mobility Schema (Multi-Tenant Defense-in-Depth)
    await targetSql`
      CREATE TABLE IF NOT EXISTS fleet_vehicles (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        plate_number VARCHAR(50) NOT NULL,
        vehicle_type VARCHAR(100) NOT NULL DEFAULT 'Hiace Bus',
        make_model VARCHAR(191) NOT NULL,
        year INT DEFAULT 2020,
        region VARCHAR(100) NOT NULL DEFAULT 'Headquarters',
        assigned_driver_name VARCHAR(191) DEFAULT 'Unassigned',
        assigned_driver_phone VARCHAR(50) DEFAULT '',
        assigned_driver_lasdri BOOLEAN DEFAULT FALSE,
        operational_status VARCHAR(50) NOT NULL DEFAULT 'Operational',
        current_odometer INT DEFAULT 0,
        fuel_target_km_per_litre NUMERIC(5,2) DEFAULT 8.0,
        total_maintenance_cost NUMERIC(12,2) DEFAULT 0,
        open_repairs_count INT DEFAULT 0,
        last_routine_inspection_json JSONB DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_fleet_vehicles_tenant_plate UNIQUE (tenant_slug, plate_number)
      );

      CREATE TABLE IF NOT EXISTS fleet_papers (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        vehicle_id VARCHAR(191) NOT NULL REFERENCES fleet_vehicles(id) ON DELETE CASCADE,
        vehicle_plate VARCHAR(50) NOT NULL,
        paper_type VARCHAR(50) NOT NULL,
        paper_name VARCHAR(100) NOT NULL,
        doc_ref_number VARCHAR(100) DEFAULT '',
        renewed_date DATE NOT NULL,
        expiring_date DATE NOT NULL,
        days_remaining INT DEFAULT 0,
        status VARCHAR(50) NOT NULL DEFAULT 'Valid',
        renewal_amount NUMERIC(12,2) DEFAULT 0,
        document_url TEXT DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_fleet_papers_vehicle_type UNIQUE (tenant_slug, vehicle_id, paper_type)
      );

      CREATE TABLE IF NOT EXISTS routine_inspections (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        vehicle_id VARCHAR(191) NOT NULL REFERENCES fleet_vehicles(id) ON DELETE CASCADE,
        vehicle_plate VARCHAR(50) NOT NULL,
        inspector_name VARCHAR(191) NOT NULL,
        inspection_date DATE NOT NULL,
        inspection_type VARCHAR(100) NOT NULL DEFAULT 'Non-Repair Pre-Trip Audit',
        odometer_reading_km INT DEFAULT 0,
        fuel_level VARCHAR(50) NOT NULL DEFAULT 'Full',
        body_condition VARCHAR(50) NOT NULL DEFAULT 'Clean',
        tires_condition VARCHAR(50) NOT NULL DEFAULT 'Good',
        fluids_level VARCHAR(50) NOT NULL DEFAULT 'Optimal',
        lights_condition VARCHAR(50) NOT NULL DEFAULT 'All Working',
        brakes_condition VARCHAR(50) NOT NULL DEFAULT 'Responsive',
        checklist_json JSONB DEFAULT NULL,
        overall_status VARCHAR(50) NOT NULL DEFAULT 'Passed',
        findings_notes TEXT DEFAULT NULL,
        notes TEXT DEFAULT NULL,
        escalated_to_repair BOOLEAN DEFAULT FALSE,
        escalated_to_repair_id VARCHAR(191) DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS maintenance_repairs (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        vehicle_id VARCHAR(191) NOT NULL REFERENCES fleet_vehicles(id) ON DELETE CASCADE,
        vehicle_plate VARCHAR(50) NOT NULL,
        work_order_number VARCHAR(100) DEFAULT NULL,
        part_name VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL DEFAULT 'Preventive Service',
        damaged_date DATE NOT NULL,
        repaired_date DATE DEFAULT NULL,
        turnaround_time_days INT DEFAULT NULL,
        cost_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        workshop_vendor VARCHAR(191) NOT NULL,
        driver_at_fault VARCHAR(191) DEFAULT NULL,
        mechanic_notes TEXT DEFAULT NULL,
        remark TEXT DEFAULT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'In Workshop',
        jcc_signed_off BOOLEAN DEFAULT FALSE,
        origin_inspection_id VARCHAR(191) DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS fleet_drivers (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        name VARCHAR(191) NOT NULL,
        phone VARCHAR(50) DEFAULT '',
        assigned_plate VARCHAR(50) DEFAULT NULL,
        assigned_vehicle_type VARCHAR(100) DEFAULT NULL,
        region VARCHAR(100) DEFAULT 'General',
        license_number VARCHAR(100) DEFAULT '',
        license_expiry VARCHAR(50) DEFAULT '',
        lasdri_certified BOOLEAN DEFAULT FALSE,
        status VARCHAR(50) DEFAULT 'Active',
        assigned_date DATE DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT uq_fleet_drivers_tenant_name UNIQUE (tenant_slug, name)
      );

      -- Fleet composite indexes with LOWER(tenant_slug)
      CREATE INDEX IF NOT EXISTS idx_fleet_veh_tenant_created ON fleet_vehicles(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_fleet_veh_tenant_status ON fleet_vehicles(LOWER(tenant_slug), operational_status);
      CREATE INDEX IF NOT EXISTS idx_fleet_veh_region ON fleet_vehicles(LOWER(tenant_slug), region);
      CREATE INDEX IF NOT EXISTS idx_fleet_veh_driver ON fleet_vehicles(LOWER(tenant_slug), assigned_driver_name);

      CREATE INDEX IF NOT EXISTS idx_fleet_papers_tenant_created ON fleet_papers(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_fleet_papers_tenant_status ON fleet_papers(LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_fleet_papers_vehicle ON fleet_papers(LOWER(tenant_slug), vehicle_id);
      CREATE INDEX IF NOT EXISTS idx_fleet_papers_expiry ON fleet_papers(LOWER(tenant_slug), expiring_date);

      CREATE INDEX IF NOT EXISTS idx_inspections_tenant_created ON routine_inspections(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_inspections_tenant_status ON routine_inspections(LOWER(tenant_slug), overall_status);
      CREATE INDEX IF NOT EXISTS idx_inspections_vehicle ON routine_inspections(LOWER(tenant_slug), vehicle_id);
      CREATE INDEX IF NOT EXISTS idx_inspections_plate ON routine_inspections(LOWER(tenant_slug), vehicle_plate);
      CREATE INDEX IF NOT EXISTS idx_inspections_date ON routine_inspections(LOWER(tenant_slug), inspection_date);

      CREATE INDEX IF NOT EXISTS idx_repairs_tenant_created ON maintenance_repairs(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_repairs_tenant_status ON maintenance_repairs(LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_repairs_vehicle ON maintenance_repairs(LOWER(tenant_slug), vehicle_id);
      CREATE INDEX IF NOT EXISTS idx_repairs_plate ON maintenance_repairs(LOWER(tenant_slug), vehicle_plate);
      CREATE INDEX IF NOT EXISTS idx_repairs_category ON maintenance_repairs(LOWER(tenant_slug), category);
      CREATE INDEX IF NOT EXISTS idx_repairs_damaged_date ON maintenance_repairs(LOWER(tenant_slug), damaged_date);

      CREATE INDEX IF NOT EXISTS idx_fleet_drivers_tenant_created ON fleet_drivers(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_fleet_drivers_tenant_status ON fleet_drivers(LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_fleet_drivers_plate ON fleet_drivers(LOWER(tenant_slug), assigned_plate);

      -- 8. Dispatch Manager Schema (Multi-Tenant Defense-in-Depth)
      CREATE TABLE IF NOT EXISTS dispatch_shipments (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        tracking_number VARCHAR(64) NOT NULL,
        order_number VARCHAR(64) NOT NULL,
        job_type VARCHAR(32) NOT NULL DEFAULT 'CUSTOMER_PICKUP',
        status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
        priority VARCHAR(16) NOT NULL DEFAULT 'STANDARD',
        sender_name VARCHAR(191) NOT NULL,
        sender_phone VARCHAR(64) NOT NULL,
        pickup_address TEXT NOT NULL,
        pickup_city VARCHAR(100) DEFAULT '',
        pickup_notes TEXT DEFAULT '',
        pickup_lat NUMERIC(10, 7) DEFAULT 0,
        pickup_lng NUMERIC(10, 7) DEFAULT 0,
        recipient_name VARCHAR(191) NOT NULL,
        recipient_phone VARCHAR(64) NOT NULL,
        recipient_address TEXT NOT NULL,
        recipient_city VARCHAR(100) DEFAULT '',
        recipient_notes TEXT DEFAULT '',
        dropoff_lat NUMERIC(10, 7) DEFAULT 0,
        dropoff_lng NUMERIC(10, 7) DEFAULT 0,
        parcel_category VARCHAR(64) NOT NULL DEFAULT 'Documents',
        parcel_description TEXT DEFAULT '',
        weight_tier VARCHAR(32) DEFAULT 'light',
        weight_kg NUMERIC(6, 2) DEFAULT 1.0,
        vehicle_type VARCHAR(32) DEFAULT 'MOTORBIKE',
        speed_tier VARCHAR(32) DEFAULT 'instant',
        shipping_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
        currency VARCHAR(8) NOT NULL DEFAULT 'NGN',
        payment_method VARCHAR(32) NOT NULL DEFAULT 'card',
        payment_status VARCHAR(32) NOT NULL DEFAULT 'PAID',
        delivery_otp VARCHAR(16) NOT NULL,
        courier_driver_id VARCHAR(64) DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_dispatch_shipments_tenant_created ON dispatch_shipments(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_dispatch_shipments_tenant_status ON dispatch_shipments(LOWER(tenant_slug), status);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_dispatch_shipments_tenant_tracking ON dispatch_shipments(LOWER(tenant_slug), tracking_number);

      CREATE TABLE IF NOT EXISTS dispatch_couriers (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        name VARCHAR(191) NOT NULL,
        phone VARCHAR(64) NOT NULL,
        vehicle_type VARCHAR(32) NOT NULL DEFAULT 'MOTORBIKE',
        plate_number VARCHAR(32) NOT NULL,
        is_available BOOLEAN DEFAULT TRUE,
        current_lat NUMERIC(10, 7) DEFAULT 0,
        current_lng NUMERIC(10, 7) DEFAULT 0,
        current_zone VARCHAR(100) DEFAULT '',
        rating NUMERIC(3, 2) DEFAULT 5.0,
        total_trips INT DEFAULT 0,
        active_jobs INT DEFAULT 0,
        status VARCHAR(32) DEFAULT 'AVAILABLE',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_dispatch_couriers_tenant ON dispatch_couriers(LOWER(tenant_slug), is_available);

      CREATE TABLE IF NOT EXISTS dispatch_waypoints (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        shipment_id VARCHAR(64) NOT NULL REFERENCES dispatch_shipments(id) ON DELETE CASCADE,
        location VARCHAR(255) NOT NULL,
        status VARCHAR(32) NOT NULL,
        notes TEXT DEFAULT '',
        latitude NUMERIC(10, 7) DEFAULT 0,
        longitude NUMERIC(10, 7) DEFAULT 0,
        timestamp TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_dispatch_waypoints_tenant_shipment ON dispatch_waypoints(LOWER(tenant_slug), shipment_id, timestamp DESC);

      -- 9. WorkforceOS Enterprise Suite Schema (Multi-Tenant Defense-in-Depth)
      CREATE TABLE IF NOT EXISTS workforce_job_openings (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        title VARCHAR(255) NOT NULL,
        department VARCHAR(100) NOT NULL,
        openings INT NOT NULL DEFAULT 1,
        filled INT NOT NULL DEFAULT 0,
        location VARCHAR(191) NOT NULL,
        type VARCHAR(50) NOT NULL,
        closing_date VARCHAR(50) NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'open',
        required_skills JSONB DEFAULT '[]'::jsonb,
        stipend_or_salary VARCHAR(100) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_jobs_tenant_created ON workforce_job_openings(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_jobs_tenant_status ON workforce_job_openings(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS workforce_candidates (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        phone VARCHAR(50) NOT NULL,
        applied_role VARCHAR(255) NOT NULL,
        department VARCHAR(100) NOT NULL,
        stage VARCHAR(50) NOT NULL DEFAULT 'received',
        applied_date VARCHAR(50) NOT NULL,
        score INT NOT NULL DEFAULT 0,
        experience_years INT NOT NULL DEFAULT 0,
        education VARCHAR(255) NOT NULL DEFAULT '',
        skills JSONB DEFAULT '[]'::jsonb,
        resume_url TEXT DEFAULT '',
        interview_notes TEXT DEFAULT '',
        interviewer VARCHAR(255) DEFAULT '',
        offer_amount NUMERIC(15,2) DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_cands_tenant_created ON workforce_candidates(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_cands_tenant_stage ON workforce_candidates(LOWER(tenant_slug), stage);

      CREATE TABLE IF NOT EXISTS workforce_people (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        phone VARCHAR(50) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'intern',
        designation VARCHAR(255) NOT NULL,
        department VARCHAR(100) NOT NULL,
        cohort VARCHAR(100) DEFAULT '',
        status VARCHAR(50) NOT NULL DEFAULT 'active',
        location VARCHAR(191) NOT NULL,
        join_date VARCHAR(50) NOT NULL,
        current_client VARCHAR(255) DEFAULT '',
        manager_name VARCHAR(255) NOT NULL DEFAULT '',
        competency_score INT NOT NULL DEFAULT 0,
        skills JSONB DEFAULT '[]'::jsonb,
        active_tasks_count INT NOT NULL DEFAULT 0,
        attendance_rate INT NOT NULL DEFAULT 100,
        avatar TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_people_tenant_created ON workforce_people(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_people_tenant_status ON workforce_people(LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_wf_people_tenant_dept ON workforce_people(LOWER(tenant_slug), department);

      CREATE TABLE IF NOT EXISTS workforce_courses (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        title VARCHAR(255) NOT NULL,
        track VARCHAR(100) NOT NULL,
        code VARCHAR(50) NOT NULL,
        modules_count INT NOT NULL DEFAULT 1,
        duration_weeks INT NOT NULL DEFAULT 1,
        enrolled_learners INT NOT NULL DEFAULT 0,
        completion_rate INT NOT NULL DEFAULT 0,
        instructor VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'active',
        competencies_granted JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_courses_tenant_created ON workforce_courses(LOWER(tenant_slug), created_at DESC);

      CREATE TABLE IF NOT EXISTS workforce_assignments (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        title VARCHAR(255) NOT NULL,
        course_title VARCHAR(255) NOT NULL,
        track VARCHAR(100) NOT NULL,
        assignee_name VARCHAR(255) NOT NULL,
        deadline VARCHAR(50) NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        score INT DEFAULT NULL,
        feedback TEXT DEFAULT '',
        submission_date VARCHAR(50) DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_assigns_tenant_created ON workforce_assignments(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_assigns_tenant_status ON workforce_assignments(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS workforce_tasks (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        title VARCHAR(255) NOT NULL,
        project VARCHAR(255) NOT NULL,
        department VARCHAR(100) NOT NULL,
        assigned_to VARCHAR(255) NOT NULL,
        supervisor VARCHAR(255) NOT NULL,
        priority VARCHAR(50) NOT NULL DEFAULT 'medium',
        status VARCHAR(50) NOT NULL DEFAULT 'backlog',
        deadline VARCHAR(50) NOT NULL,
        score INT DEFAULT NULL,
        feedback TEXT DEFAULT '',
        deliverable_summary TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_tasks_tenant_created ON workforce_tasks(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_tasks_tenant_status ON workforce_tasks(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS workforce_attendance (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        person_name VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL,
        date VARCHAR(50) NOT NULL,
        clock_in VARCHAR(50) NOT NULL,
        clock_out VARCHAR(50) DEFAULT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'present',
        location VARCHAR(255) NOT NULL,
        verified_gps BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_att_tenant_created ON workforce_attendance(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_att_tenant_date ON workforce_attendance(LOWER(tenant_slug), date);

      CREATE TABLE IF NOT EXISTS workforce_leave_requests (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        person_name VARCHAR(255) NOT NULL,
        department VARCHAR(100) NOT NULL,
        leave_type VARCHAR(50) NOT NULL,
        start_date VARCHAR(50) NOT NULL,
        end_date VARCHAR(50) NOT NULL,
        days_count INT NOT NULL DEFAULT 1,
        reason TEXT NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_leave_tenant_created ON workforce_leave_requests(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_leave_tenant_status ON workforce_leave_requests(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS workforce_competencies (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        competency VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        required_level VARCHAR(50) NOT NULL,
        total_certified_people INT NOT NULL DEFAULT 0,
        in_training_people INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_comp_tenant_created ON workforce_competencies(LOWER(tenant_slug), created_at DESC);

      CREATE TABLE IF NOT EXISTS workforce_promotions (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        person_name VARCHAR(255) NOT NULL,
        current_designation VARCHAR(255) NOT NULL,
        proposed_designation VARCHAR(255) NOT NULL,
        department VARCHAR(100) NOT NULL,
        nominated_by VARCHAR(255) NOT NULL,
        tenure_months INT NOT NULL DEFAULT 0,
        competency_rating INT NOT NULL DEFAULT 0,
        status VARCHAR(50) NOT NULL DEFAULT 'under_review',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_promo_tenant_created ON workforce_promotions(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_promo_tenant_status ON workforce_promotions(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS workforce_requests (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        client_name VARCHAR(255) NOT NULL,
        contract_title VARCHAR(255) NOT NULL,
        required_headcount INT NOT NULL DEFAULT 1,
        fulfilled_headcount INT NOT NULL DEFAULT 0,
        required_skills JSONB DEFAULT '[]'::jsonb,
        duration_months INT NOT NULL DEFAULT 1,
        location VARCHAR(255) NOT NULL,
        start_date VARCHAR(50) NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'open',
        supervisor VARCHAR(255) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_req_tenant_created ON workforce_requests(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_req_tenant_status ON workforce_requests(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS workforce_deployments (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        person_id VARCHAR(64) NOT NULL,
        person_name VARCHAR(255) NOT NULL,
        role VARCHAR(255) NOT NULL,
        client_name VARCHAR(255) NOT NULL,
        contract_title VARCHAR(255) NOT NULL,
        start_date VARCHAR(50) NOT NULL,
        end_date VARCHAR(50) NOT NULL,
        allocation_percent INT NOT NULL DEFAULT 100,
        status VARCHAR(50) NOT NULL DEFAULT 'active',
        billing_rate_monthly NUMERIC(15,2) NOT NULL DEFAULT 0,
        cost_rate_monthly NUMERIC(15,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_dep_tenant_created ON workforce_deployments(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_dep_tenant_status ON workforce_deployments(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS workforce_clients (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        client_name VARCHAR(255) NOT NULL,
        industry VARCHAR(100) NOT NULL,
        active_contracts_count INT NOT NULL DEFAULT 1,
        deployed_staff_count INT NOT NULL DEFAULT 1,
        monthly_contract_value NUMERIC(15,2) NOT NULL DEFAULT 0,
        sla_target_hours INT NOT NULL DEFAULT 4,
        sla_compliance_percent INT NOT NULL DEFAULT 100,
        account_manager VARCHAR(255) NOT NULL,
        health VARCHAR(50) NOT NULL DEFAULT 'healthy',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_cli_tenant_created ON workforce_clients(LOWER(tenant_slug), created_at DESC);

      CREATE TABLE IF NOT EXISTS workforce_tickets (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        ticket_number VARCHAR(100) NOT NULL,
        client_name VARCHAR(255) NOT NULL,
        subject VARCHAR(255) NOT NULL,
        priority VARCHAR(50) NOT NULL DEFAULT 'P2',
        assigned_specialist VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'open',
        sla_minutes_remaining INT NOT NULL DEFAULT 120,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_tick_tenant_created ON workforce_tickets(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wf_tick_tenant_status ON workforce_tickets(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS workforce_work_logs (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        person_name VARCHAR(255) NOT NULL,
        client_name VARCHAR(255) NOT NULL,
        date VARCHAR(50) NOT NULL,
        hours_worked NUMERIC(6,2) NOT NULL DEFAULT 8,
        summary TEXT NOT NULL,
        supervisor_signed_off BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_logs_tenant_created ON workforce_work_logs(LOWER(tenant_slug), created_at DESC);

      CREATE TABLE IF NOT EXISTS workforce_compensation_scales (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        tier VARCHAR(100) NOT NULL,
        category VARCHAR(50) NOT NULL,
        monthly_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        allowance NUMERIC(15,2) NOT NULL DEFAULT 0,
        total_monthly NUMERIC(15,2) NOT NULL DEFAULT 0,
        active_recipients INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_wf_comp_scale_tenant_created ON workforce_compensation_scales(LOWER(tenant_slug), created_at DESC);

      -- 10. CRM Commercial Quotations Schema (Multi-Tenant Defense-in-Depth)
      CREATE TABLE IF NOT EXISTS crm_quotations (
        id VARCHAR(64) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        quotation_number VARCHAR(64) NOT NULL,
        title VARCHAR(255) NOT NULL,
        deal_id VARCHAR(191) DEFAULT NULL,
        lead_id VARCHAR(191) DEFAULT NULL,
        client_name VARCHAR(191) NOT NULL,
        company_name VARCHAR(191) NOT NULL,
        client_email VARCHAR(191) NOT NULL,
        client_phone VARCHAR(64) DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
        issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
        expiry_date DATE NOT NULL,
        currency VARCHAR(8) NOT NULL DEFAULT 'NGN',
        vat_rate NUMERIC(5,2) NOT NULL DEFAULT 7.5,
        line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
        subtotal NUMERIC(15,2) NOT NULL DEFAULT 0,
        discount_total NUMERIC(15,2) NOT NULL DEFAULT 0,
        tax_total NUMERIC(15,2) NOT NULL DEFAULT 0,
        total_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        payment_terms TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        created_by VARCHAR(191) DEFAULT '',
        sent_at TIMESTAMPTZ DEFAULT NULL,
        accepted_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_crm_quotes_tenant_created ON crm_quotations(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_crm_quotes_tenant_status ON crm_quotations(LOWER(tenant_slug), status);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_quotes_tenant_number ON crm_quotations(LOWER(tenant_slug), quotation_number);
    `;

    // Strategy & Operations core tables
    await targetSql`
      CREATE TABLE IF NOT EXISTS strategy_annual_missions (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        fiscal_year INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        currency VARCHAR(16) NOT NULL DEFAULT 'NGN',
        financial_target NUMERIC(18, 2) NOT NULL DEFAULT 0,
        computed_progress_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
        executive_sponsor_id VARCHAR(191) DEFAULT '',
        executive_sponsor_name VARCHAR(255) DEFAULT '',
        coordinated_by_gm_id VARCHAR(191) DEFAULT '',
        approved_by_md_id VARCHAR(191) DEFAULT '',
        approved_at TIMESTAMPTZ DEFAULT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'draft',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_strategy_missions_tenant_status ON strategy_annual_missions(LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_strategy_missions_tenant_created ON strategy_annual_missions(LOWER(tenant_slug), created_at DESC);

      CREATE TABLE IF NOT EXISTS strategy_deliverables (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        department_mission_id VARCHAR(191) NOT NULL,
        department_code VARCHAR(64) NOT NULL,
        title VARCHAR(255) NOT NULL,
        accountable_owner_id VARCHAR(191) NOT NULL,
        accountable_owner_name VARCHAR(255) DEFAULT '',
        reviewer_id VARCHAR(191) NOT NULL DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'not_started',
        due_date DATE NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_strategy_deliv_tenant_status ON strategy_deliverables(LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_strategy_deliv_tenant_created ON strategy_deliverables(LOWER(tenant_slug), created_at DESC);

      CREATE TABLE IF NOT EXISTS strategy_monthly_checkpoints (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        employee_id VARCHAR(191) NOT NULL,
        employee_name VARCHAR(255) DEFAULT '',
        department_code VARCHAR(64) NOT NULL,
        period_year INT NOT NULL,
        period_month INT NOT NULL,
        final_execution_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
        status VARCHAR(32) NOT NULL DEFAULT 'draft',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(tenant_slug, employee_id, period_year, period_month)
      );
      CREATE INDEX IF NOT EXISTS idx_strategy_chk_tenant_status ON strategy_monthly_checkpoints(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS strategy_wizard_drafts (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        mission_id VARCHAR(191) DEFAULT '',
        fiscal_year INT NOT NULL,
        plan_mode VARCHAR(32) NOT NULL DEFAULT 'initial_setup',
        current_stage INT NOT NULL DEFAULT 1,
        completed_stages JSONB NOT NULL DEFAULT '[]'::jsonb,
        delegated_departments JSONB NOT NULL DEFAULT '{}'::jsonb,
        draft_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        last_saved_by VARCHAR(191) DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'draft',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_strategy_wizard_tenant_status ON strategy_wizard_drafts(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS strategy_monthly_deliverables (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        department_mission_id VARCHAR(191) NOT NULL DEFAULT '',
        department_code VARCHAR(64) NOT NULL,
        campaign_id VARCHAR(191) DEFAULT '',
        period_year INT NOT NULL,
        period_month INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        proposal_status VARCHAR(32) NOT NULL DEFAULT 'draft',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_strategy_mdeliv_tenant_dept ON strategy_monthly_deliverables(LOWER(tenant_slug), department_code, period_year, period_month);

      CREATE TABLE IF NOT EXISTS strategy_plan_approvals (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        mission_id VARCHAR(191) NOT NULL DEFAULT '',
        wizard_draft_id VARCHAR(191) DEFAULT '',
        submitted_by_id VARCHAR(191) NOT NULL,
        decision VARCHAR(32) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_strategy_approvals_tenant_mission ON strategy_plan_approvals(LOWER(tenant_slug), mission_id);

      CREATE TABLE IF NOT EXISTS strategy_plan_amendments (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        mission_id VARCHAR(191) NOT NULL,
        entity_type VARCHAR(64) NOT NULL,
        entity_id VARCHAR(191) NOT NULL,
        field_name VARCHAR(128) NOT NULL,
        previous_value JSONB DEFAULT NULL,
        new_value JSONB DEFAULT NULL,
        changed_by_id VARCHAR(191) NOT NULL,
        reason TEXT NOT NULL DEFAULT '',
        approval_status VARCHAR(32) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_strategy_amendments_tenant_mission ON strategy_plan_amendments(LOWER(tenant_slug), mission_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS strategy_campaign_categories (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        code VARCHAR(64) NOT NULL,
        name VARCHAR(191) NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(tenant_slug, code)
      );
      CREATE INDEX IF NOT EXISTS idx_strategy_camp_cat_tenant ON strategy_campaign_categories(LOWER(tenant_slug), is_active);

      CREATE TABLE IF NOT EXISTS strategy_campaigns (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        mission_id VARCHAR(191) DEFAULT '',
        business_line_id VARCHAR(191) DEFAULT '',
        name VARCHAR(255) NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'draft',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_strategy_campaigns_tenant_status ON strategy_campaigns(LOWER(tenant_slug), status);

      CREATE TABLE IF NOT EXISTS strategy_campaign_milestones (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        campaign_id VARCHAR(191) NOT NULL,
        title VARCHAR(255) NOT NULL,
        due_date DATE DEFAULT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'planned',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_strategy_camp_ms_tenant_camp ON strategy_campaign_milestones(LOWER(tenant_slug), campaign_id);

      -- Social Media Manager (17 tables)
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
      CREATE UNIQUE INDEX IF NOT EXISTS idx_social_brands_slug_uniq ON social_brands(LOWER(tenant_slug), LOWER(slug));
      CREATE INDEX IF NOT EXISTS idx_social_brands_tenant_status ON social_brands(LOWER(tenant_slug), status);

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
      ALTER TABLE social_accounts ADD COLUMN IF NOT EXISTS brand_id VARCHAR(191) DEFAULT '';
      CREATE UNIQUE INDEX IF NOT EXISTS idx_social_accounts_uniq ON social_accounts(LOWER(tenant_slug), platform, external_account_id);
      CREATE INDEX IF NOT EXISTS idx_social_accounts_tenant_status ON social_accounts(LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_social_accounts_tenant_brand ON social_accounts(LOWER(tenant_slug), brand_id);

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
      CREATE INDEX IF NOT EXISTS idx_social_assets_tenant_created ON social_assets(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_social_assets_tenant_sku ON social_assets(LOWER(tenant_slug), linked_shop_sku);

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
      CREATE INDEX IF NOT EXISTS idx_social_posts_tenant_status ON social_posts(LOWER(tenant_slug), status, scheduled_at);
      CREATE INDEX IF NOT EXISTS idx_social_posts_tenant_strategy ON social_posts(LOWER(tenant_slug), strategy_campaign_id);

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
      CREATE INDEX IF NOT EXISTS idx_social_approvals_tenant_post ON social_post_approvals(LOWER(tenant_slug), post_id, created_at DESC);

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
      CREATE UNIQUE INDEX IF NOT EXISTS idx_social_inbox_uniq ON social_inbox_messages(LOWER(tenant_slug), platform, external_message_id);
      CREATE INDEX IF NOT EXISTS idx_social_inbox_tenant_status ON social_inbox_messages(LOWER(tenant_slug), status, sla_due_at);
      CREATE INDEX IF NOT EXISTS idx_social_inbox_tenant_assignee ON social_inbox_messages(LOWER(tenant_slug), assigned_to_user_id);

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
      CREATE INDEX IF NOT EXISTS idx_social_auto_tenant_active ON social_automation_rules(LOWER(tenant_slug), is_active, account_id);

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
      CREATE UNIQUE INDEX IF NOT EXISTS idx_social_bio_pages_uniq ON social_bio_pages(LOWER(tenant_slug), slug);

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
      CREATE INDEX IF NOT EXISTS idx_social_bio_links_tenant_page ON social_bio_links(LOWER(tenant_slug), bio_page_id, sort_order);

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
      CREATE INDEX IF NOT EXISTS idx_social_listen_tenant_active ON social_listening_monitors(LOWER(tenant_slug), is_active);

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
      CREATE UNIQUE INDEX IF NOT EXISTS idx_social_mentions_uniq ON social_mentions(LOWER(tenant_slug), platform, external_id);
      CREATE INDEX IF NOT EXISTS idx_social_mentions_tenant_status ON social_mentions(LOWER(tenant_slug), status, sentiment);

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
      CREATE INDEX IF NOT EXISTS idx_social_ad_spends_tenant_period ON social_ad_spends(LOWER(tenant_slug), period_start, period_end);
      CREATE INDEX IF NOT EXISTS idx_social_ad_spends_tenant_utm ON social_ad_spends(LOWER(tenant_slug), utm_campaign);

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
      CREATE UNIQUE INDEX IF NOT EXISTS idx_social_creators_ref_uniq ON social_creators(LOWER(tenant_slug), referral_code);
      CREATE INDEX IF NOT EXISTS idx_social_creators_tenant_status ON social_creators(LOWER(tenant_slug), status);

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
      CREATE INDEX IF NOT EXISTS idx_social_creator_camp_tenant ON social_creator_campaigns(LOWER(tenant_slug), creator_id, payout_status);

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
      CREATE INDEX IF NOT EXISTS idx_social_advocacy_kits_tenant ON social_advocacy_kits(LOWER(tenant_slug), is_active, expires_at);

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
      CREATE UNIQUE INDEX IF NOT EXISTS idx_social_advocacy_shares_uniq ON social_advocacy_shares(LOWER(tenant_slug), tracking_code);
      CREATE INDEX IF NOT EXISTS idx_social_advocacy_shares_user ON social_advocacy_shares(LOWER(tenant_slug), user_id);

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
      CREATE INDEX IF NOT EXISTS idx_social_analytics_tenant_date ON social_analytics_daily(LOWER(tenant_slug), metric_date DESC, account_id);

      -- Ofia Voice AI (8 tables)
      CREATE TABLE IF NOT EXISTS voice_agents (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        name VARCHAR(255) NOT NULL,
        role_type VARCHAR(64) NOT NULL DEFAULT 'receptionist',
        vertical VARCHAR(64) NOT NULL DEFAULT 'retail',
        template_key VARCHAR(100) DEFAULT '',
        voice_id VARCHAR(100) NOT NULL DEFAULT 'en-NG-Standard-A',
        language VARCHAR(32) NOT NULL DEFAULT 'en-NG',
        model_name VARCHAR(100) NOT NULL DEFAULT 'gemini-2.0-flash',
        system_prompt TEXT NOT NULL DEFAULT '',
        greeting_text TEXT NOT NULL DEFAULT '',
        disclosure_text TEXT NOT NULL DEFAULT 'Hello, I am an automated AI assistant calling on behalf of this business.',
        operating_hours_json JSONB DEFAULT '{"timezone":"Africa/Lagos","start":"08:00","end":"18:00","days":[1,2,3,4,5,6]}'::jsonb,
        escalation_phone VARCHAR(64) DEFAULT '',
        escalation_role VARCHAR(64) DEFAULT 'manager',
        permitted_tools_json JSONB DEFAULT '[]'::jsonb,
        guardrails_json JSONB DEFAULT '{}'::jsonb,
        provider_agent_id VARCHAR(191) DEFAULT '',
        assigned_did_number VARCHAR(64) DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_voice_agents_tenant_status ON voice_agents(LOWER(tenant_slug), status, vertical);

      CREATE TABLE IF NOT EXISTS voice_knowledge_sources (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        agent_id VARCHAR(191) DEFAULT '',
        title VARCHAR(255) NOT NULL,
        source_type VARCHAR(32) NOT NULL DEFAULT 'faq',
        content_text TEXT NOT NULL DEFAULT '',
        document_url TEXT DEFAULT '',
        metadata_json JSONB DEFAULT '{}'::jsonb,
        last_synced_at TIMESTAMPTZ DEFAULT NULL,
        approved_by VARCHAR(191) DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_voice_kb_tenant_agent ON voice_knowledge_sources(LOWER(tenant_slug), agent_id, is_active);

      CREATE TABLE IF NOT EXISTS voice_workflows (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        agent_id VARCHAR(191) DEFAULT '',
        name VARCHAR(255) NOT NULL,
        trigger_event VARCHAR(64) NOT NULL,
        action_type VARCHAR(64) NOT NULL,
        config_json JSONB DEFAULT '{}'::jsonb,
        execution_count INT NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_voice_wf_tenant_trigger ON voice_workflows(LOWER(tenant_slug), trigger_event, is_active);

      CREATE TABLE IF NOT EXISTS voice_phone_numbers (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        phone_number VARCHAR(64) NOT NULL,
        provider VARCHAR(32) NOT NULL DEFAULT 'VOICEBIP',
        assigned_agent_id VARCHAR(191) DEFAULT '',
        direction VARCHAR(32) NOT NULL DEFAULT 'both',
        monthly_cost_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
        status VARCHAR(32) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_did_uniq ON voice_phone_numbers(LOWER(tenant_slug), phone_number);

      CREATE TABLE IF NOT EXISTS voice_call_sessions (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        agent_id VARCHAR(191) DEFAULT '',
        campaign_id VARCHAR(191) DEFAULT '',
        crm_call_id VARCHAR(191) DEFAULT '',
        external_call_id VARCHAR(191) DEFAULT '',
        direction VARCHAR(16) NOT NULL DEFAULT 'outbound',
        caller_phone VARCHAR(64) DEFAULT '',
        callee_phone VARCHAR(64) DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'queued',
        outcome VARCHAR(64) DEFAULT '',
        connected_seconds INT NOT NULL DEFAULT 0,
        billable_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
        provider_cost_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
        ai_cost_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
        task_completed BOOLEAN NOT NULL DEFAULT FALSE,
        transferred_to_human BOOLEAN NOT NULL DEFAULT FALSE,
        consent_recorded BOOLEAN NOT NULL DEFAULT TRUE,
        tool_calls_json JSONB DEFAULT '[]'::jsonb,
        transcript_json JSONB DEFAULT '[]'::jsonb,
        ai_summary TEXT DEFAULT '',
        recording_url TEXT DEFAULT '',
        linked_entity_type VARCHAR(64) DEFAULT '',
        linked_entity_id VARCHAR(191) DEFAULT '',
        started_at TIMESTAMPTZ DEFAULT NULL,
        ended_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_voice_sessions_tenant_created ON voice_call_sessions(LOWER(tenant_slug), created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_voice_sessions_tenant_agent ON voice_call_sessions(LOWER(tenant_slug), agent_id, direction);

      CREATE TABLE IF NOT EXISTS voice_usage_ledger (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        billing_period VARCHAR(16) NOT NULL,
        included_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
        topup_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
        used_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
        overage_minutes NUMERIC(10,2) NOT NULL DEFAULT 0,
        estimated_cost_ngn NUMERIC(14,2) NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_usage_period_uniq ON voice_usage_ledger(LOWER(tenant_slug), billing_period);

      CREATE TABLE IF NOT EXISTS voice_dnc_optouts (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        phone_number VARCHAR(64) NOT NULL,
        reason VARCHAR(255) DEFAULT 'caller_requested',
        source VARCHAR(64) DEFAULT 'voice_call',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_dnc_uniq ON voice_dnc_optouts(LOWER(tenant_slug), phone_number);

      CREATE TABLE IF NOT EXISTS voice_demo_sessions (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        vertical VARCHAR(64) NOT NULL,
        prospect_name VARCHAR(255) DEFAULT '',
        prospect_company VARCHAR(255) DEFAULT '',
        prospect_phone VARCHAR(64) DEFAULT '',
        prospect_email VARCHAR(255) DEFAULT '',
        transcript_json JSONB DEFAULT '[]'::jsonb,
        crm_lead_id VARCHAR(191) DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_voice_demo_tenant_created ON voice_demo_sessions(LOWER(tenant_slug), created_at DESC);

      -- Ofia AEC Practice Manager (20 tables)
      CREATE TABLE IF NOT EXISTS aec_projects (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        code VARCHAR(64) NOT NULL,
        title VARCHAR(255) NOT NULL,
        client_id VARCHAR(191) DEFAULT '',
        client_name VARCHAR(255) NOT NULL DEFAULT '',
        discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
        contract_type VARCHAR(64) NOT NULL DEFAULT 'percentage',
        contract_value NUMERIC(15,2) NOT NULL DEFAULT 0,
        construction_budget NUMERIC(15,2) NOT NULL DEFAULT 0,
        fee_pct NUMERIC(6,3) NOT NULL DEFAULT 0,
        retention_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00,
        current_stage VARCHAR(64) NOT NULL DEFAULT 'RIBA_0',
        status VARCHAR(32) NOT NULL DEFAULT 'active',
        site_location TEXT DEFAULT '',
        site_lat NUMERIC(10,7) DEFAULT NULL,
        site_lng NUMERIC(10,7) DEFAULT NULL,
        crm_deal_id VARCHAR(191) DEFAULT '',
        accounting_company_id VARCHAR(191) DEFAULT '',
        project_lead_id VARCHAR(191) DEFAULT '',
        start_date DATE DEFAULT NULL,
        target_end_date DATE DEFAULT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_projects_tenant_code ON aec_projects(LOWER(tenant_slug), code);
      CREATE INDEX IF NOT EXISTS idx_aec_projects_tenant_status ON aec_projects(LOWER(tenant_slug), status, created_at DESC);

      CREATE TABLE IF NOT EXISTS aec_project_stages (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        template_code VARCHAR(64) NOT NULL DEFAULT 'RIBA_0',
        sort_order INT NOT NULL DEFAULT 0,
        name VARCHAR(255) NOT NULL,
        weight_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
        fee_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        budgeted_hours NUMERIC(10,2) NOT NULL DEFAULT 0,
        due_date DATE DEFAULT NULL,
        signoff_status VARCHAR(32) NOT NULL DEFAULT 'pending',
        signed_by VARCHAR(191) DEFAULT '',
        signed_at TIMESTAMPTZ DEFAULT NULL,
        notes TEXT DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_stages_tenant_proj ON aec_project_stages(LOWER(tenant_slug), project_id, sort_order);

      CREATE TABLE IF NOT EXISTS aec_fee_milestones (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        stage_id VARCHAR(191) DEFAULT '',
        label VARCHAR(255) NOT NULL,
        calculation_basis VARCHAR(64) NOT NULL DEFAULT 'stage_pct',
        amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        vat_rate NUMERIC(5,2) NOT NULL DEFAULT 7.50,
        vat_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        wht_rate NUMERIC(5,2) NOT NULL DEFAULT 5.00,
        wht_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        retention_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        net_receivable NUMERIC(15,2) NOT NULL DEFAULT 0,
        status VARCHAR(32) NOT NULL DEFAULT 'planned',
        accounting_invoice_id VARCHAR(191) DEFAULT '',
        invoiced_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_fees_tenant_proj ON aec_fee_milestones(LOWER(tenant_slug), project_id, status);

      CREATE TABLE IF NOT EXISTS aec_variations (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        vo_number VARCHAR(64) NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        fee_delta NUMERIC(15,2) NOT NULL DEFAULT 0,
        days_delta INT NOT NULL DEFAULT 0,
        status VARCHAR(32) NOT NULL DEFAULT 'draft',
        requested_by VARCHAR(191) DEFAULT '',
        approved_by VARCHAR(191) DEFAULT '',
        approved_at TIMESTAMPTZ DEFAULT NULL,
        pdf_url TEXT DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_vo_tenant_num ON aec_variations(LOWER(tenant_slug), project_id, vo_number);

      CREATE TABLE IF NOT EXISTS aec_timesheets (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        stage_id VARCHAR(191) DEFAULT '',
        employee_id VARCHAR(191) NOT NULL,
        employee_name VARCHAR(255) NOT NULL DEFAULT '',
        discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
        work_date DATE NOT NULL,
        hours NUMERIC(6,2) NOT NULL DEFAULT 0,
        billable BOOLEAN NOT NULL DEFAULT TRUE,
        cost_rate NUMERIC(12,2) NOT NULL DEFAULT 0,
        billing_rate NUMERIC(12,2) NOT NULL DEFAULT 0,
        description TEXT DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'submitted',
        approved_by VARCHAR(191) DEFAULT '',
        approved_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_ts_tenant_proj ON aec_timesheets(LOWER(tenant_slug), project_id, work_date DESC);
      CREATE INDEX IF NOT EXISTS idx_aec_ts_tenant_emp ON aec_timesheets(LOWER(tenant_slug), employee_id, work_date DESC);

      CREATE TABLE IF NOT EXISTS aec_project_expenses (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        stage_id VARCHAR(191) DEFAULT '',
        category VARCHAR(64) NOT NULL DEFAULT 'site_travel',
        description TEXT NOT NULL DEFAULT '',
        amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        reimbursable BOOLEAN NOT NULL DEFAULT TRUE,
        receipt_url TEXT DEFAULT '',
        accounting_expense_id VARCHAR(191) DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'submitted',
        submitted_by VARCHAR(191) DEFAULT '',
        approved_by VARCHAR(191) DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_exp_tenant_proj ON aec_project_expenses(LOWER(tenant_slug), project_id, status);

      CREATE TABLE IF NOT EXISTS aec_drawings (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        stage_id VARCHAR(191) DEFAULT '',
        drawing_no VARCHAR(100) NOT NULL,
        title VARCHAR(255) NOT NULL,
        discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
        scale VARCHAR(32) DEFAULT '1:100',
        paper_size VARCHAR(16) DEFAULT 'A1',
        current_revision VARCHAR(32) NOT NULL DEFAULT 'P01',
        status VARCHAR(32) NOT NULL DEFAULT 'wip',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_dwg_tenant_no ON aec_drawings(LOWER(tenant_slug), project_id, drawing_no);
      CREATE INDEX IF NOT EXISTS idx_aec_dwg_tenant_status ON aec_drawings(LOWER(tenant_slug), status, discipline);

      CREATE TABLE IF NOT EXISTS aec_drawing_revisions (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        drawing_id VARCHAR(191) NOT NULL,
        project_id VARCHAR(191) NOT NULL,
        rev_code VARCHAR(32) NOT NULL,
        file_url TEXT NOT NULL,
        file_type VARCHAR(32) NOT NULL DEFAULT 'pdf',
        file_size_bytes BIGINT NOT NULL DEFAULT 0,
        checksum VARCHAR(128) DEFAULT '',
        uploaded_by VARCHAR(191) DEFAULT '',
        approved_by VARCHAR(191) DEFAULT '',
        approved_at TIMESTAMPTZ DEFAULT NULL,
        qr_token VARCHAR(128) NOT NULL,
        is_latest BOOLEAN NOT NULL DEFAULT TRUE,
        notes TEXT DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_rev_qr ON aec_drawing_revisions(qr_token);
      CREATE INDEX IF NOT EXISTS idx_aec_rev_tenant_dwg ON aec_drawing_revisions(LOWER(tenant_slug), drawing_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS aec_transmittals (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        transmittal_no VARCHAR(64) NOT NULL,
        recipient_name VARCHAR(255) NOT NULL,
        recipient_email VARCHAR(255) NOT NULL,
        recipient_role VARCHAR(64) DEFAULT 'client',
        purpose VARCHAR(64) NOT NULL DEFAULT 'for_approval',
        drawing_revision_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        pdf_url TEXT DEFAULT '',
        sent_by VARCHAR(191) DEFAULT '',
        sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        acknowledged_at TIMESTAMPTZ DEFAULT NULL,
        acknowledged_by VARCHAR(255) DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_tr_tenant_no ON aec_transmittals(LOWER(tenant_slug), project_id, transmittal_no);

      CREATE TABLE IF NOT EXISTS aec_site_reports (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        report_no VARCHAR(64) NOT NULL,
        visit_date DATE NOT NULL,
        weather VARCHAR(64) DEFAULT '',
        workforce_count INT NOT NULL DEFAULT 0,
        summary TEXT NOT NULL DEFAULT '',
        observations TEXT DEFAULT '',
        photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
        ncn_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
        site_lat NUMERIC(10,7) DEFAULT NULL,
        site_lng NUMERIC(10,7) DEFAULT NULL,
        pdf_url TEXT DEFAULT '',
        prepared_by VARCHAR(191) DEFAULT '',
        sent_to_client_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_site_tenant_proj ON aec_site_reports(LOWER(tenant_slug), project_id, visit_date DESC);

      CREATE TABLE IF NOT EXISTS aec_rfis (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        rfi_no VARCHAR(64) NOT NULL,
        discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
        subject VARCHAR(255) NOT NULL,
        question TEXT NOT NULL,
        raised_by_name VARCHAR(255) DEFAULT '',
        raised_by_type VARCHAR(32) NOT NULL DEFAULT 'contractor',
        assigned_to VARCHAR(191) DEFAULT '',
        due_date DATE DEFAULT NULL,
        response TEXT DEFAULT '',
        attachment_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
        status VARCHAR(32) NOT NULL DEFAULT 'open',
        closed_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_rfi_tenant_no ON aec_rfis(LOWER(tenant_slug), project_id, rfi_no);
      CREATE INDEX IF NOT EXISTS idx_aec_rfi_tenant_status ON aec_rfis(LOWER(tenant_slug), status, due_date);

      CREATE TABLE IF NOT EXISTS aec_submittals (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        submittal_no VARCHAR(64) NOT NULL,
        discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
        category VARCHAR(64) NOT NULL DEFAULT 'shop_drawing',
        title VARCHAR(255) NOT NULL,
        contractor_name VARCHAR(255) DEFAULT '',
        spec_ref VARCHAR(128) DEFAULT '',
        attachment_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
        review_action VARCHAR(32) NOT NULL DEFAULT 'pending',
        reviewer_notes TEXT DEFAULT '',
        reviewed_by VARCHAR(191) DEFAULT '',
        reviewed_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_sub_tenant_proj ON aec_submittals(LOWER(tenant_slug), project_id, review_action);

      CREATE TABLE IF NOT EXISTS aec_instructions (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        instruction_no VARCHAR(64) NOT NULL,
        instruction_type VARCHAR(16) NOT NULL DEFAULT 'AI',
        subject VARCHAR(255) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        cost_impact NUMERIC(15,2) NOT NULL DEFAULT 0,
        time_impact_days INT NOT NULL DEFAULT 0,
        issued_by VARCHAR(191) DEFAULT '',
        issued_at TIMESTAMPTZ DEFAULT NULL,
        pdf_url TEXT DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'draft',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_inst_tenant_proj ON aec_instructions(LOWER(tenant_slug), project_id, status);

      CREATE TABLE IF NOT EXISTS aec_snags (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        snag_no VARCHAR(64) NOT NULL,
        location VARCHAR(255) NOT NULL,
        discipline VARCHAR(64) NOT NULL DEFAULT 'architecture',
        severity VARCHAR(32) NOT NULL DEFAULT 'minor',
        description TEXT NOT NULL DEFAULT '',
        photo_before_url TEXT DEFAULT '',
        photo_after_url TEXT DEFAULT '',
        contractor_name VARCHAR(255) DEFAULT '',
        due_date DATE DEFAULT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'open',
        verified_by VARCHAR(191) DEFAULT '',
        verified_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_snags_tenant_proj ON aec_snags(LOWER(tenant_slug), project_id, status);

      CREATE TABLE IF NOT EXISTS aec_ipcs (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        ipc_number VARCHAR(64) NOT NULL,
        contractor_name VARCHAR(255) NOT NULL,
        valuation_period_start DATE DEFAULT NULL,
        valuation_period_end DATE DEFAULT NULL,
        gross_valuation NUMERIC(15,2) NOT NULL DEFAULT 0,
        previous_certified NUMERIC(15,2) NOT NULL DEFAULT 0,
        retention_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00,
        retention_deducted NUMERIC(15,2) NOT NULL DEFAULT 0,
        advance_recovery NUMERIC(15,2) NOT NULL DEFAULT 0,
        vat_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        wht_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        net_payable NUMERIC(15,2) NOT NULL DEFAULT 0,
        qs_verified_by VARCHAR(191) DEFAULT '',
        qs_verified_at TIMESTAMPTZ DEFAULT NULL,
        principal_certified_by VARCHAR(191) DEFAULT '',
        principal_certified_at TIMESTAMPTZ DEFAULT NULL,
        pdf_url TEXT DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'draft',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_ipc_tenant_num ON aec_ipcs(LOWER(tenant_slug), project_id, ipc_number);
      CREATE INDEX IF NOT EXISTS idx_aec_ipc_tenant_status ON aec_ipcs(LOWER(tenant_slug), status, created_at DESC);

      CREATE TABLE IF NOT EXISTS aec_subconsultants (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        vendor_id VARCHAR(191) DEFAULT '',
        firm_name VARCHAR(255) NOT NULL,
        discipline VARCHAR(64) NOT NULL DEFAULT 'structural',
        contact_name VARCHAR(255) DEFAULT '',
        contact_email VARCHAR(255) DEFAULT '',
        fee_basis VARCHAR(32) NOT NULL DEFAULT 'lump_sum',
        agreed_fee NUMERIC(15,2) NOT NULL DEFAULT 0,
        back_to_back BOOLEAN NOT NULL DEFAULT TRUE,
        status VARCHAR(32) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_subcon_tenant_proj ON aec_subconsultants(LOWER(tenant_slug), project_id, status);

      CREATE TABLE IF NOT EXISTS aec_subconsultant_bills (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        subconsultant_id VARCHAR(191) NOT NULL,
        stage_id VARCHAR(191) DEFAULT '',
        milestone_label VARCHAR(255) NOT NULL,
        amount NUMERIC(15,2) NOT NULL DEFAULT 0,
        invoice_ref VARCHAR(128) DEFAULT '',
        file_url TEXT DEFAULT '',
        deliverable_verified BOOLEAN NOT NULL DEFAULT FALSE,
        accounting_bill_id VARCHAR(191) DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_subbill_tenant_proj ON aec_subconsultant_bills(LOWER(tenant_slug), project_id, status);

      CREATE TABLE IF NOT EXISTS aec_permits (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        authority_name VARCHAR(255) NOT NULL,
        permit_type VARCHAR(128) NOT NULL,
        ref_no VARCHAR(128) DEFAULT '',
        submitted_at DATE DEFAULT NULL,
        query_notes TEXT DEFAULT '',
        approved_at DATE DEFAULT NULL,
        expiry_date DATE DEFAULT NULL,
        document_url TEXT DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'preparing',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_permits_tenant_proj ON aec_permits(LOWER(tenant_slug), project_id, status);

      CREATE TABLE IF NOT EXISTS aec_practice_licenses (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        holder_type VARCHAR(32) NOT NULL DEFAULT 'firm',
        employee_id VARCHAR(191) DEFAULT '',
        body_name VARCHAR(64) NOT NULL,
        license_or_policy_no VARCHAR(128) NOT NULL,
        seal_code VARCHAR(128) DEFAULT '',
        issued_at DATE DEFAULT NULL,
        expiry_date DATE DEFAULT NULL,
        document_url TEXT DEFAULT '',
        status VARCHAR(32) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_aec_lic_tenant_body ON aec_practice_licenses(LOWER(tenant_slug), body_name, expiry_date);

      CREATE TABLE IF NOT EXISTS aec_external_links (
        id VARCHAR(191) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        project_id VARCHAR(191) NOT NULL,
        collaborator_type VARCHAR(32) NOT NULL,
        collaborator_name VARCHAR(255) NOT NULL,
        collaborator_email VARCHAR(255) NOT NULL,
        token_hash VARCHAR(255) NOT NULL,
        scope_json JSONB NOT NULL DEFAULT '["rfi_submit","submittal_upload"]'::jsonb,
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ DEFAULT NULL,
        last_accessed_at TIMESTAMPTZ DEFAULT NULL,
        created_by VARCHAR(191) DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_aec_ext_token ON aec_external_links(token_hash);
      CREATE INDEX IF NOT EXISTS idx_aec_ext_tenant_proj ON aec_external_links(LOWER(tenant_slug), project_id, expires_at);

      -- CRM Sales Calendar & Multi-Channel Reminders
      CREATE TABLE IF NOT EXISTS crm_calendar_events (
        id VARCHAR(100) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        title VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        activity_type VARCHAR(48) NOT NULL DEFAULT 'call',
        priority VARCHAR(24) NOT NULL DEFAULT 'medium',
        status VARCHAR(32) NOT NULL DEFAULT 'scheduled',
        start_at TIMESTAMPTZ NOT NULL,
        end_at TIMESTAMPTZ NOT NULL,
        all_day BOOLEAN NOT NULL DEFAULT FALSE,
        timezone VARCHAR(64) NOT NULL DEFAULT 'Africa/Lagos',
        location VARCHAR(255) DEFAULT '',
        meeting_link VARCHAR(500) DEFAULT '',
        lead_id VARCHAR(191) DEFAULT '',
        deal_id VARCHAR(191) DEFAULT '',
        account_id VARCHAR(191) DEFAULT '',
        quotation_id VARCHAR(191) DEFAULT '',
        activity_id VARCHAR(191) DEFAULT '',
        contact_name VARCHAR(255) DEFAULT '',
        company_name VARCHAR(255) DEFAULT '',
        owner_id VARCHAR(191) NOT NULL DEFAULT '',
        owner_name VARCHAR(255) DEFAULT '',
        owner_email VARCHAR(255) DEFAULT '',
        owner_phone VARCHAR(64) DEFAULT '',
        attendee_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        visibility VARCHAR(32) NOT NULL DEFAULT 'team',
        recurrence VARCHAR(32) NOT NULL DEFAULT 'none',
        recurrence_until DATE DEFAULT NULL,
        reminder_offsets JSONB NOT NULL DEFAULT '[30]'::jsonb,
        reminder_channels JSONB NOT NULL DEFAULT '["in_app","email"]'::jsonb,
        snoozed_until TIMESTAMPTZ DEFAULT NULL,
        completed_at TIMESTAMPTZ DEFAULT NULL,
        outcome_notes TEXT DEFAULT '',
        created_by VARCHAR(191) DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_crm_cal_evt_tenant_start ON crm_calendar_events (LOWER(tenant_slug), start_at ASC);
      CREATE INDEX IF NOT EXISTS idx_crm_cal_evt_tenant_status ON crm_calendar_events (LOWER(tenant_slug), status);
      CREATE INDEX IF NOT EXISTS idx_crm_cal_evt_tenant_owner_start ON crm_calendar_events (LOWER(tenant_slug), LOWER(owner_id), start_at ASC);

      CREATE TABLE IF NOT EXISTS crm_calendar_reminders (
        id VARCHAR(100) PRIMARY KEY,
        tenant_slug VARCHAR(191) NOT NULL,
        tenant_id VARCHAR(191) DEFAULT '',
        event_id VARCHAR(100) NOT NULL,
        dedup_key VARCHAR(255) NOT NULL,
        offset_minutes INT NOT NULL DEFAULT 30,
        channel VARCHAR(32) NOT NULL DEFAULT 'in_app',
        recipient_user_id VARCHAR(191) NOT NULL DEFAULT '',
        recipient_email VARCHAR(255) DEFAULT '',
        recipient_phone VARCHAR(64) DEFAULT '',
        scheduled_for TIMESTAMPTZ NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'pending',
        sent_at TIMESTAMPTZ DEFAULT NULL,
        read_at TIMESTAMPTZ DEFAULT NULL,
        error_message TEXT DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (tenant_slug, dedup_key)
      );
      CREATE INDEX IF NOT EXISTS idx_crm_cal_rem_tenant_due ON crm_calendar_reminders (LOWER(tenant_slug), status, scheduled_for ASC);
      CREATE INDEX IF NOT EXISTS idx_crm_cal_rem_tenant_user ON crm_calendar_reminders (LOWER(tenant_slug), LOWER(recipient_user_id), status);
      CREATE INDEX IF NOT EXISTS idx_crm_cal_rem_tenant_event ON crm_calendar_reminders (LOWER(tenant_slug), event_id);

      CREATE TABLE IF NOT EXISTS crm_whatsapp_settings (
        tenant_slug VARCHAR(191) PRIMARY KEY,
        tenant_id VARCHAR(191) DEFAULT '',
        enabled BOOLEAN NOT NULL DEFAULT FALSE,
        phone_number_id VARCHAR(191) DEFAULT '',
        waba_id VARCHAR(191) DEFAULT '',
        access_token_encrypted TEXT DEFAULT '',
        template_name VARCHAR(191) DEFAULT '',
        template_language VARCHAR(32) DEFAULT 'en_US',
        default_country_code VARCHAR(16) DEFAULT '234',
        updated_by VARCHAR(191) DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_crm_wa_settings_tenant ON crm_whatsapp_settings (LOWER(tenant_slug));
    `;

    return {
      success: true,
      message: "Dedicated database successfully provisioned with all commerce, inventory, bookings, fleet mobility, dispatch, workforce, strategy & CRM quotations schemas.",
    };
  } catch (err: any) {
    return {
      success: false,
      message: "Schema bootstrap failed: " + err.message,
    };
  }
}
