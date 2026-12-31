package db

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"os"
	"strings"
	"sync"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"nexa/logistics_service/internal/models"
	"nexa/logistics_service/internal/redis"
)

type cachedTenantURL struct {
	url       string
	expiresAt time.Time
}

type tenantPoolEntry struct {
	dsn string
	gdb *gorm.DB
}

var (
	PlatformDB         *gorm.DB
	MasterDB           *gorm.DB
	RedisClient        *redis.Client
	tenantGormPools    = make(map[string]*tenantPoolEntry)
	tenantURLCache     = make(map[string]cachedTenantURL)
	tenantURLTTL       = 60 * time.Second
	poolMu             sync.Mutex
	legacyFallbackWarn sync.Once
)

func SetRedisClient(rc *redis.Client) {
	RedisClient = rc
}

// InitMasterDB initializes the lightweight MasterDB connection pool from MASTER_DATABASE_URL.
// If unset, it logs a loud warning and leaves MasterDB nil (temporary Option 2 fallback mode).
func InitMasterDB() *gorm.DB {
	masterURL := strings.TrimSpace(os.Getenv("MASTER_DATABASE_URL"))
	if masterURL == "" {
		log.Println("⚠️ [service_logistics] MASTER_DATABASE_URL is not set; falling back to legacy read-only tenant_infrastructures until MASTER_DATABASE_URL is configured.")
		MasterDB = nil
		return nil
	}

	log.Println("🐘 [service_logistics] Connecting to Master Registry database (platform_tenants)...")
	dialector := postgres.New(postgres.Config{
		DSN:                  masterURL,
		PreferSimpleProtocol: true,
	})

	gdb, err := gorm.Open(dialector, &gorm.Config{
		PrepareStmt:                              false,
		DisableForeignKeyConstraintWhenMigrating: true,
		Logger:                                   logger.Default.LogMode(logger.Warn),
	})
	if err != nil {
		log.Printf("⚠️ [service_logistics] Failed to connect to MASTER_DATABASE_URL: %v. Falling back to legacy read-only tenant_infrastructures.", err)
		MasterDB = nil
		return nil
	}

	if sqlDB, err := gdb.DB(); err == nil {
		sqlDB.SetMaxOpenConns(5)
		sqlDB.SetMaxIdleConns(2)
		sqlDB.SetConnMaxLifetime(10 * time.Minute)
	}

	MasterDB = gdb
	log.Println("✅ [service_logistics] Master Registry database connected successfully")
	return MasterDB
}

// InvalidateTenantURLCache clears the cached dedicated database URL for a tenant slug/domain.
func InvalidateTenantURLCache(slugOrOrgID string) {
	norm := strings.ToLower(strings.TrimSpace(slugOrOrgID))
	if norm == "" {
		return
	}
	poolMu.Lock()
	defer poolMu.Unlock()
	delete(tenantURLCache, norm)
}

func resolveTenantDatabaseURL(norm string) (string, error) {
	now := time.Now()
	poolMu.Lock()
	if cached, ok := tenantURLCache[norm]; ok && cached.url != "" && now.Before(cached.expiresAt) {
		poolMu.Unlock()
		return cached.url, nil
	}
	poolMu.Unlock()

	var targetURL string

	// 1. Check Redis for cached tenant dedicated database URL (60s TTL)
	if RedisClient != nil && RedisClient.IsAvailable() {
		var cachedURL string
		cacheKey := RedisClient.BuildGlobalKey("tenant_db", norm)
		if err := RedisClient.Get(context.Background(), cacheKey, &cachedURL); err == nil && strings.TrimSpace(cachedURL) != "" {
			targetURL = strings.TrimSpace(cachedURL)
		}
	}

	// 2. Query single source of truth: platform_tenants on MasterDB
	if targetURL == "" && MasterDB != nil {
		var fetchedURL sql.NullString
		err := MasterDB.Raw(`
			SELECT database_url
			FROM platform_tenants
			WHERE (LOWER(slug) = $1
			       OR REPLACE(LOWER(slug), '-', '') = REPLACE($1, '-', '')
			       OR LOWER(id) = $1
			       OR LOWER(domain) = $1)
			  AND COALESCE(database_url, '') <> ''
			LIMIT 1`, norm).Scan(&fetchedURL).Error

		if err == nil && fetchedURL.Valid && strings.TrimSpace(fetchedURL.String) != "" {
			targetURL = strings.TrimSpace(fetchedURL.String)
		}
	}

	// 3. Temporary Option 2 fallback ONLY when MasterDB is nil.
	if targetURL == "" && MasterDB == nil && PlatformDB != nil {
		legacyFallbackWarn.Do(func() {
			log.Println("⚠️ [service_logistics] Reading legacy tenant_infrastructures (MasterDB unavailable). Set MASTER_DATABASE_URL to switch to platform_tenants.")
		})
		var fetchedURL sql.NullString
		err := PlatformDB.Raw(`
			SELECT ti.database_url 
			FROM tenant_infrastructures ti
			LEFT JOIN "Organization" o ON LOWER(o.slug) = LOWER(ti.tenant_slug)
			WHERE (LOWER(ti.tenant_slug) = $1 OR LOWER(o.id::text) = $1 OR LOWER(o.slug) = $1)
			  AND ti.is_custom_db = true
			LIMIT 1`, norm).Scan(&fetchedURL).Error

		if err == nil && fetchedURL.Valid && strings.TrimSpace(fetchedURL.String) != "" {
			targetURL = strings.TrimSpace(fetchedURL.String)
		}
	}

	if targetURL == "" {
		return "", fmt.Errorf("strict multi-tenancy: no dedicated database found for tenant '%s'", norm)
	}

	poolMu.Lock()
	tenantURLCache[norm] = cachedTenantURL{
		url:       targetURL,
		expiresAt: time.Now().Add(tenantURLTTL),
	}
	poolMu.Unlock()

	if RedisClient != nil && RedisClient.IsAvailable() {
		cacheKey := RedisClient.BuildGlobalKey("tenant_db", norm)
		_ = RedisClient.Set(context.Background(), cacheKey, targetURL, tenantURLTTL)
	}

	return targetURL, nil
}

type TenantOrgInfo struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Slug         string `json:"slug"`
	Domain       string `json:"domain"`
	Logo         string `json:"logo"`
	PrimaryColor string `json:"primary_color"`
	DatabaseURL  string `json:"database_url"`
}

func InitDB() *gorm.DB {
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		databaseURL = os.Getenv("DB_DSN")
	}

	if databaseURL == "" {
		log.Println("⚠️ Warning: No DATABASE_URL set for service_logistics.")
		return nil
	}

	log.Println("🐘 Connecting to Neon Postgres Platform database...")
	dialector := postgres.New(postgres.Config{
		DSN:                  databaseURL,
		PreferSimpleProtocol: true,
	})

	gormDB, err := gorm.Open(dialector, &gorm.Config{
		PrepareStmt:                              false,
		DisableForeignKeyConstraintWhenMigrating: true,
		Logger:                                   logger.Default.LogMode(logger.Warn),
	})
	if err != nil {
		log.Printf("⚠️ Warning: Failed to connect to platform database: %v", err)
		PlatformDB = nil
		return nil
	}

	PlatformDB = gormDB

	sqlDB, err := PlatformDB.DB()
	if err == nil {
		sqlDB.SetMaxOpenConns(15)
		sqlDB.SetMaxIdleConns(5)
		sqlDB.SetConnMaxLifetime(10 * time.Minute)
	}

	log.Println("✅ Platform database connection initialized successfully for service_logistics")
	InitMasterDB()
	return PlatformDB
}

// GetDBForTenant dynamically resolves and returns the dedicated GORM database connection for a tenant
func GetDBForTenant(slugOrOrgID string) (*gorm.DB, error) {
	norm := strings.ToLower(strings.TrimSpace(slugOrOrgID))
	if norm == "" {
		return nil, fmt.Errorf("empty tenant identifier")
	}

	targetURL, err := resolveTenantDatabaseURL(norm)
	if err != nil {
		return nil, err
	}

	poolMu.Lock()
	defer poolMu.Unlock()

	if existing, ok := tenantGormPools[norm]; ok && existing != nil && existing.dsn == targetURL {
		return existing.gdb, nil
	}

	log.Printf("🐘 Initializing dedicated Neon project database pool for tenant '%s'...", norm)
	gdb, err := gorm.Open(postgres.New(postgres.Config{
		DSN:                  targetURL,
		PreferSimpleProtocol: true,
	}), &gorm.Config{
		PrepareStmt:                              false,
		DisableForeignKeyConstraintWhenMigrating: true,
		Logger:                                   logger.Default.LogMode(logger.Warn),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to connect to dedicated Neon DB for tenant '%s': %w", norm, err)
	}

	sDB, err := gdb.DB()
	if err == nil {
		sDB.SetMaxOpenConns(15)
		sDB.SetMaxIdleConns(5)
		sDB.SetConnMaxLifetime(15 * time.Minute)
	}

	oldEntry := tenantGormPools[norm]
	tenantGormPools[norm] = &tenantPoolEntry{dsn: targetURL, gdb: gdb}
	if oldEntry != nil && oldEntry.gdb != nil {
		if oldSQLDB, err := oldEntry.gdb.DB(); err == nil && oldSQLDB != nil {
			log.Printf("🔄 service_logistics: Rotating dedicated DB pool for tenant '%s' after credential update; draining old pool for 5s", norm)
			time.AfterFunc(5*time.Second, func() {
				_ = oldSQLDB.Close()
			})
		}
	}

	// Auto migrate logistics tables onto this dedicated database if not present
	_ = gdb.AutoMigrate(
		&models.Shipment{},
		&models.Waypoint{},
		&models.CourierDriver{},
		&models.CourierPayoutAccount{},
		&models.DeliveryZoneRate{},
		&models.DispatchTicket{},
	)
	_ = gdb.Exec("CREATE INDEX IF NOT EXISTS idx_shipments_tenant_created ON shipments(LOWER(tenant_slug), created_at DESC);").Error
	_ = gdb.Exec("CREATE INDEX IF NOT EXISTS idx_shipments_tenant_status ON shipments(LOWER(tenant_slug), status);").Error
	_ = gdb.Exec("CREATE INDEX IF NOT EXISTS idx_drivers_tenant_status ON courier_drivers(LOWER(tenant_slug), status);").Error
	_ = gdb.Exec("CREATE INDEX IF NOT EXISTS idx_dispatch_tenant_status ON dispatch_tickets(LOWER(tenant_slug), status);").Error

	return gdb, nil
}

// GetAllActiveTenants returns all tenant organizations and their database configs
func GetAllActiveTenants() ([]TenantOrgInfo, error) {
	type QueryResult struct {
		ID          string
		Name        string
		Slug        string
		Domain      sql.NullString
		Logo        sql.NullString
		DatabaseURL sql.NullString
	}

	var results []QueryResult
	var err error

	if MasterDB != nil {
		err = MasterDB.Raw(`
			SELECT id, name, slug, COALESCE(domain, '') AS domain, COALESCE(logo, '') AS logo, database_url
			FROM platform_tenants
			WHERE COALESCE(database_url, '') <> ''
			  AND LOWER(COALESCE(status, 'active')) <> 'deleted'
		`).Scan(&results).Error
	} else if PlatformDB != nil {
		legacyFallbackWarn.Do(func() {
			log.Println("⚠️ [service_logistics] Reading legacy tenant_infrastructures (MasterDB unavailable). Set MASTER_DATABASE_URL to switch to platform_tenants.")
		})
		err = PlatformDB.Raw(`
			SELECT o.id, o.name, o.slug, o.domain, o.logo, ti.database_url
			FROM "Organization" o
			JOIN tenant_infrastructures ti ON LOWER(ti.tenant_slug) = LOWER(o.slug)
			WHERE ti.is_custom_db = true AND ti.database_url != ''
		`).Scan(&results).Error
	} else {
		return nil, fmt.Errorf("no master or platform database initialized")
	}

	if err != nil {
		return nil, err
	}

	var tenants []TenantOrgInfo
	for _, r := range results {
		tenants = append(tenants, TenantOrgInfo{
			ID:           r.ID,
			Name:         r.Name,
			Slug:         r.Slug,
			Domain:       r.Domain.String,
			Logo:         r.Logo.String,
			PrimaryColor: "#146EF5",
			DatabaseURL:  r.DatabaseURL.String,
		})
	}
	return tenants, nil
}
