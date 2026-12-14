"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaThemeToggle } from "@/components/nexa/NexaThemeToggle";
import {
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  Sparkles,
  Zap,
  Users,
  CheckCircle2,
  Building2,
  Briefcase,
  Layers,
} from "lucide-react";
import {
  IconBrandGoogle,
  IconBrandWindows,
} from "@tabler/icons-react";

const isDev = process.env.NODE_ENV === "development";

const DEV_QUICK_LOGIN_PROFILES = [
  { label: "Super Admin", subtitle: "Grace Jude", role: "SUPER_ADMIN" as const },
  { label: "Security Admin", subtitle: "Ibrahim Musa", role: "SECURITY_ADMIN" as const },
  { label: "Auditor (Viewer)", subtitle: "Chioma Okonkwo", role: "VIEWER" as const },
  { label: "Support & Editorial", subtitle: "Support Lead", role: "EDITOR_SUPPORT" as const },
];

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get("returnUrl") || "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [quickLoginRole, setQuickLoginRole] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [rememberMe, setRememberMe] = useState(true);

  const completeLogin = (data: { user?: { role?: string }; token?: string }) => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem("ofia_superadmin_user", JSON.stringify(data.user));
      if (data.token) {
        localStorage.setItem("nexa_auth_token", data.token);
        localStorage.setItem("resultspro_admin_token", data.token);
      }
      let target = decodeURIComponent(returnUrl);
      if (data.user?.role === "EDITOR_SUPPORT" && (target === "/" || !target)) {
        target = "/support";
      }
      window.location.href = target;
    } else {
      let target = decodeURIComponent(returnUrl);
      if (data.user?.role === "EDITOR_SUPPORT" && (target === "/" || !target)) {
        target = "/support";
      }
      router.push(target);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError("Please enter both email and password");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Authentication failed");
      }

      completeLogin(data);
    } catch (err: any) {
      setError(err.message || "Invalid operator credentials");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDevQuickLogin = async (
    role: "SUPER_ADMIN" | "SECURITY_ADMIN" | "VIEWER" | "EDITOR_SUPPORT"
  ) => {
    if (!isDev) return;

    setIsLoading(true);
    setQuickLoginRole(role);
    setError("");

    try {
      const res = await fetch("/api/auth/dev-quick-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Quick login failed");
      }

      completeLogin(data);
    } catch (err: any) {
      setError(err.message || "Quick login failed");
    } finally {
      setIsLoading(false);
      setQuickLoginRole(null);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--nexa-bg-base)] flex flex-col justify-between text-[var(--nexa-text-primary)] font-sans">
      {/* Top Simple Header */}
      <header className="p-6 flex items-center justify-between max-w-7xl mx-auto w-full">
        <Link href="/" className="flex items-center gap-3">
          <img src="/icon.png" alt="Ofia SuperAdmin Logo" className="w-8 h-8 object-contain shrink-0" />
          <span className="font-semibold text-base text-[var(--nexa-text-primary)] text-display flex items-center gap-2" style={{ fontWeight: 600 }}>
            Ofia SuperAdmin
            <span className="text-[10px] font-semibold font-mono uppercase px-2.5 py-0.5 rounded-full bg-[#0069FF]/10 text-[#0069FF] border border-[#0069FF]/20">
              PLATFORM ROOT
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-mono text-[11px] text-[var(--nexa-text-secondary)] font-bold">
              3 / 3 Clusters Live
            </span>
          </div>
          <NexaThemeToggle />
        </div>
      </header>

      {/* Main Login Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md space-y-6">
          <NexaCard variant="glass" padding="lg" className="border-2 border-[#0069FF]/20 shadow-2xl rounded-3xl space-y-6 backdrop-blur-xl">
            <div className="text-center space-y-2">
              <div className="flex justify-center mb-1">
                <img src="/icon.png" alt="Ofia Logo" className="w-12 h-12 object-contain" />
              </div>
              <h1 className="text-2xl font-semibold text-display text-[var(--nexa-text-primary)] tracking-tight" style={{ fontWeight: 600 }}>
                Sign in to Ofia SuperAdmin
              </h1>
              <p className="text-xs text-[var(--nexa-text-muted)] leading-relaxed">
                Autonomous Multi-Tenant Infrastructure, Voice Agent Fleet & Marketplace Ops.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-full bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-semibold text-center flex items-center justify-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--nexa-text-secondary)] px-1">
                  Operator Email
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    placeholder="operator@ofia.ng"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11 pl-10 pr-4 text-xs rounded-full bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-[var(--nexa-text-primary)] outline-none focus:border-[#1A56DB] focus:ring-2 focus:ring-[#1A56DB]/20 transition-all font-mono"
                  />
                  <Mail className="w-4 h-4 text-[var(--nexa-text-muted)] absolute left-3.5 top-3.5" />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <label className="text-xs font-semibold text-[var(--nexa-text-secondary)]">
                    Root Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-[11px] font-bold text-[#1A56DB] hover:underline"
                  >
                    Forgot Password?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full h-11 pl-10 pr-10 text-xs rounded-full bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-[var(--nexa-text-primary)] outline-none focus:border-[#1A56DB] focus:ring-2 focus:ring-[#1A56DB]/20 transition-all font-mono"
                  />
                  <Lock className="w-4 h-4 text-[var(--nexa-text-muted)] absolute left-3.5 top-3.5" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3.5 text-[var(--nexa-text-muted)] hover:text-[var(--nexa-text-primary)] p-0.5 rounded-full cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs px-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded-full border-[var(--nexa-border)] accent-[#1A56DB]"
                  />
                  <span className="text-[var(--nexa-text-secondary)]">Remember this operator device</span>
                </label>
                <span className="text-[10px] text-[var(--nexa-text-muted)] font-medium px-2 py-0.5 rounded-full bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)]">
                  Edge Verified
                </span>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 rounded-full bg-[#1A56DB] hover:bg-[#1545B0] text-white font-semibold text-sm shadow-lg shadow-[#1A56DB]/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isLoading ? (
                  <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Authenticate & Enter Console</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-[var(--nexa-border)]"></div>
              <span className="flex-shrink mx-3 text-[10px] uppercase font-bold text-[var(--nexa-text-muted)] tracking-wider">
                Or Platform Single Sign-On
              </span>
              <div className="flex-grow border-t border-[var(--nexa-border)]"></div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleLogin({ preventDefault: () => {} } as any)}
                className="h-10 rounded-full bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] hover:border-[#1A56DB] text-xs font-semibold text-[var(--nexa-text-primary)] flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm hover:shadow"
              >
                <IconBrandGoogle className="w-4 h-4" />
                Google Root SSO
              </button>
              <button
                type="button"
                onClick={() => handleLogin({ preventDefault: () => {} } as any)}
                className="h-10 rounded-full bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] hover:border-[#1A56DB] text-xs font-semibold text-[var(--nexa-text-primary)] flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm hover:shadow"
              >
                <IconBrandWindows className="w-4 h-4" />
                Microsoft Entra
              </button>
            </div>

            {isDev && (
              <div className="pt-2 border-t border-[var(--nexa-border)] space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--nexa-text-secondary)]">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    Dev Quick Login
                  </span>
                  <span className="text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    DEV ONLY
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {DEV_QUICK_LOGIN_PROFILES.map((item) => {
                    const isBusy = quickLoginRole === item.role;
                    return (
                      <button
                        key={item.role}
                        type="button"
                        disabled={isLoading}
                        onClick={() => handleDevQuickLogin(item.role)}
                        className="px-3 py-2 rounded-2xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] hover:border-[#1A56DB] text-left transition-all cursor-pointer disabled:opacity-50 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--nexa-text-primary)] truncate">
                            {item.label}
                          </div>
                          <div className="text-[10px] text-[var(--nexa-text-muted)] truncate">
                            {item.subtitle}
                          </div>
                        </div>
                        {isBusy && (
                          <span className="inline-block w-3.5 h-3.5 border-2 border-[#1A56DB]/30 border-t-[#1A56DB] rounded-full animate-spin shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </NexaCard>
        </div>
      </main>

      {/* Simple Bottom Bar */}
      <footer className="p-6 text-center text-xs text-[var(--nexa-text-muted)]">
        © 2026 Ofia SuperAdmin Console. Protected by HMAC-SHA256 JWT & Edge RBAC Verification.
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center font-mono text-xs text-[var(--nexa-text-muted)]">Loading SuperAdmin Gate...</div>}>
      <LoginContent />
    </Suspense>
  );
}
