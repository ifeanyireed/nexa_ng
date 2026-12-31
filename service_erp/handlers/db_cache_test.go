package handlers

import (
	"testing"
	"time"
)

func TestTenantProjectCacheTTLAndRotation(t *testing.T) {
	origTTL := tenantProjectTTL
	tenantProjectTTL = 50 * time.Millisecond
	defer func() {
		tenantProjectTTL = origTTL
		InvalidateTenantProjectCache("unit-test-tenant")
	}()

	RegisterTenantProject("unit-test-tenant", "postgresql://old-dsn", "cloudinary://old")

	dbURL, cloudURL, ok := resolveTenantProject("unit-test-tenant")
	if !ok {
		t.Fatal("expected cache hit for registered tenant")
	}
	if dbURL != "postgresql://old-dsn" || cloudURL != "cloudinary://old" {
		t.Fatalf("unexpected cached values: db=%q cloud=%q", dbURL, cloudURL)
	}

	// Simulate credential rotation update
	RegisterTenantProject("unit-test-tenant", "postgresql://new-dsn", "cloudinary://new")
	dbURL, cloudURL, ok = resolveTenantProject("unit-test-tenant")
	if !ok || dbURL != "postgresql://new-dsn" || cloudURL != "cloudinary://new" {
		t.Fatalf("expected updated values after rotation, got ok=%v db=%q cloud=%q", ok, dbURL, cloudURL)
	}

	// Wait for TTL expiry
	time.Sleep(65 * time.Millisecond)
	_, _, ok = resolveTenantProject("unit-test-tenant")
	if ok {
		t.Fatal("expected cache miss after TTL expiry")
	}

	// Explicit invalidation
	RegisterTenantProject("unit-test-tenant", "postgresql://dsn-3", "")
	InvalidateTenantProjectCache("UNIT-TEST-TENANT")
	_, _, ok = resolveTenantProject("unit-test-tenant")
	if ok {
		t.Fatal("expected cache miss after explicit invalidation")
	}
}
