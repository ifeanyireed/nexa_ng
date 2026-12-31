package db

import (
	"database/sql"
	"log"
	"os"
	"strings"
	"sync"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// MasterDB connects to the Ofia Master Registry database holding platform_tenants.
// Configured via MASTER_DATABASE_URL.
var MasterDB *gorm.DB

// TenantInfraConfig holds the resolved infrastructure configuration for a tenant.
type TenantInfraConfig struct {
	Slug            string
	DatabaseURL     string
	CloudinaryURL   string
	IsCustomDB      bool
	IsCustomStorage bool
	ExpiresAt       time.Time
}

var (
	tenantInfraTTL     = 60 * time.Second
	tenantInfraMu      sync.RWMutex
	tenantInfraCache   = make(map[string]TenantInfraConfig)
	legacyFallbackWarn sync.Once
)

// InitMasterDB initializes the lightweight MasterDB connection pool from MASTER_DATABASE_URL.
// If unset, it logs a loud warning and leaves MasterDB nil (temporary Option 2 fallback mode).
func InitMasterDB() *gorm.DB {
	masterURL := strings.TrimSpace(os.Getenv("MASTER_DATABASE_URL"))
	if masterURL == "" {
		log.Println("⚠️ [service_users] MASTER_DATABASE_URL is not set; falling back to legacy read-only tenant_infrastructures until MASTER_DATABASE_URL is configured.")
		MasterDB = nil
		return nil
	}

	log.Println("🐘 [service_users] Connecting to Master Registry database (platform_tenants)...")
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
		log.Printf("⚠️ [service_users] Failed to connect to MASTER_DATABASE_URL: %v. Falling back to legacy read-only tenant_infrastructures.", err)
		MasterDB = nil
		return nil
	}

	if sqlDB, err := gdb.DB(); err == nil {
		sqlDB.SetMaxOpenConns(5)
		sqlDB.SetMaxIdleConns(2)
		sqlDB.SetConnMaxLifetime(10 * time.Minute)
	}

	MasterDB = gdb
	log.Println("✅ [service_users] Master Registry database connected successfully")
	return MasterDB
}

// InvalidateTenantInfraCache clears cached infrastructure config for a tenant slug/domain.
func InvalidateTenantInfraCache(slugOrID string) {
	norm := strings.ToLower(strings.TrimSpace(slugOrID))
	if norm == "" {
		return
	}
	stripped := strings.TrimPrefix(norm, "www.")
	tenantInfraMu.Lock()
	defer tenantInfraMu.Unlock()
	delete(tenantInfraCache, norm)
	delete(tenantInfraCache, stripped)
	delete(tenantInfraCache, "www."+stripped)
	for k, v := range tenantInfraCache {
		if strings.ToLower(v.Slug) == norm || strings.ToLower(v.Slug) == stripped {
			delete(tenantInfraCache, k)
		}
	}
}

// ResolveTenantInfrastructure resolves database_url and cloudinary_url for a tenant
// from platform_tenants (MasterDB) with a 60-second in-memory TTL cache.
// Falls back to legacy read-only tenant_infrastructures ONLY when MasterDB is nil.
func ResolveTenantInfrastructure(slugOrID string) (*TenantInfraConfig, error) {
	norm := strings.ToLower(strings.TrimSpace(slugOrID))
	if norm == "" {
		return nil, nil
	}

	now := time.Now()
	tenantInfraMu.RLock()
	if cached, ok := tenantInfraCache[norm]; ok && now.Before(cached.ExpiresAt) {
		tenantInfraMu.RUnlock()
		cfg := cached
		return &cfg, nil
	}
	tenantInfraMu.RUnlock()

	if MasterDB != nil {
		var row struct {
			Slug            string
			DatabaseURL     sql.NullString
			CloudinaryURL   sql.NullString
			IsCustomDB      bool
			IsCustomStorage bool
		}
		err := MasterDB.Raw(`
			SELECT slug,
			       COALESCE(database_url, '') AS database_url,
			       COALESCE(cloudinary_url, '') AS cloudinary_url,
			       COALESCE(is_custom_db, false) AS is_custom_db,
			       COALESCE(is_custom_storage, false) AS is_custom_storage
			FROM platform_tenants
			WHERE LOWER(slug) = $1
			   OR REPLACE(LOWER(slug), '-', '') = REPLACE($1, '-', '')
			   OR LOWER(id) = $1
			   OR LOWER(domain) = $1
			LIMIT 1
		`, norm).Scan(&row).Error
		if err != nil {
			return nil, err
		}
		if row.Slug == "" && !row.DatabaseURL.Valid && !row.CloudinaryURL.Valid {
			return nil, nil
		}
		dbURL := strings.TrimSpace(row.DatabaseURL.String)
		cloudURL := strings.TrimSpace(row.CloudinaryURL.String)
		cfg := TenantInfraConfig{
			Slug:            row.Slug,
			DatabaseURL:     dbURL,
			CloudinaryURL:   cloudURL,
			IsCustomDB:      row.IsCustomDB || dbURL != "",
			IsCustomStorage: row.IsCustomStorage || cloudURL != "",
			ExpiresAt:       time.Now().Add(tenantInfraTTL),
		}
		cacheTenantInfra(norm, cfg)
		return &cfg, nil
	}

	// Temporary Option 2 fallback ONLY when MasterDB is nil.
	if DB != nil {
		legacyFallbackWarn.Do(func() {
			log.Println("⚠️ [service_users] Reading legacy tenant_infrastructures (MasterDB unavailable). Set MASTER_DATABASE_URL to switch to platform_tenants.")
		})
		var row struct {
			TenantSlug      string
			DatabaseURL     sql.NullString
			CloudinaryURL   sql.NullString
			IsCustomDB      bool
			IsCustomStorage bool
		}
		err := DB.Raw(`
			SELECT tenant_slug,
			       COALESCE(database_url, '') AS database_url,
			       COALESCE(cloudinary_url, '') AS cloudinary_url,
			       COALESCE(is_custom_db, false) AS is_custom_db,
			       COALESCE(is_custom_storage, false) AS is_custom_storage
			FROM tenant_infrastructures
			WHERE LOWER(tenant_slug) = $1
			LIMIT 1
		`, norm).Scan(&row).Error
		if err != nil {
			return nil, err
		}
		if row.TenantSlug == "" {
			return nil, nil
		}
		cfg := TenantInfraConfig{
			Slug:            row.TenantSlug,
			DatabaseURL:     strings.TrimSpace(row.DatabaseURL.String),
			CloudinaryURL:   strings.TrimSpace(row.CloudinaryURL.String),
			IsCustomDB:      row.IsCustomDB,
			IsCustomStorage: row.IsCustomStorage,
			ExpiresAt:       time.Now().Add(tenantInfraTTL),
		}
		cacheTenantInfra(norm, cfg)
		return &cfg, nil
	}

	return nil, nil
}

func cacheTenantInfra(lookupKey string, cfg TenantInfraConfig) {
	tenantInfraMu.Lock()
	defer tenantInfraMu.Unlock()
	tenantInfraCache[lookupKey] = cfg
	if canon := strings.ToLower(strings.TrimSpace(cfg.Slug)); canon != "" && canon != lookupKey {
		tenantInfraCache[canon] = cfg
	}
}
