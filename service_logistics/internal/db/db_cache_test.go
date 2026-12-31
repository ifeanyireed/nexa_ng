package db

import (
	"testing"
	"time"
)

func TestTenantURLCacheTTLAndInvalidation(t *testing.T) {
	origTTL := tenantURLTTL
	tenantURLTTL = 50 * time.Millisecond
	defer func() {
		tenantURLTTL = origTTL
		InvalidateTenantURLCache("unit-test-tenant")
	}()

	poolMu.Lock()
	tenantURLCache["unit-test-tenant"] = cachedTenantURL{
		url:       "postgresql://tenant-dsn-1",
		expiresAt: time.Now().Add(tenantURLTTL),
	}
	poolMu.Unlock()

	got, err := resolveTenantDatabaseURL("unit-test-tenant")
	if err != nil {
		t.Fatalf("expected cache hit, got error: %v", err)
	}
	if got != "postgresql://tenant-dsn-1" {
		t.Fatalf("unexpected cached URL: %q", got)
	}

	// Wait for TTL expiry -> with no DB/Redis configured, lookup must fail
	time.Sleep(65 * time.Millisecond)
	if _, err := resolveTenantDatabaseURL("unit-test-tenant"); err == nil {
		t.Fatal("expected error after TTL expiry with no MasterDB/PlatformDB")
	}

	// Explicit invalidation
	poolMu.Lock()
	tenantURLCache["unit-test-tenant"] = cachedTenantURL{
		url:       "postgresql://tenant-dsn-2",
		expiresAt: time.Now().Add(time.Minute),
	}
	poolMu.Unlock()

	InvalidateTenantURLCache("UNIT-TEST-TENANT")
	if _, err := resolveTenantDatabaseURL("unit-test-tenant"); err == nil {
		t.Fatal("expected error after explicit invalidation")
	}
}
