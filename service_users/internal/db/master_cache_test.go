package db

import (
	"testing"
	"time"
)

func TestTenantInfraCacheTTLAndInvalidation(t *testing.T) {
	origTTL := tenantInfraTTL
	tenantInfraTTL = 50 * time.Millisecond
	defer func() {
		tenantInfraTTL = origTTL
		InvalidateTenantInfraCache("unit-test-tenant")
	}()

	cfg := TenantInfraConfig{
		Slug:            "unit-test-tenant",
		DatabaseURL:     "postgresql://tenant-dsn-1",
		CloudinaryURL:   "cloudinary://cloud-1",
		IsCustomDB:      true,
		IsCustomStorage: true,
		ExpiresAt:       time.Now().Add(tenantInfraTTL),
	}
	cacheTenantInfra("alias-key", cfg)

	got, err := ResolveTenantInfrastructure("alias-key")
	if err != nil || got == nil {
		t.Fatalf("expected cache hit, got cfg=%v err=%v", got, err)
	}
	if got.DatabaseURL != "postgresql://tenant-dsn-1" {
		t.Fatalf("unexpected DatabaseURL: %q", got.DatabaseURL)
	}

	// Wait for TTL expiry
	time.Sleep(65 * time.Millisecond)
	got, err = ResolveTenantInfrastructure("alias-key")
	if err != nil || got != nil {
		t.Fatalf("expected cache miss after TTL expiry (no DB), got cfg=%v err=%v", got, err)
	}

	// Invalidation clears both alias and canonical slug
	cfg.ExpiresAt = time.Now().Add(time.Minute)
	cacheTenantInfra("www.example.com", cfg)
	InvalidateTenantInfraCache("unit-test-tenant")

	if got, _ := ResolveTenantInfrastructure("www.example.com"); got != nil {
		t.Fatal("expected alias cache entry to be cleared when invalidating canonical slug")
	}
}
