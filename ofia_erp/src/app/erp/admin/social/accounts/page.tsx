"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaModal } from "@/components/nexa/NexaModal";
import {
  socialFetch,
  type SocialAccountRecord,
  type SocialProviderStatus,
} from "@/lib/social-client";
import { getClientTenantSlug } from "@/lib/accounting-client";
import {
  Globe,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Lock,
  ExternalLink,
  RefreshCw,
  Loader2,
  Key,
} from "lucide-react";

function SocialAccountsContent() {
  const searchParams = useSearchParams();
  const connectedParam = searchParams.get("connected");
  const errorParam = searchParams.get("error");

  const [accounts, setAccounts] = useState<SocialAccountRecord[]>([]);
  const [providers, setProviders] = useState<SocialProviderStatus[]>([]);
  const [quota, setQuota] = useState<{ used: number; limit: number }>({ used: 0, limit: 5 });
  const [vaultConfigured, setVaultConfigured] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Manual / Token Connect Modal
  const [manualProvider, setManualProvider] = useState<SocialProviderStatus | null>(null);
  const [manualHandle, setManualHandle] = useState("");
  const [manualDisplayName, setManualDisplayName] = useState("");
  const [manualExternalId, setManualExternalId] = useState("");
  const [manualAccessToken, setManualAccessToken] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/accounts");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setAccounts(json.accounts || []);
      setProviders(json.providers || []);
      setQuota(json.quota || { used: 0, limit: 5 });
      setVaultConfigured(Boolean(json.vaultConfigured));
    } catch (err: any) {
      setError(err?.message || "Failed to load social accounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    if (connectedParam) {
      setToast(`Connected ${connectedParam} account successfully.`);
    } else if (errorParam) {
      setError(errorParam);
    }
  }, [connectedParam, errorParam]);

  const handleStartOAuth = async (providerKey: string) => {
    const tenantSlug = getClientTenantSlug();
    if (!tenantSlug) {
      setError("Missing tenant context.");
      return;
    }
    try {
      const res = await socialFetch(
        `/api/erp/social/oauth/${encodeURIComponent(providerKey)}/start?tenant=${encodeURIComponent(tenantSlug)}`
      );
      const json = await res.json();
      if (!res.ok || !json.authUrl) {
        throw new Error(
          json?.missingEnvVars?.length
            ? `${json.error} Missing env: ${json.missingEnvVars.join(", ")}`
            : json?.error || "Failed to start OAuth flow."
        );
      }
      window.location.href = json.authUrl;
    } catch (err: any) {
      setError(err?.message || "OAuth initialization failed.");
    }
  };

  const handleConnectManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualProvider) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await socialFetch("/api/erp/social/accounts", {
        method: "POST",
        body: JSON.stringify({
          platform: manualProvider.provider,
          externalAccountId: manualExternalId.trim() || manualHandle.trim(),
          accountHandle: manualHandle.trim(),
          displayName: manualDisplayName.trim() || manualHandle.trim(),
          accessToken: manualAccessToken.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to save channel account.");
      }
      setToast(`Connected ${manualProvider.name} (${manualHandle}).`);
      setManualProvider(null);
      setManualHandle("");
      setManualDisplayName("");
      setManualExternalId("");
      setManualAccessToken("");
      await loadAccounts();
    } catch (err: any) {
      setError(err?.message || "Failed to connect account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisconnect = async (acc: SocialAccountRecord) => {
    try {
      const res = await socialFetch(`/api/erp/social/accounts/${encodeURIComponent(acc.id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error || "Failed to disconnect account.");
      }
      setToast(`Disconnected ${acc.displayName || acc.accountHandle}.`);
      await loadAccounts();
    } catch (err: any) {
      setError(err?.message || "Failed to disconnect account.");
    }
  };

  return (
    <ErpAdminShell
      activeModule="social"
      title="Social Accounts & OAuth Vault"
      action={
        <NexaButton
          size="sm"
          variant="outline"
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={loadAccounts}
        >
          Refresh Status
        </NexaButton>
      }
    >
      <div className="space-y-6">
        {toast && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* QUOTA & VAULT BAR */}
        <NexaCard className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-rose-500" />
              <span className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
                Connected Channel Quota: {quota.used} / {quota.limit}
              </span>
            </div>
            <p className="text-xs text-[var(--nexa-text-muted)]">
              OAuth access & refresh tokens are encrypted at rest with AES-256-GCM inside your tenant&apos;s dedicated Neon database.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {vaultConfigured ? (
              <NexaBadge variant="success">Vault Encrypted</NexaBadge>
            ) : (
              <NexaBadge variant="warning">Vault Key Missing</NexaBadge>
            )}
          </div>
        </NexaCard>

        {/* CONNECT NEW CHANNEL */}
        <NexaCard className="p-5 space-y-4">
          <div>
            <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
              Connect a Social Channel
            </h3>
            <p className="text-xs text-[var(--nexa-text-muted)]">
              Use 1-click OAuth where app credentials are configured, or connect via API token for WhatsApp Business &amp; sandbox testing.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {providers.map((p) => (
              <div
                key={p.provider}
                className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[var(--nexa-text-primary)]">
                      {p.name}
                    </span>
                    {p.oauthSupported && p.configured ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                        OAuth Ready
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-500/10 text-[var(--nexa-text-muted)]">
                        {p.oauthSupported ? "Env Pending" : "API Token"}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--nexa-text-muted)] line-clamp-2">
                    {p.description}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[var(--nexa-border)]">
                  {p.oauthSupported && p.configured && (
                    <NexaButton
                      size="sm"
                      variant="primary"
                      className="flex-1 text-xs"
                      leftIcon={<ExternalLink className="w-3 h-3" />}
                      onClick={() => handleStartOAuth(p.provider)}
                    >
                      Connect OAuth
                    </NexaButton>
                  )}
                  <NexaButton
                    size="sm"
                    variant="outline"
                    className="flex-1 text-xs"
                    leftIcon={<Key className="w-3 h-3" />}
                    onClick={() => setManualProvider(p)}
                  >
                    {p.oauthSupported && p.configured ? "Manual" : "Connect Token"}
                  </NexaButton>
                </div>
              </div>
            ))}
          </div>
        </NexaCard>

        {/* CONNECTED ACCOUNTS */}
        <NexaCard className="p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-[var(--nexa-text-primary)]">
            Connected Profiles ({accounts.length})
          </h3>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--nexa-text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading accounts...</span>
            </div>
          ) : accounts.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--nexa-text-muted)]">
              No social accounts connected yet. Select a channel above to get started.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold uppercase px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600">
                        {acc.platform}
                      </span>
                      <span className="text-sm font-bold text-[var(--nexa-text-primary)] truncate">
                        {acc.displayName}
                      </span>
                      <span className="text-xs font-mono text-[var(--nexa-text-muted)]">
                        {acc.accountHandle}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-[var(--nexa-text-muted)] flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        {acc.status === "connected" ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                        ) : acc.status === "expiring" ? (
                          <Clock className="w-3 h-3 text-amber-500" />
                        ) : (
                          <AlertTriangle className="w-3 h-3 text-rose-500" />
                        )}
                        <span className="uppercase font-semibold">{acc.status}</span>
                      </span>
                      {acc.hasAccessToken && (
                        <span className="inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Token Encrypted
                        </span>
                      )}
                      {acc.tokenExpiresAt && (
                        <span>
                          Expires: {new Date(acc.tokenExpiresAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    {acc.lastError && (
                      <p className="text-[11px] text-rose-500 truncate">{acc.lastError}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDisconnect(acc)}
                    className="p-2 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 transition-colors cursor-pointer shrink-0"
                    title="Disconnect account"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </NexaCard>
      </div>

      {/* MANUAL / API TOKEN MODAL */}
      <NexaModal
        isOpen={!!manualProvider}
        onClose={() => setManualProvider(null)}
        title={`Connect ${manualProvider?.name || "Channel"}`}
        subtitle="Store channel profile and encrypted API token in your tenant's vault"
      >
        <form onSubmit={handleConnectManual} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
              Account Handle / Phone Number *
            </label>
            <input
              type="text"
              required
              placeholder="@brandname or +2348000000000"
              value={manualHandle}
              onChange={(e) => setManualHandle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none focus:border-rose-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
              Display Name *
            </label>
            <input
              type="text"
              required
              placeholder="Official Brand Page"
              value={manualDisplayName}
              onChange={(e) => setManualDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs outline-none focus:border-rose-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
              External Platform ID (Optional)
            </label>
            <input
              type="text"
              placeholder="Page ID / Phone Number ID"
              value={manualExternalId}
              onChange={(e) => setManualExternalId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono outline-none focus:border-rose-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[var(--nexa-text-primary)]">
              Access Token (Encrypted at Rest)
            </label>
            <input
              type="password"
              placeholder="Paste platform access token..."
              value={manualAccessToken}
              onChange={(e) => setManualAccessToken(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-xs font-mono outline-none focus:border-rose-500"
            />
          </div>

          <div className="pt-3 border-t border-[var(--nexa-border)] flex items-center justify-end gap-2">
            <NexaButton
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setManualProvider(null)}
            >
              Cancel
            </NexaButton>
            <NexaButton
              type="submit"
              size="sm"
              variant="primary"
              disabled={submitting}
              leftIcon={submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            >
              {submitting ? "Saving..." : "Save Connection"}
            </NexaButton>
          </div>
        </form>
      </NexaModal>
    </ErpAdminShell>
  );
}

export default function SocialAccountsPage() {
  return (
    <Suspense
      fallback={
        <ErpAdminShell activeModule="social" title="Social Accounts & OAuth Vault">
          <div className="py-20 flex items-center justify-center text-xs text-[var(--nexa-text-muted)]">
            Loading Social Accounts...
          </div>
        </ErpAdminShell>
      }
    >
      <SocialAccountsContent />
    </Suspense>
  );
}
