"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { clearExpiredClientSessionAndRedirect, isJwtValidAndUnexpired } from "@/lib/jwt-session";
import { AnnualMissionWizardModal } from "@/components/strategy/wizard/AnnualMissionWizardModal";
import {
  LayoutDashboard,
  Bot,
  ShoppingBag,
  Boxes,
  ShoppingCart,
  Gift,
  Package,
  ClipboardList,
  Palette,
  Truck,
  Trophy,
  PieChart,
  Users,
  Settings,
  LogOut,
  Bell,
  Search,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Clock,
  ArrowRight,
  RotateCcw,
  Eye,
  FileText,
  Tag,
  ShieldCheck,
  Zap,
  Check,
  CheckCheck,
  Store,
  Warehouse,
  Printer,
  Calendar,
  Activity,
  Plus,
  Compass,
  HardHat,
  FileCheck,
  MessageSquare,
  BarChart3,
  Sliders,
  DollarSign,
  Send,
  Building2,
  FolderKanban,
  FileSpreadsheet,
  Layers,
  Key,
  Database,
  Radio,
  FileCheck2,
  Target,
  UserCheck,
  Sparkles,
  Mail,
  Camera,
  X,
  Car,
  Bike,
  Navigation,
  MapPin,
  AlertTriangle,
  PhoneCall,
  Phone,
  Network,
  GraduationCap,
  Briefcase,
  Award,
  CheckSquare,
  Headphones,
  ExternalLink,
  CreditCard,
  Share2,
  Link2,
  Globe,
  Image as ImageIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaAvatar } from "@/components/nexa/NexaAvatar";
import { resolveAvatarUrl } from "@/lib/avatar";
import { useAuth } from "@/components/nexa/AuthContext";
import {
  getTenantPermissionMatrix,
  fetchTenantPermissionMatrix,
  PermissionMatrix,
  DEFAULT_PERMISSION_MATRIX,
  RoleKey,
  isNavItemVisibleForRole,
  isUserLineManager,
  isRouteOrModuleAssignedToUser,
} from "@/lib/access-control";
import {
  DepartmentAccessItem,
  DEFAULT_DEPARTMENT_ACCESS,
  fetchTenantDepartmentAccess,
  getUserDepartmentAccess,
} from "@/lib/department-access";
import {
  fetchDatabaseTenants,
  resolveTenantFromList,
  extractSubdomainOrParam,
  DEFAULT_TENANT_BRANDING,
  slugToTenantName,
} from "@/lib/tenant-context";
import { DashboardSkeleton } from "@/components/nexa/PageSkeleton";
import { EditAvatarModal } from "./EditAvatarModal";

export const OFIA_DEFAULT_LOGO = "/icon.png";

export interface SubNavItem {
  label: string;
  href: string;
  icon?: React.ReactNode;
  badge?: string;
  group?: string;
}

export interface ErpAdminShellProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  activeModule?: "mission" | "ai" | "crm" | "social" | "marketplace" | "shop" | "inventory" | "pos" | "referrals" | "quests" | "finance" | "hr" | "md" | "employee" | "users" | "departments" | "mobility" | "dispatch" | "workforce" | "strategy" | "aec";
  subTabs?: SubNavItem[];
  isLoading?: boolean;
}

interface OriginPortal {
  path: string;
  label: string;
  title: string;
  roleKey: string;
  badgeColor: string;
  iconBg: string;
}

export function ErpAdminShell({
  children,
  title,
  subtitle,
  action,
  activeModule,
  subTabs,
  isLoading,
}: ErpAdminShellProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);

  // Restore cached sidebar collapsed state once on client mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem("erp_sidebar_collapsed");
      if (stored !== null) {
        setIsSidebarOpen(stored !== "true");
      }
    } catch {}
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarOpen((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("erp_sidebar_collapsed", next ? "false" : "true");
        } catch {}
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("erp_sidebar_collapsed_change", {
              detail: { isCollapsed: !next, source: "ErpAdminShell" },
            })
          );
        }, 0);
      }
      return next;
    });
  }, []);

  const expandSidebar = useCallback(() => {
    setIsSidebarOpen(true);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("erp_sidebar_collapsed", "false");
      } catch {}
      setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent("erp_sidebar_collapsed_change", {
            detail: { isCollapsed: false, source: "ErpAdminShell" },
          })
        );
      }, 0);
    }
  }, []);

  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isExitBannerDismissed, setIsExitBannerDismissed] = useState(false);
  const [originPortal, setOriginPortal] = useState<OriginPortal>({
    path: "/erp/admin",
    label: "Admin",
    title: "Admin",
    roleKey: "admin",
    badgeColor: "bg-blue-500/20 text-blue-300 border-blue-400/30",
    iconBg: "from-blue-600 to-indigo-600",
  });
  const dropdownRef = useRef<HTMLDivElement>(null);
  const hasInitializedRef = useRef(false);
  const [isShellReady, setIsShellReady] = useState<boolean>(false);
  const [tenantName, setTenantName] = useState<string>("");
  const [tenantLogo, setTenantLogo] = useState<string>("");
  const [currentTenant, setCurrentTenant] = useState<any>(null);
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const [permissionMatrix, setPermissionMatrix] = useState<PermissionMatrix | null>(null);
  const [currentRole, setCurrentRole] = useState<RoleKey>("admin");
  const [departmentConfigs, setDepartmentConfigs] = useState<DepartmentAccessItem[]>(DEFAULT_DEPARTMENT_ACCESS);
  const [userDepartment, setUserDepartment] = useState<string>("");
  const [isLineManager, setIsLineManager] = useState<boolean>(false);
  const [userName, setUserName] = useState<string>("");
  const [userEmail, setUserEmail] = useState<string>("");
  const [userAvatar, setUserAvatar] = useState<string>("");
  const [userId, setUserId] = useState<string>("");
  const [userAssignedPages, setUserAssignedPages] = useState<string[]>([]);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState<boolean>(false);
  const [isMissionWizardOpen, setIsMissionWizardOpen] = useState<boolean>(false);

  const isEffectiveLoading = !isShellReady || Boolean(isLoading);

  const getRoleDisplayName = (role: RoleKey) => {
    switch (role) {
      case "admin": return "Admin";
      case "md": return "Executive";
      case "general_manager": return "General Manager";
      case "hr": return "HR Director";
      case "accountant": return "Chief Accountant";
      case "accounts_payable": return "Accounts Payable (AP)";
      case "accounts_receivable": return "Accounts Receivable (AR)";
      case "marketer": return "Growth Marketer";
      case "sales_closer": return "Sales Closer";
      case "manager": return "Line Manager";
      case "employee": return "General Employee";
      case "cashier": return "POS Cashier";
      case "inventory_officer": return "Warehouse Officer";
      case "dispatcher": return "Fleet Dispatcher";
      default: return "Staff";
    }
  };

  const getRoleBadgeColor = (role: RoleKey) => {
    switch (role) {
      case "admin": return "text-[#1A56DB] bg-[#1A56DB]/10 border-[#1A56DB]/20";
      case "md": return "text-purple-600 bg-purple-500/10 border-purple-500/20";
      case "general_manager": return "text-indigo-600 bg-indigo-500/10 border-indigo-500/20";
      case "hr": return "text-rose-600 bg-rose-500/10 border-rose-500/20";
      case "accountant": return "text-emerald-600 bg-emerald-500/10 border-emerald-500/20";
      case "accounts_payable": return "text-sky-600 bg-sky-500/10 border-sky-500/20";
      case "accounts_receivable": return "text-teal-600 bg-teal-500/10 border-teal-500/20";
      case "marketer": return "text-pink-600 bg-pink-500/10 border-pink-500/20";
      case "sales_closer": return "text-emerald-600 bg-emerald-500/10 border-emerald-500/20";
      case "manager": return "text-amber-600 bg-amber-500/10 border-amber-500/20";
      case "cashier": return "text-cyan-600 bg-cyan-500/10 border-cyan-500/20";
      case "inventory_officer": return "text-amber-600 bg-amber-500/10 border-amber-500/20";
      case "dispatcher": return "text-blue-600 bg-blue-500/10 border-blue-500/20";
      default: return "text-slate-500 bg-slate-500/10 border-slate-500/20";
    }
  };

  const getRoleHomePortal = (role: RoleKey): { path: string; label: string; roleKey: RoleKey } => {
    switch (role) {
      case "hr":
        return { path: "/erp/hr", label: "HR", roleKey: "hr" };
      case "manager":
        return { path: "/erp/manager", label: "Manager", roleKey: "manager" };
      case "md":
        return { path: "/erp/md", label: "MD", roleKey: "md" };
      case "general_manager":
        return { path: "/erp/strategy", label: "General Manager", roleKey: "general_manager" };
      case "accountant":
        return { path: "/erp/accountant", label: "Accountant", roleKey: "accountant" };
      case "accounts_payable":
        return { path: "/erp/accountant/expense/ap-payments", label: "Accounts Payable", roleKey: "accounts_payable" };
      case "accounts_receivable":
        return { path: "/erp/accountant/billing/invoices", label: "Accounts Receivable", roleKey: "accounts_receivable" };
      case "marketer":
        return { path: "/erp/marketer", label: "CRM", roleKey: "marketer" };
      case "sales_closer": {
        const isCrmDisabled = permissionMatrix
          ? permissionMatrix.admin?.crm === false || (permissionMatrix as any).tenant_provision?.crm === false
          : true;
        if (isCrmDisabled) {
          return { path: "/erp/employee", label: "Employee", roleKey: "employee" };
        }
        return { path: "/erp/admin/crm/sales_closer", label: "Sales Closer", roleKey: "sales_closer" };
      }
      case "employee":
        return { path: "/erp/employee", label: "Employee", roleKey: "employee" };
      case "cashier":
        return { path: "/erp/admin/shop/pos", label: "POS", roleKey: "cashier" };
      case "inventory_officer":
        return { path: "/erp/admin/shop/inventory", label: "Inventory", roleKey: "inventory_officer" };
      case "dispatcher":
        return { path: "/erp/admin/dispatch", label: "Dispatch", roleKey: "dispatcher" };
      case "admin":
      default:
        return { path: "/erp/admin", label: "Admin", roleKey: "admin" };
    }
  };

  useEffect(() => {
    setIsMounted(true);
    let isCurrent = true;

    // Restore cached tenant branding from localStorage upon client mount
    const slug = extractSubdomainOrParam();
    const cachedName =
      localStorage.getItem("tenant_name_" + slug) ||
      localStorage.getItem("nexa_tenant_name") ||
      (slug ? slugToTenantName(slug) : "");
    const cachedLogo =
      localStorage.getItem("tenant_logo_" + slug) ||
      localStorage.getItem("nexa_tenant_logo") ||
      (slug && DEFAULT_TENANT_BRANDING[slug]?.logo) ||
      "";
    if (cachedName) setTenantName(cachedName);
    if (cachedLogo) setTenantLogo(cachedLogo);

    const initShell = async () => {
      const list = await fetchDatabaseTenants();
      if (!isCurrent) return;
      const matched = resolveTenantFromList(list, user?.email, slug);
      setCurrentTenant(matched);
      const activeName = matched?.name || cachedName || "";
      const tenantKey = matched?.slug || matched?.id || slug || "";
      setTenantName(activeName);
      if (matched?.logo) {
        setTenantLogo(matched.logo);
      }

      // Fetch live provisioned matrix from Postgres backend before revealing
      if (tenantKey) {
        try {
          const remote = await fetchTenantPermissionMatrix(tenantKey);
          if (remote && isCurrent) {
            setPermissionMatrix(remote);
          } else if (isCurrent) {
            setPermissionMatrix(getTenantPermissionMatrix(tenantKey));
          }
        } catch (err) {
          if (isCurrent) setPermissionMatrix(getTenantPermissionMatrix(tenantKey));
        }
      }

      // Fetch live department access configurations from Postgres backend
      let loadedDeptConfigs: DepartmentAccessItem[] = DEFAULT_DEPARTMENT_ACCESS;
      try {
        const remoteDepts = await fetchTenantDepartmentAccess(tenantKey);
        if (remoteDepts && remoteDepts.length > 0 && isCurrent) {
          loadedDeptConfigs = remoteDepts;
          setDepartmentConfigs(remoteDepts);
        }
      } catch (err) {
        console.warn("Department access load error in ErpAdminShell:", err);
      }

      // Track and remember home/origin portal
      let origin: OriginPortal | null = null;
      if (pathname.startsWith("/erp/admin")) {
        origin = {
          path: "/erp/admin",
          label: "Admin",
          title: "Admin",
          roleKey: "admin",
          badgeColor: "bg-blue-500/20 text-blue-300 border-blue-400/30",
          iconBg: "from-blue-600 to-indigo-600",
        };
      } else if (
        pathname.startsWith("/erp/md") &&
        !pathname.includes("employee") &&
        !pathname.includes("manager") &&
        !pathname.includes("hr") &&
        !pathname.includes("accountant")
      ) {
        origin = {
          path: "/erp/md",
          label: "MD",
          title: "Managing Director",
          roleKey: "md",
          badgeColor: "bg-purple-500/20 text-purple-300 border-purple-400/30",
          iconBg: "from-purple-600 to-indigo-600",
        };
      } else if (pathname.startsWith("/erp/strategy")) {
        origin = {
          path: "/erp/strategy",
          label: "Strategy",
          title: "General Manager",
          roleKey: "general_manager",
          badgeColor: "bg-indigo-500/20 text-indigo-300 border-indigo-400/30",
          iconBg: "from-indigo-600 to-blue-600",
        };
      } else if (
        pathname.startsWith("/erp/hr") &&
        !pathname.includes("employee") &&
        !pathname.includes("manager")
      ) {
        origin = {
          path: "/erp/hr",
          label: "HR",
          title: "Human Resources",
          roleKey: "hr",
          badgeColor: "bg-rose-500/20 text-rose-300 border-rose-400/30",
          iconBg: "from-rose-600 to-pink-600",
        };
      } else if (
        pathname.startsWith("/erp/accountant") &&
        !pathname.includes("employee") &&
        !pathname.includes("manager")
      ) {
        origin = {
          path: "/erp/accountant",
          label: "Accountant",
          title: "Chief Accountant",
          roleKey: "accountant",
          badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
          iconBg: "from-emerald-600 to-teal-600",
        };
      } else if (
        pathname.startsWith("/erp/marketer") &&
        !pathname.includes("employee") &&
        !pathname.includes("manager")
      ) {
        origin = {
          path: "/erp/marketer",
          label: "CRM",
          title: "Growth Marketer",
          roleKey: "marketer",
          badgeColor: "bg-pink-500/20 text-pink-300 border-pink-400/30",
          iconBg: "from-pink-600 to-rose-600",
        };
      } else if (
        pathname.startsWith("/erp/manager") &&
        !pathname.includes("employee")
      ) {
        origin = {
          path: "/erp/manager",
          label: "Manager",
          title: "Line Manager",
          roleKey: "manager",
          badgeColor: "bg-amber-500/20 text-amber-300 border-amber-400/30",
          iconBg: "from-amber-600 to-orange-600",
        };
      } else if (
        pathname.startsWith("/erp/ops/crm") ||
        pathname.startsWith("/erp/ops/calls") ||
        pathname.startsWith("/ops/calls") ||
        pathname.startsWith("/ops/crm")
      ) {
        origin = {
          path: "/erp/ops/crm",
          label: "Sales Closer",
          title: pathname.includes("calls") ? "Sales Closer Call Logger" : "Sales Closer Portal",
          roleKey: "sales_closer",
          badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
          iconBg: "from-emerald-600 to-teal-600",
        };
      } else if (pathname.startsWith("/erp/ops")) {
        origin = {
          path: "/erp/ops/dispatch",
          label: "Ops",
          title: "Operations Dispatch",
          roleKey: "dispatcher",
          badgeColor: "bg-blue-500/20 text-blue-300 border-blue-400/30",
          iconBg: "from-blue-600 to-cyan-600",
        };
      } else if (pathname.startsWith("/erp/employee")) {
        origin = {
          path: "/erp/employee",
          label: "Employee",
          title: "General Employee",
          roleKey: "employee",
          badgeColor: "bg-slate-500/20 text-slate-300 border-slate-400/30",
          iconBg: "from-slate-600 to-gray-600",
        };
      }

      if (origin) {
        setOriginPortal(origin);
        try {
          sessionStorage.setItem("erp_origin_portal", JSON.stringify(origin));
        } catch {}
      } else {
        try {
          const storedOrigin = sessionStorage.getItem("erp_origin_portal");
          if (storedOrigin) {
            setOriginPortal(JSON.parse(storedOrigin));
          }
        } catch {}
      }

      // Authentication Guard: Redirect unauthenticated requests to login immediately
      const storedErpUser = localStorage.getItem("erp_current_user");
      const storedToken =
        localStorage.getItem("nexa_auth_token") ||
        localStorage.getItem("nexa_token") ||
        (typeof document !== "undefined"
          ? document.cookie.match(/(?:^|;\s*)nexa_auth_token=([^;]*)/)?.[1]
          : null);

      if (!storedToken || !isJwtValidAndUnexpired(storedToken)) {
        clearExpiredClientSessionAndRedirect(pathname);
        return;
      }

      if (!storedErpUser && !storedToken && !user) {
        if (typeof window !== "undefined") {
          window.location.href = `/login?returnUrl=${encodeURIComponent(pathname)}`;
        }
        return;
      }

      // Resolve user active session role, name, and email
      let resolvedRole: RoleKey = "employee";
      let resolvedName = user?.name || (activeName ? `${activeName} Staff` : "Staff");
      let resolvedEmail = user?.email || "";
      let hasStoredRole = false;

      let resolvedLineManager = false;
      let parsedUser: any = null;
      if (storedErpUser) {
        try {
          const parsed = JSON.parse(storedErpUser);
          if (parsed) {
            parsedUser = parsed;
            if (parsed.role) {
              resolvedRole = parsed.role as RoleKey;
              hasStoredRole = true;
            }
            if (parsed.name) resolvedName = parsed.name;
            if (parsed.email) resolvedEmail = parsed.email;
            if (parsed.role === "manager" || parsed.isLineManager === true) {
              resolvedLineManager = true;
            }
          }
        } catch {}
      }

      if (!hasStoredRole) {
        const storedRole = localStorage.getItem("nexa_user_role");
        const storedName = localStorage.getItem("nexa_user_name");
        const storedEmail = localStorage.getItem("nexa_user_email");
        if (storedRole) {
          resolvedRole = storedRole as RoleKey;
          hasStoredRole = true;
        }
        if (storedName) resolvedName = storedName;
        if (storedEmail) resolvedEmail = storedEmail;
      }

      // If user object provides active role
      if (user?.role && !hasStoredRole) {
        resolvedRole = user.role as RoleKey;
        hasStoredRole = true;
      }

      // Sanitize legacy stored roles or brackets from resolvedName
      if (resolvedName) {
        resolvedName = resolvedName
          .replace(/\s*\((MD\s*\/?\s*Founder|MD|Founder|Admin|Accounts|Fleet Mgr|Client Relations|Retail & POS)\)/gi, "")
          .trim();
        if (
          resolvedName.toLowerCase().includes("adeyemi") ||
          resolvedEmail?.toLowerCase().includes("adeyemi") ||
          resolvedEmail?.toLowerCase().includes("superadmin@ofia.ng")
        ) {
          resolvedName = "Grace Jude";
          resolvedEmail = "grace.jude@ofia.ng";
          try {
            localStorage.setItem("nexa_user_name", "Grace Jude");
            localStorage.setItem("nexa_user_email", "grace.jude@ofia.ng");
            if (storedErpUser) {
              const u = JSON.parse(storedErpUser);
              u.name = "Grace Jude";
              u.email = "grace.jude@ofia.ng";
              localStorage.setItem("erp_current_user", JSON.stringify(u));
            }
          } catch {}
        }
      }

      // If no stored role is present in session, fallback to current route
      if (!hasStoredRole) {
        if (pathname.startsWith("/erp/employee")) {
          resolvedRole = "employee";
        } else if (pathname.startsWith("/erp/manager")) {
          resolvedRole = "manager";
        } else if (pathname.startsWith("/erp/md")) {
          resolvedRole = "md";
        } else if (pathname.startsWith("/erp/strategy")) {
          resolvedRole = "general_manager";
        } else if (pathname.startsWith("/erp/hr")) {
          resolvedRole = "hr";
        } else if (pathname.startsWith("/erp/accountant")) {
          resolvedRole = "accountant";
        } else if (pathname.startsWith("/erp/marketer")) {
          resolvedRole = "marketer";
        } else if (
          pathname.startsWith("/erp/ops/crm") ||
          pathname.startsWith("/erp/ops/calls") ||
          pathname.startsWith("/ops/calls") ||
          pathname.startsWith("/ops/crm")
        ) {
          resolvedRole = "sales_closer";
        } else if (pathname.startsWith("/erp/ops")) {
          resolvedRole = "dispatcher";
        } else if (pathname.startsWith("/erp/admin")) {
          resolvedRole = "admin";
        }
      }

      // Check if user is line manager (has direct reports)
      if (resolvedRole === "manager") {
        resolvedLineManager = true;
      } else if (resolvedRole === "md") {
        // MD is a line manager if they manage direct reports or are configured as such
        resolvedLineManager = parsedUser?.isLineManager !== false;
      }

      let resolvedAvatar = "";
      if (parsedUser?.avatar) resolvedAvatar = parsedUser.avatar;
      if (!resolvedAvatar && (user as any)?.avatar) resolvedAvatar = (user as any).avatar;
      resolvedAvatar = resolveAvatarUrl(resolvedAvatar, resolvedName || resolvedEmail || "Staff");

      let resolvedDept = parsedUser?.department || (user as any)?.department || "";
      if (!resolvedDept && typeof window !== "undefined") {
        resolvedDept = localStorage.getItem("nexa_user_department") || localStorage.getItem("erp_user_department") || "";
      }
      setUserDepartment(resolvedDept);

      setCurrentRole(resolvedRole);
      setIsLineManager(resolvedLineManager);
      setUserName(resolvedName);
      setUserEmail(resolvedEmail);
      setUserAvatar(resolvedAvatar);
      const resolvedUserId = parsedUser?.id || (user as any)?.id || (typeof window !== "undefined" ? localStorage.getItem("nexa_user_id") || localStorage.getItem("erp_user_id") || "" : "");
      if (resolvedUserId) setUserId(resolvedUserId);

      let resolvedAssignedPages: string[] = [];
      if (parsedUser && Array.isArray(parsedUser.assignedPages)) {
        resolvedAssignedPages = parsedUser.assignedPages;
      } else if (parsedUser && (parsedUser.designation?.toLowerCase().includes("sales closer") || resolvedRole === "sales_closer")) {
        resolvedAssignedPages = ["crm", "employee"];
      } else if (resolvedRole === "sales_closer") {
        resolvedAssignedPages = ["crm", "employee"];
      }
      setUserAssignedPages(resolvedAssignedPages);

      // Asynchronously fetch latest user profile from Neon to ensure assignedPages & role updates are applied live
      if (resolvedEmail && isCurrent) {
        fetch(`/api/erp/users?email=${encodeURIComponent(resolvedEmail)}`, {
          headers: {
            ...(tenantKey ? { "x-tenant-slug": tenantKey } : {}),
          },
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((dbUser) => {
            if (dbUser && isCurrent) {
              let updatedPages: string[] | null = null;
              if (Array.isArray(dbUser.assignedPages)) {
                updatedPages = dbUser.assignedPages;
              } else if (typeof dbUser.assignedPages === "string") {
                try { updatedPages = JSON.parse(dbUser.assignedPages); } catch {}
              }
              if (updatedPages && updatedPages.length > 0) {
                setUserAssignedPages(updatedPages);
                try {
                  document.cookie = `nexa_assigned_pages=${encodeURIComponent(JSON.stringify(updatedPages))}; path=/; max-age=2592000; SameSite=Lax`;
                } catch {}
              }
              if (dbUser.id) {
                setUserId(dbUser.id);
              }
              if (dbUser.role && dbUser.role !== resolvedRole) {
                setCurrentRole(dbUser.role);
              }
              try {
                const existing = localStorage.getItem("erp_current_user");
                const parsedExisting = existing ? JSON.parse(existing) : {};
                const merged = {
                  ...parsedExisting,
                  ...dbUser,
                  assignedPages: updatedPages || parsedExisting.assignedPages || [],
                };
                localStorage.setItem("erp_current_user", JSON.stringify(merged));
              } catch {}

              // If initial resolvedAssignedPages was empty and user is on an assigned route:
              if (
                (!resolvedAssignedPages || resolvedAssignedPages.length === 0) &&
                resolvedRole === "employee" &&
                !pathname.startsWith("/erp/employee")
              ) {
                const isNowGranted = isRouteOrModuleAssignedToUser(updatedPages, pathname, activeModule);
                if (!isNowGranted && !isDepartmentGrantedCurrentPath) {
                  window.location.href = "/erp/employee";
                  return;
                }
              }
            }
          })
          .catch(() => {});
      }

      // Direct User Assigned Pages Check for Current Route:
      // If a page is assigned, the user automatically has the right to navigate!
      const isAssignedGrantedCurrentPath = isRouteOrModuleAssignedToUser(
        resolvedAssignedPages,
        pathname,
        activeModule
      );

      // CRM & Marketing Module Tenant Provisioning Check:
      // If the tenant does not have the CRM module, the Sales Closer Portal is inaccessible for ALL users
      const isCrmProvisioned = permissionMatrix
        ? permissionMatrix.admin?.crm === true || (permissionMatrix as any).tenant_provision?.crm === true
        : false;

      if ((pathname.startsWith("/erp/ops/crm") || pathname.startsWith("/erp/ops/calls") || pathname.startsWith("/ops/calls") || pathname.startsWith("/ops/crm")) && !isCrmProvisioned) {
        const fallback = resolvedRole === "admin" ? "/erp/admin" : "/erp/employee";
        if (typeof window !== "undefined" && pathname !== fallback) {
          window.location.href = fallback;
          return;
        }
      }

      // Mobility Transport Services route protection:
      // If a tenant has disabled a transport service, redirect away from that service route to mobility command center
      if (pathname.startsWith("/erp/admin/mobility/services/")) {
        const serviceKey = pathname.replace("/erp/admin/mobility/services/", "").split("/")[0].replace(/-/g, "_");
        const adminVal = permissionMatrix?.admin?.[serviceKey];
        const provVal = (permissionMatrix as any)?.tenant_provision?.[serviceKey];
        if (adminVal === false || provVal === false || (adminVal !== true && provVal !== true)) {
          if (typeof window !== "undefined" && pathname !== "/erp/admin/mobility") {
            window.location.href = "/erp/admin/mobility";
            return;
          }
        }
      }

      // Dynamic Department Access Check for Portal Protection:
      let isDepartmentGrantedCurrentPath = false;
      if (resolvedDept && loadedDeptConfigs.length > 0) {
        const dAccess = getUserDepartmentAccess({ department: resolvedDept, role: resolvedRole }, loadedDeptConfigs);
        if (dAccess.matchedDepartment) {
          for (const allowedPage of Array.from(dAccess.accessiblePages)) {
            if (
              (allowedPage === "accounting" && pathname.startsWith("/erp/accountant")) ||
              (allowedPage === "hr" && pathname.startsWith("/erp/hr")) ||
              (allowedPage === "workforce" && pathname.startsWith("/erp/admin/workforce")) ||
              (allowedPage === "strategy" && pathname.startsWith("/erp/strategy")) ||
              (allowedPage === "sales_closer" && (pathname.startsWith("/erp/ops/crm") || pathname.startsWith("/erp/ops/calls") || pathname.startsWith("/ops/calls") || pathname.startsWith("/ops/crm"))) ||
              (allowedPage === "crm" && (pathname.startsWith("/erp/admin/crm") || pathname.startsWith("/erp/marketer"))) ||
              (allowedPage === "social" && pathname.startsWith("/erp/admin/social")) ||
              (allowedPage === "aec" && pathname.startsWith("/erp/admin/aec")) ||
              (allowedPage === "shop" && pathname.startsWith("/erp/admin/shop")) ||
              (allowedPage === "mobility" && pathname.startsWith("/erp/admin/mobility")) ||
              (allowedPage === "dispatch" && pathname.startsWith("/erp/admin/dispatch")) ||
              (allowedPage === "dispatch_ops" && (pathname.startsWith("/erp/ops/dispatch") || pathname.startsWith("/erp/admin/dispatch"))) ||
              (allowedPage === "marketplace" && pathname.startsWith("/erp/admin/marketplace")) ||
              (allowedPage === "ai" && pathname.startsWith("/erp/admin/ai")) ||
              (allowedPage === "users" && (pathname.startsWith("/erp/admin/users") || pathname.startsWith("/erp/admin/departments"))) ||
              (allowedPage === "employee" && pathname.startsWith("/erp/employee")) ||
              (allowedPage === "manager" && pathname.startsWith("/erp/manager")) ||
              (allowedPage === "md" && pathname.startsWith("/erp/md")) ||
              (allowedPage === "overview" && pathname === "/erp/admin")
            ) {
              isDepartmentGrantedCurrentPath = true;
              break;
            }
          }
        }
      }

      // Direct Assigned Pages & Role Route Authorization:
      // If a page is assigned, the user automatically has the right to navigate!
      if (isAssignedGrantedCurrentPath || isDepartmentGrantedCurrentPath || resolvedRole === "admin") {
        // Access granted!
      } else if (resolvedAssignedPages.length > 0) {
        const fallback = (resolvedAssignedPages.includes("sales_closer") && isCrmProvisioned)
          ? "/erp/admin/crm/sales_closer"
          : (resolvedAssignedPages.includes("crm") && isCrmProvisioned)
          ? "/erp/admin/crm"
          : (resolvedAssignedPages.includes("shop"))
          ? "/erp/admin/shop"
          : (resolvedAssignedPages.includes("dispatch") || resolvedAssignedPages.includes("dispatch_ops"))
          ? "/erp/admin/dispatch"
          : (resolvedAssignedPages.includes("accounting") || resolvedAssignedPages.includes("finance"))
          ? "/erp/accountant"
          : (resolvedAssignedPages.includes("hr"))
          ? "/erp/hr"
          : (resolvedAssignedPages.includes("workforce"))
          ? "/erp/admin/workforce"
          : (resolvedAssignedPages.includes("strategy"))
          ? "/erp/strategy"
          : (resolvedAssignedPages.includes("employee") ? "/erp/employee" : "/erp/employee");
        if (pathname !== fallback) {
          window.location.href = fallback;
          return;
        }
      } else if (!isDepartmentGrantedCurrentPath) {
        if (resolvedRole === "sales_closer") {
          if (!isCrmProvisioned) {
            window.location.href = "/erp/employee";
            return;
          }
          if (
            !pathname.startsWith("/erp/employee") &&
            !pathname.startsWith("/erp/ops/crm") &&
            !pathname.startsWith("/erp/ops/calls") &&
            !pathname.startsWith("/ops/calls") &&
            !pathname.startsWith("/ops/crm") &&
            !pathname.startsWith("/erp/admin/crm") &&
            !pathname.startsWith("/erp/marketer")
          ) {
            window.location.href = "/erp/ops/crm";
            return;
          }
        } else if (resolvedRole === "employee") {
          // If initial resolvedAssignedPages is empty, allow async dbUser check above to verify before redirecting
          if (!pathname.startsWith("/erp/employee")) {
            // Checked in dbUser callback
          }
        } else if (resolvedRole === "manager") {
          if (!pathname.startsWith("/erp/manager") && !pathname.startsWith("/erp/employee")) {
            window.location.href = "/erp/manager";
            return;
          }
        } else if (pathname === "/erp/admin") {
          if (resolvedRole === "md") {
            window.location.href = "/erp/md";
            return;
          } else if (resolvedRole === "hr") {
            window.location.href = "/erp/hr";
            return;
          } else if (resolvedRole === "accountant") {
            window.location.href = "/erp/accountant";
            return;
          } else if (resolvedRole === "marketer") {
            window.location.href = "/erp/marketer";
            return;
          } else if (resolvedRole === "dispatcher") {
            window.location.href = "/erp/admin/dispatch";
            return;
          } else if (resolvedRole === "cashier") {
            window.location.href = "/erp/admin/shop/pos";
            return;
          } else if (resolvedRole === "inventory_officer") {
            window.location.href = "/erp/admin/shop/inventory";
            return;
          }
        }
      }

      if (isCurrent) {
        setIsShellReady(true);
        hasInitializedRef.current = true;
      }
    };

    initShell();

    const handleRbacUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && customEvent.detail.matrix) {
        setPermissionMatrix(customEvent.detail.matrix);
      }
    };

    const handleDeptUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && customEvent.detail.departments) {
        setDepartmentConfigs(customEvent.detail.departments);
      }
    };

    const handleSidebarSync = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.source === "ErpAdminShell") {
        return; // Ignore events dispatched by this component instance
      }
      if (customEvent.detail && typeof customEvent.detail.isCollapsed === "boolean") {
        setIsSidebarOpen(!customEvent.detail.isCollapsed);
      }
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === "erp_sidebar_collapsed" && e.newValue !== null) {
        setIsSidebarOpen(e.newValue !== "true");
      }
    };

    const handleCurrentUserUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail) {
        if (customEvent.detail.id) {
          setUserId(customEvent.detail.id);
        }
        if (customEvent.detail.avatar) {
          setUserAvatar(resolveAvatarUrl(customEvent.detail.avatar, customEvent.detail.name || userName || "Staff"));
        }
        if (Array.isArray(customEvent.detail.assignedPages)) {
          setUserAssignedPages(customEvent.detail.assignedPages);
        }
        if (customEvent.detail.role) {
          setCurrentRole(customEvent.detail.role);
        }
      }
    };

    const handleAvatarUpdated = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.avatar) {
        setUserAvatar(resolveAvatarUrl(customEvent.detail.avatar, userName || "Staff"));
      }
    };

    window.addEventListener("ofia_rbac_updated", handleRbacUpdate);
    window.addEventListener("ofia_dept_access_updated", handleDeptUpdate);
    window.addEventListener("erp_current_user_updated", handleCurrentUserUpdate);
    window.addEventListener("erp_avatar_updated", handleAvatarUpdated);
    window.addEventListener("erp_sidebar_collapsed_change", handleSidebarSync);
    window.addEventListener("storage", handleStorageSync);
    return () => {
      isCurrent = false;
      window.removeEventListener("ofia_rbac_updated", handleRbacUpdate);
      window.removeEventListener("ofia_dept_access_updated", handleDeptUpdate);
      window.removeEventListener("erp_current_user_updated", handleCurrentUserUpdate);
      window.removeEventListener("erp_avatar_updated", handleAvatarUpdated);
      window.removeEventListener("erp_sidebar_collapsed_change", handleSidebarSync);
      window.removeEventListener("storage", handleStorageSync);
    };
  }, [user, pathname]);

  // Synchronize document.title with Tenant Name First across all ERP pages
  useEffect(() => {
    if (typeof document !== "undefined") {
      const activeTenantName =
        tenantName ||
        (typeof window !== "undefined"
          ? localStorage.getItem("nexa_tenant_name") ||
            localStorage.getItem("tenant_name") ||
            ""
          : "") ||
        "Ofia ERP";

      let pageHeading = title;
      if (!pageHeading) {
        if (pathname.includes("/admin/shop/inventory")) pageHeading = "Inventory Management";
        else if (pathname.includes("/admin/shop/pos")) pageHeading = "Point of Sale (POS)";
        else if (pathname.includes("/admin/shop/referrals")) pageHeading = "Referrals & Rewards";
        else if (pathname.includes("/admin/mobility")) pageHeading = "Ofia Mobility Manager";
        else if (pathname.includes("/admin/dispatch") || pathname.includes("/ops/dispatch")) pageHeading = "Ofia Dispatch Manager";
        else if (pathname.includes("/admin/social")) pageHeading = "Social Media Manager";
        else if (pathname.includes("/admin/aec")) pageHeading = "AEC Practice Manager";
        else if (pathname.includes("/admin/users")) pageHeading = "Staff Directory & Roles";
        else if (pathname.startsWith("/erp/ops/calls") || pathname.startsWith("/ops/calls")) pageHeading = "Sales Closer Call Logger";
        else if (pathname.startsWith("/erp/ops/crm") || pathname.startsWith("/ops/crm")) pageHeading = "Sales Closer Portal";
        else if (pathname.includes("/admin/ai")) pageHeading = "AI Swarm & Operations";
        else if (pathname.includes("/admin/marketplace")) pageHeading = "Marketplace & Storefronts";
        else if (pathname.startsWith("/erp/accountant")) pageHeading = "Finance & Accounting";
        else if (pathname.startsWith("/erp/hr")) pageHeading = "HR & Appraisals";
        else if (pathname.startsWith("/erp/md")) pageHeading = "Managing Director Command";
        else if (pathname.startsWith("/erp/strategy")) pageHeading = "Strategy & Operations";
        else if (pathname.startsWith("/erp/manager")) pageHeading = "Line Manager Portal";
        else if (pathname.startsWith("/erp/employee")) pageHeading = "Employee Workspace";
        else if (pathname.startsWith("/tenant/settings")) pageHeading = "Workspace Settings";
        else if (pathname.startsWith("/tenant/billing")) pageHeading = "Billing & Subscriptions";
        else if (pathname.startsWith("/tenant/team")) pageHeading = "Team Members";
        else if (pathname.startsWith("/tenant/usage")) pageHeading = "Platform Usage";
        else if (pathname === "/erp/admin" || pathname === "/erp") pageHeading = "Executive Command Center";
        else if (originPortal?.title) pageHeading = originPortal.title;
        else pageHeading = "Enterprise Workspace";
      }

      document.title = `${activeTenantName} — ${pageHeading} | Ofia ERP`;
    }
  }, [tenantName, title, pathname, originPortal]);

  const [liveReminders, setLiveReminders] = useState<
    { id: string; eventId: string; title: string; message: string; type: string; time: string; isRead: boolean }[]
  >([]);
  const [liveUnreadCount, setLiveUnreadCount] = useState(0);

  const loadLiveReminders = useCallback(async () => {
    try {
      const slug = (extractSubdomainOrParam() || "").trim().toLowerCase();
      if (!slug) return;
      const res = await fetch(`/api/erp/crm/calendar/reminders?tenant=${encodeURIComponent(slug)}`, {
        headers: {
          "x-tenant-slug": slug,
          ...(userId ? { "x-user-id": String(userId) } : {}),
          ...(userEmail ? { "x-user-email": String(userEmail) } : {}),
          ...(currentRole ? { "x-user-role": String(currentRole) } : {}),
        },
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (!data?.success || !Array.isArray(data.reminders)) return;

      const mapped = data.reminders
        .filter((r: any) => r.channel === "in_app" && ["sent", "read"].includes(r.status))
        .slice(0, 15)
        .map((r: any) => ({
          id: String(r.id),
          eventId: String(r.eventId || ""),
          title: String(r.eventTitle || "Sales Reminder"),
          message: [
            r.companyName || r.contactName,
            r.eventStartAt
              ? new Date(r.eventStartAt).toLocaleString("en-NG", {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "",
          ]
            .filter(Boolean)
            .join(" • ") || "Open Sales Calendar to view details.",
          type: String(r.activityType || "CRM").replace(/_/g, " ").toUpperCase(),
          time: r.sentAt
            ? new Date(r.sentAt).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })
            : "",
          isRead: r.status === "read",
        }));

      setLiveReminders(mapped);
      setLiveUnreadCount(Number(data.unreadCount || 0));
    } catch {}
  }, [userId, userEmail, currentRole]);

  useEffect(() => {
    loadLiveReminders();
    const timer = setInterval(loadLiveReminders, 60_000);
    return () => clearInterval(timer);
  }, [loadLiveReminders]);

  const handleMarkAllRemindersRead = async () => {
    try {
      const slug = (extractSubdomainOrParam() || "").trim().toLowerCase();
      if (!slug) return;
      await fetch(`/api/erp/crm/calendar/reminders?tenant=${encodeURIComponent(slug)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-slug": slug,
        },
        body: JSON.stringify({ action: "read_all" }),
      });
      setLiveReminders((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setLiveUnreadCount(0);
    } catch {}
  };

  const notifications = liveReminders;
  const unreadCount = liveUnreadCount;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const navItems: {
    label: string;
    icon: React.ReactNode;
    href: string;
    badge?: string;
    key: string;
    section: "Operations" | "Ofia Enterprise Suite" | "Portals & Team";
  }[] = [
    // 1. OPERATIONS & REVENUE APPS
    { label: "Overview", icon: <LayoutDashboard className="w-6 h-6" />, href: "/erp/admin", key: "overview", section: "Operations" },
    { label: "Ofia Voice Agent", icon: <PhoneCall className="w-6 h-6" />, href: "/erp/admin/ai", badge: "Voice", key: "ai", section: "Operations" },
    { label: "Ofia Marketplace Manager", icon: <ShoppingBag className="w-6 h-6" />, href: "/erp/admin/marketplace", key: "marketplace", section: "Operations" },
    { label: "Ofia Shop Manager", icon: <Store className="w-6 h-6" />, href: "/erp/admin/shop", badge: "Retail", key: "shop", section: "Operations" },
    { label: "Ofia Mobility Manager", icon: <Truck className="w-6 h-6" />, href: "/erp/admin/mobility", badge: "Mobility", key: "mobility", section: "Operations" },
    { label: "Ofia Dispatch Manager", icon: <Bike className="w-6 h-6" />, href: "/erp/admin/dispatch", badge: "Live", key: "dispatch", section: "Operations" },

    // 2. OFIA ENTERPRISE SUITE
    { label: "CRM & Marketing", icon: <BarChart3 className="w-6 h-6" />, href: "/erp/admin/crm", badge: "CRM", key: "crm", section: "Ofia Enterprise Suite" },
    { label: "Social Media Manager", icon: <Share2 className="w-6 h-6" />, href: "/erp/admin/social", badge: "Social", key: "social", section: "Ofia Enterprise Suite" },
    { label: "Accounting & Ledgers", icon: <Layers className="w-6 h-6" />, href: "/erp/accountant", badge: "GL", key: "accounting", section: "Ofia Enterprise Suite" },
    { label: "HR & Appraisals", icon: <Users className="w-6 h-6" />, href: "/erp/hr", key: "hr", section: "Ofia Enterprise Suite" },
    { label: "Workforce Manager", icon: <Network className="w-6 h-6" />, href: "/erp/admin/workforce", badge: "OS", key: "workforce", section: "Ofia Enterprise Suite" },
    { label: "Strategy & Operations", icon: <Target className="w-6 h-6" />, href: "/erp/strategy", badge: "GM", key: "strategy", section: "Ofia Enterprise Suite" },
    { label: "AEC Practice Manager", icon: <Compass className="w-6 h-6" />, href: "/erp/admin/aec", badge: "AEC", key: "aec", section: "Ofia Enterprise Suite" },
    { label: "User Management", icon: <UserCheck className="w-6 h-6" />, href: "/erp/admin/users", badge: "Staff", key: "users", section: "Ofia Enterprise Suite" },

    // 3. PORTALS & WORKSPACES
    { label: "Employee Portal", icon: <UserCheck className="w-6 h-6" />, href: "/erp/employee", key: "employee", section: "Portals & Team" },
    { label: "Manager Portal", icon: <Sliders className="w-6 h-6" />, href: "/erp/manager", key: "manager", section: "Portals & Team" },
    { label: "Executive Portal", icon: <TrendingUp className="w-6 h-6" />, href: "/erp/md", key: "md", section: "Portals & Team" },
  ];

  // Automatic sub navigation tabs according to current pathname
  const getSubTabs = (): SubNavItem[] => {
    if (subTabs !== undefined) return subTabs;

    if (pathname.startsWith("/erp/admin/mobility")) {
      const isSubAllowed = (key: string) => {
        if (!permissionMatrix) return false;
        const normKey = key.replace(/-/g, "_");
        const dashKey = key.replace(/_/g, "-");

        const adminVal = permissionMatrix.admin?.[normKey] ?? permissionMatrix.admin?.[dashKey];
        const provVal = (permissionMatrix as any).tenant_provision?.[normKey] ?? (permissionMatrix as any).tenant_provision?.[dashKey];

        // Explicitly disabled in either admin or tenant_provision
        if ((adminVal as any) === false || (provVal as any) === false) return false;

        // Must be explicitly enabled in either admin or tenant_provision
        return (adminVal as any) === true || (provVal as any) === true;
      };

      const mobilityTabs: SubNavItem[] = [
        // Group 1: Fleet Management & Infrastructure
        { label: "Fleet Command", href: "/erp/admin/mobility", icon: <LayoutDashboard className="w-3.5 h-3.5" />, group: "Fleet Management" },
      ];

      if (isSubAllowed("vehicles")) {
        mobilityTabs.push({ label: "Vehicles & ROI", href: "/erp/admin/mobility/vehicles", icon: <Truck className="w-3.5 h-3.5" />, group: "Fleet Management" });
      }
      if (isSubAllowed("drivers")) {
        mobilityTabs.push({ label: "Drivers", href: "/erp/admin/mobility/drivers", icon: <Users className="w-3.5 h-3.5" />, group: "Fleet Management" });
      }
      if (isSubAllowed("maintenance")) {
        mobilityTabs.push({ label: "Ops & Compliance", href: "/erp/admin/mobility/maintenance", icon: <ShieldCheck className="w-3.5 h-3.5" />, badge: "Hub", group: "Fleet Management" });
      }
      if (isSubAllowed("routes")) {
        mobilityTabs.push({ label: "Routes & Zones", href: "/erp/admin/mobility/routes", icon: <MapPin className="w-3.5 h-3.5" />, group: "Fleet Management" });
      }
      if (isSubAllowed("finance")) {
        mobilityTabs.push({ label: "Pricing Engine", href: "/erp/admin/mobility/finance", icon: <DollarSign className="w-3.5 h-3.5" />, group: "Fleet Management" });
      }

      // Group 2: Transport Services (Only rendered if individually provisioned)
      if (isSubAllowed("shuttle")) {
        mobilityTabs.push({ label: "Shuttle", href: "/erp/admin/mobility/services/shuttle", icon: <Clock className="w-3.5 h-3.5" />, group: "Transport Services" });
      }
      if (isSubAllowed("interstate")) {
        mobilityTabs.push({ label: "Interstate", href: "/erp/admin/mobility/services/interstate", icon: <Navigation className="w-3.5 h-3.5" />, group: "Transport Services" });
      }
      if (isSubAllowed("on_demand")) {
        mobilityTabs.push({ label: "On-Demand", href: "/erp/admin/mobility/services/on-demand", icon: <Zap className="w-3.5 h-3.5" />, group: "Transport Services" });
      }
      if (isSubAllowed("rental")) {
        mobilityTabs.push({ label: "Bus Rental", href: "/erp/admin/mobility/services/rental", icon: <Car className="w-3.5 h-3.5" />, group: "Transport Services" });
      }
      if (isSubAllowed("school")) {
        mobilityTabs.push({ label: "School Bus", href: "/erp/admin/mobility/services/school", icon: <Building2 className="w-3.5 h-3.5" />, group: "Transport Services" });
      }
      if (isSubAllowed("staff")) {
        mobilityTabs.push({ label: "Staff Transport", href: "/erp/admin/mobility/services/staff", icon: <Users className="w-3.5 h-3.5" />, group: "Transport Services" });
      }

      return mobilityTabs;
    }

    if (pathname.startsWith("/erp/admin/social")) {
      const isSocialSubAllowed = (key: string) => {
        if (!permissionMatrix) return true;
        const adminVal = permissionMatrix.admin?.[key];
        const provVal = (permissionMatrix as any).tenant_provision?.[key];
        if ((adminVal as any) === false || (provVal as any) === false) return false;
        return true;
      };

      const socialTabs: SubNavItem[] = [
        { label: "Overview", href: "/erp/admin/social", icon: <LayoutDashboard className="w-3.5 h-3.5" />, group: "Social Command" },
      ];

      if (isSocialSubAllowed("social_accounts")) {
        socialTabs.push(
          { label: "Setup Wizard", href: "/erp/admin/social/wizard", icon: <Sparkles className="w-3.5 h-3.5" />, badge: "Guide", group: "Social Command" },
          { label: "Accounts", href: "/erp/admin/social/accounts", icon: <Globe className="w-3.5 h-3.5" />, badge: "OAuth", group: "Social Command" }
        );
      }
      if (isSocialSubAllowed("social_calendar")) {
        socialTabs.push({ label: "Calendar", href: "/erp/admin/social/calendar", icon: <Calendar className="w-3.5 h-3.5" />, group: "Publishing" });
      }
      if (isSocialSubAllowed("social_media_kit")) {
        socialTabs.push({ label: "Media & Kit", href: "/erp/admin/social/media", icon: <ImageIcon className="w-3.5 h-3.5" />, group: "Publishing" });
      }
      if (isSocialSubAllowed("social_inbox")) {
        socialTabs.push({ label: "Inbox", href: "/erp/admin/social/inbox", icon: <MessageSquare className="w-3.5 h-3.5" />, group: "Engagement" });
      }
      if (isSocialSubAllowed("social_automation")) {
        socialTabs.push({ label: "Automation", href: "/erp/admin/social/automation", icon: <Zap className="w-3.5 h-3.5" />, group: "Engagement" });
      }
      if (isSocialSubAllowed("social_link_in_bio")) {
        socialTabs.push({ label: "Link-in-Bio", href: "/erp/admin/social/bio", icon: <Link2 className="w-3.5 h-3.5" />, group: "Commerce & Growth" });
      }
      if (isSocialSubAllowed("social_creators")) {
        socialTabs.push({ label: "Creators", href: "/erp/admin/social/creators", icon: <Gift className="w-3.5 h-3.5" />, group: "Commerce & Growth" });
      }
      if (isSocialSubAllowed("social_roi_accounting")) {
        socialTabs.push({ label: "Paid & ROI", href: "/erp/admin/social/roi", icon: <DollarSign className="w-3.5 h-3.5" />, group: "Intelligence" });
      }
      if (isSocialSubAllowed("social_listening")) {
        socialTabs.push({ label: "Listening", href: "/erp/admin/social/listening", icon: <Radio className="w-3.5 h-3.5" />, group: "Intelligence" });
      }
      if (isSocialSubAllowed("social_advocacy")) {
        socialTabs.push({ label: "Advocacy", href: "/erp/admin/social/advocacy", icon: <Users className="w-3.5 h-3.5" />, group: "Commerce & Growth" });
      }

      return socialTabs;
    }

    if (pathname.startsWith("/erp/admin/dispatch")) {
      return [
        { label: "Overview", href: "/erp/admin/dispatch", icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
        { label: "Dispatch Console", href: "/erp/admin/dispatch?tab=queue", icon: <Bike className="w-3.5 h-3.5" />, badge: "Console" },
        { label: "Live Fleet Map", href: "/erp/admin/dispatch?tab=map", icon: <Navigation className="w-3.5 h-3.5" /> },
        { label: "Rider Management", href: "/erp/admin/dispatch?tab=fleet", icon: <Users className="w-3.5 h-3.5" /> },
        { label: "Exceptions", href: "/erp/admin/dispatch?tab=exceptions", icon: <AlertTriangle className="w-3.5 h-3.5" /> },
        { label: "Tariff & Quotes", href: "/erp/admin/dispatch?tab=rates", icon: <DollarSign className="w-3.5 h-3.5" /> },
      ];
    }


    if (pathname.startsWith("/erp/strategy")) {
      return [
        { label: "Mission Control", href: "/erp/strategy", icon: <Target className="w-3.5 h-3.5" /> },
        { label: "Operations Inbox", href: "/erp/strategy/inbox", icon: <Activity className="w-3.5 h-3.5" /> },
        { label: "Strategic Roadmap", href: "/erp/strategy/roadmap", icon: <TrendingUp className="w-3.5 h-3.5" /> },
        { label: "Mission Calendar", href: "/erp/strategy/calendar", icon: <Calendar className="w-3.5 h-3.5" /> },
        { label: "Campaign Operations", href: "/erp/strategy/campaigns", icon: <Activity className="w-3.5 h-3.5" /> },
        { label: "Departments", href: "/erp/strategy/departments", icon: <Building2 className="w-3.5 h-3.5" /> },
        { label: "Deliverables", href: "/erp/strategy/deliverables", icon: <CheckSquare className="w-3.5 h-3.5" /> },
        { label: "Checkpoints", href: "/erp/strategy/checkpoints", icon: <FileCheck2 className="w-3.5 h-3.5" /> },
        { label: "Field Operations", href: "/erp/strategy/field-ops", icon: <Briefcase className="w-3.5 h-3.5" /> },
        { label: "Intelligence", href: "/erp/strategy/intelligence", icon: <BarChart3 className="w-3.5 h-3.5" /> },
        { label: "Administration", href: "/erp/strategy/admin", icon: <Settings className="w-3.5 h-3.5" /> },
      ];
    }

    if (pathname.startsWith("/erp/admin/workforce")) {
      return [
        { label: "Command Center", href: "/erp/admin/workforce", icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
        { label: "People & Directory", href: "/erp/admin/workforce/people", icon: <Users className="w-3.5 h-3.5" />, badge: "Profiles" },
        { label: "Talent Pools & Squads", href: "/erp/admin/workforce/departments", icon: <Building2 className="w-3.5 h-3.5" />, badge: "Squads" },
        { label: "Recruitment", href: "/erp/admin/workforce/recruitment", icon: <Briefcase className="w-3.5 h-3.5" />, badge: "Hire" },
        { label: "Staff Onboarding", href: "/erp/admin/workforce/onboarding", icon: <UserCheck className="w-3.5 h-3.5" />, badge: "Intake" },
        { label: "Talent Academy", href: "/erp/admin/workforce/academy", icon: <GraduationCap className="w-3.5 h-3.5" />, badge: "LMS" },
        { label: "Work & Tasks", href: "/erp/admin/workforce/tasks", icon: <CheckSquare className="w-3.5 h-3.5" /> },
        { label: "Time & Attendance", href: "/erp/admin/workforce/attendance", icon: <Clock className="w-3.5 h-3.5" /> },
        { label: "Performance", href: "/erp/admin/workforce/performance", icon: <Award className="w-3.5 h-3.5" />, badge: "KPI" },
        { label: "Deployment", href: "/erp/admin/workforce/deployment", icon: <Network className="w-3.5 h-3.5" />, badge: "Deploy" },
        { label: "Service Delivery", href: "/erp/admin/workforce/service-delivery", icon: <Headphones className="w-3.5 h-3.5" />, badge: "SLA" },
        { label: "Client Portal", href: "/erp/client", icon: <ExternalLink className="w-3.5 h-3.5" />, badge: "External" },
        { label: "Compensation", href: "/erp/admin/workforce/compensation", icon: <DollarSign className="w-3.5 h-3.5" />, badge: "Cost" },
        { label: "Reports & BI", href: "/erp/admin/workforce/reports", icon: <BarChart3 className="w-3.5 h-3.5" /> },
        { label: "AI Operations", href: "/erp/admin/workforce/ai-operations", icon: <Bot className="w-3.5 h-3.5" />, badge: "AI" },
      ];
    }

    if (pathname.startsWith("/erp/admin/users") || pathname.startsWith("/erp/admin/departments")) {
      return [
        { label: "Staff Directory", href: "/erp/admin/users", icon: <Users className="w-3.5 h-3.5" /> },
        { label: "Divisions & Cost Centers", href: "/erp/admin/departments", icon: <Building2 className="w-3.5 h-3.5" /> },
        { label: "Mass Messaging", href: "/erp/admin/users/mass-messaging", icon: <Mail className="w-3.5 h-3.5" /> },
      ];
    }

    if (
      pathname.startsWith("/erp/ops/crm") ||
      pathname.startsWith("/erp/ops/calls") ||
      pathname.startsWith("/ops/calls") ||
      pathname.startsWith("/ops/crm")
    ) {
      return [
        { label: "Leads Directory", href: "/erp/ops/crm?tab=leads", icon: <Target className="w-3.5 h-3.5" />, badge: "Leads" },
        { label: "Sales Activity", href: "/erp/ops/crm?tab=activities", icon: <Calendar className="w-3.5 h-3.5" />, badge: "Activities" },
        { label: "Call Logger", href: "/erp/ops/calls", icon: <PhoneCall className="w-3.5 h-3.5" />, badge: "Calls" },
      ];
    }

    if (pathname.startsWith("/erp/admin/crm") || pathname.startsWith("/erp/marketer")) {
      if (currentRole === "sales_closer") {
        return [
          { label: "My Assigned Leads", href: "/erp/admin/crm/sales_closer", icon: <Target className="w-3.5 h-3.5" />, badge: "Closer" },
          { label: "Sales Calendar", href: "/erp/admin/crm/calendar", icon: <Calendar className="w-3.5 h-3.5" />, badge: "Reminders" },
          { label: "Call Logger", href: "/erp/admin/crm/sales_closer/calls", icon: <PhoneCall className="w-3.5 h-3.5" />, badge: "Calls" },
          { label: "Quotations", href: "/erp/admin/crm/quotations", icon: <FileText className="w-3.5 h-3.5" />, badge: "Quotes" },
          { label: "Deals Pipeline", href: "/erp/admin/crm/pipeline", icon: <TrendingUp className="w-3.5 h-3.5" /> },
          { label: "Contacts & Accounts", href: "/erp/admin/crm/contacts", icon: <Building2 className="w-3.5 h-3.5" /> },
        ];
      }
      return [
        { label: "Command Center", href: "/erp/admin/crm", icon: <BarChart3 className="w-3.5 h-3.5" /> },
        { label: "Sales Calendar", href: "/erp/admin/crm/calendar", icon: <Calendar className="w-3.5 h-3.5" />, badge: "Reminders" },
        { label: "Sales Closer Desk", href: "/erp/admin/crm/sales_closer", icon: <Target className="w-3.5 h-3.5" />, badge: "Closer" },
        { label: "Audience Lists", href: "/erp/admin/crm/lists", icon: <Users className="w-3.5 h-3.5" /> },
        { label: "Email Blasts", href: "/erp/admin/crm/marketing", icon: <Send className="w-3.5 h-3.5" />, badge: "Email" },
        { label: "Call Logger", href: "/erp/admin/crm/calls", icon: <PhoneCall className="w-3.5 h-3.5" />, badge: "Calls" },
        { label: "Leads Directory", href: "/erp/admin/crm/leads", icon: <Target className="w-3.5 h-3.5" /> },
        { label: "Quotations", href: "/erp/admin/crm/quotations", icon: <FileText className="w-3.5 h-3.5" />, badge: "Quotes" },
        { label: "Deals Pipeline", href: "/erp/admin/crm/pipeline", icon: <TrendingUp className="w-3.5 h-3.5" /> },
        { label: "Contacts & Accounts", href: "/erp/admin/crm/contacts", icon: <Building2 className="w-3.5 h-3.5" /> },
      ];
    }

    if (pathname.startsWith("/erp/admin/aec")) {
      const isAecSubAllowed = (key: string) => {
        if (!permissionMatrix) return true;
        const adminVal = permissionMatrix.admin?.[key];
        const provVal = (permissionMatrix as any).tenant_provision?.[key];
        if ((adminVal as any) === false || (provVal as any) === false) return false;
        return true;
      };

      const aecTabs: SubNavItem[] = [
        { label: "Studio Overview", href: "/erp/admin/aec", icon: <LayoutDashboard className="w-3.5 h-3.5" />, group: "Practice" },
      ];
      if (isAecSubAllowed("aec_projects")) {
        aecTabs.push({ label: "Projects & Stages", href: "/erp/admin/aec/projects", icon: <Compass className="w-3.5 h-3.5" />, badge: "RIBA", group: "Practice" });
      }
      if (isAecSubAllowed("aec_drawings")) {
        aecTabs.push({ label: "Drawing Register", href: "/erp/admin/aec/drawings", icon: <Layers className="w-3.5 h-3.5" />, badge: "CDE", group: "Documents" });
      }
      if (isAecSubAllowed("aec_fees")) {
        aecTabs.push({ label: "Fees & Variations", href: "/erp/admin/aec/fees", icon: <TrendingUp className="w-3.5 h-3.5" />, badge: "VAT/WHT", group: "Commercial" });
      }
      if (isAecSubAllowed("aec_utilization")) {
        aecTabs.push({ label: "Timesheets & P&L", href: "/erp/admin/aec/utilization", icon: <Clock className="w-3.5 h-3.5" />, group: "Commercial" });
      }
      if (isAecSubAllowed("aec_site")) {
        aecTabs.push({ label: "Site Supervision", href: "/erp/admin/aec/site", icon: <HardHat className="w-3.5 h-3.5" />, badge: "RFIs", group: "Field" });
      }
      if (isAecSubAllowed("aec_ipcs")) {
        aecTabs.push({ label: "Contractor IPCs", href: "/erp/admin/aec/ipcs", icon: <FileCheck className="w-3.5 h-3.5" />, badge: "QS", group: "Field" });
      }
      if (isAecSubAllowed("aec_consultants")) {
        aecTabs.push({ label: "Sub-Consultants", href: "/erp/admin/aec/consultants", icon: <Users className="w-3.5 h-3.5" />, group: "Governance" });
      }
      if (isAecSubAllowed("aec_compliance")) {
        aecTabs.push({ label: "Permits & Seals", href: "/erp/admin/aec/compliance", icon: <ShieldCheck className="w-3.5 h-3.5" />, group: "Governance" });
      }
      return aecTabs;
    }

    if (pathname.startsWith("/erp/admin/ai")) {
      const isVoiceSubAllowed = (key: string) => {
        if (!permissionMatrix) return true;
        const adminVal = permissionMatrix.admin?.[key];
        const provVal = (permissionMatrix as any).tenant_provision?.[key];
        if ((adminVal as any) === false || (provVal as any) === false) return false;
        return true;
      };

      const voiceTabs: SubNavItem[] = [
        { label: "Voice Command", href: "/erp/admin/ai", icon: <PhoneCall className="w-3.5 h-3.5" /> },
      ];
      if (isVoiceSubAllowed("voice_agents")) {
        voiceTabs.push(
          { label: "Setup Wizard", href: "/erp/admin/ai/wizard", icon: <Sparkles className="w-3.5 h-3.5" />, badge: "Guide" },
          { label: "AI Employees", href: "/erp/admin/ai/agents", icon: <Bot className="w-3.5 h-3.5" />, badge: "Multi-Agent" }
        );
      }
      if (isVoiceSubAllowed("voice_knowledge")) {
        voiceTabs.push({ label: "Knowledge Base", href: "/erp/admin/ai/knowledge", icon: <FileText className="w-3.5 h-3.5" />, badge: "KB" });
      }
      if (isVoiceSubAllowed("voice_workflows")) {
        voiceTabs.push({ label: "Workflows & Tools", href: "/erp/admin/ai/workflows", icon: <Zap className="w-3.5 h-3.5" />, badge: "Flows" });
      }
      if (isVoiceSubAllowed("voice_telephony")) {
        voiceTabs.push({ label: "Telephony & DNC", href: "/erp/admin/ai/telephony", icon: <Phone className="w-3.5 h-3.5" />, badge: "DID" });
      }
      if (isVoiceSubAllowed("voice_campaigns")) {
        voiceTabs.push({ label: "Voice Campaigns", href: "/erp/admin/ai/campaigns", icon: <Send className="w-3.5 h-3.5" /> });
      }
      if (isVoiceSubAllowed("voice_calls")) {
        voiceTabs.push({ label: "Call Logs & Transcripts", href: "/erp/admin/ai/calls", icon: <Radio className="w-3.5 h-3.5" />, badge: "CRM" });
      }
      if (isVoiceSubAllowed("voice_analytics")) {
        voiceTabs.push({ label: "Analytics & ROI", href: "/erp/admin/ai/analytics", icon: <BarChart3 className="w-3.5 h-3.5" />, badge: "ROI" });
      }
      if (isVoiceSubAllowed("voice_demos")) {
        voiceTabs.push({ label: "Live Demos", href: "/voice-demo/retail", icon: <Sparkles className="w-3.5 h-3.5" />, badge: "Demo" });
      }
      voiceTabs.push({ label: "Provider Vault", href: "/erp/admin/ai/settings", icon: <Settings className="w-3.5 h-3.5" /> });
      return voiceTabs;
    }

    if (pathname.startsWith("/erp/admin/shop")) {
      const isSubAllowed = (key: string) => {
        const isShopProvisioned = Boolean(
          permissionMatrix?.admin?.shop ||
          (permissionMatrix as any)?.tenant_provision?.shop ||
          currentRole === "admin"
        );

        if (!isShopProvisioned) return false;

        const tenantShopSubModules =
          (currentTenant as any)?.shop_sub_modules ||
          (currentTenant as any)?.shopSubModules;

        if (tenantShopSubModules && tenantShopSubModules[key] !== undefined) {
          return Boolean(tenantShopSubModules[key]);
        }

        if (permissionMatrix) {
          const adminVal = permissionMatrix.admin?.[key];
          const provVal = (permissionMatrix as any).tenant_provision?.[key];
          if (adminVal !== undefined || provVal !== undefined) {
            return adminVal === true || provVal === true;
          }
        }

        return true;
      };

      const matchVert = pathname.match(/^\/erp\/admin\/shop\/([a-zA-Z0-9_-]+)/);
      const nonVerticalSlugs = ["catalog", "services", "orders", "inventory", "pos", "store", "referrals"];
      const isVerticalRoute = matchVert && !nonVerticalSlugs.includes(matchVert[1]);
      const currentVertical = isVerticalRoute ? matchVert[1] : (((currentTenant as any)?.vertical as string) || "");

      const baseShopUrl = isVerticalRoute
        ? `/erp/admin/shop/${currentVertical}`
        : (currentVertical ? `/erp/admin/shop/${currentVertical}` : "/erp/admin/shop");

      const shopTabs: SubNavItem[] = [
        { label: "Shop Overview", href: baseShopUrl, icon: <Store className="w-3.5 h-3.5" /> },
      ];
      if (isSubAllowed("catalog")) {
        shopTabs.push({ label: "Catalog & Listings", href: `${baseShopUrl}/catalog`, icon: <Package className="w-3.5 h-3.5" />, badge: "Items" });
      }
      if (isSubAllowed("services")) {
        shopTabs.push({ label: "Services & Bookings", href: `${baseShopUrl}/services`, icon: <Calendar className="w-3.5 h-3.5" />, badge: "Bookings" });
      }
      if (isSubAllowed("orders")) {
        shopTabs.push({ label: "Orders & Requests", href: `${baseShopUrl}/orders`, icon: <ClipboardList className="w-3.5 h-3.5" />, badge: "Orders" });
      }
      if (isSubAllowed("inventory")) {
        shopTabs.push({ label: "Inventory (IMS)", href: `${baseShopUrl}/inventory`, icon: <Boxes className="w-3.5 h-3.5" />, badge: "IMS" });
      }
      if (isSubAllowed("pos")) {
        shopTabs.push({ label: "Point of Sale (POS)", href: `${baseShopUrl}/pos`, icon: <ShoppingCart className="w-3.5 h-3.5" />, badge: "POS" });
      }
      if (isSubAllowed("store")) {
        shopTabs.push({ label: "My Store Studio", href: `${baseShopUrl}/store`, icon: <Palette className="w-3.5 h-3.5" />, badge: "Studio" });
      }
      if (isSubAllowed("referrals")) {
        shopTabs.push({ label: "Viral Referrals", href: `${baseShopUrl}/referrals`, icon: <Gift className="w-3.5 h-3.5" />, badge: "Growth" });
      }

      return shopTabs;
    }

    if (pathname.startsWith("/erp/admin/marketplace")) {
      return [
        { label: "Storefront Overview", href: "/erp/admin/marketplace", icon: <ShoppingBag className="w-3.5 h-3.5" /> },
        { label: "Shop Products", href: "/erp/admin/marketplace/shop", icon: <ShoppingCart className="w-3.5 h-3.5" /> },
        { label: "Service Bookings", href: "/erp/admin/marketplace/bookings", icon: <Clock className="w-3.5 h-3.5" /> },
        { label: "Incoming Leads", href: "/erp/admin/marketplace/leads", icon: <Users className="w-3.5 h-3.5" /> },
        { label: "Promotions & Deals", href: "/erp/admin/marketplace/deals", icon: <Gift className="w-3.5 h-3.5" /> },
        { label: "Articles & Guides", href: "/erp/admin/marketplace/articles", icon: <FileText className="w-3.5 h-3.5" /> },
        { label: "Earnings Wallet", href: "/erp/admin/marketplace/wallet", icon: <DollarSign className="w-3.5 h-3.5" /> },
        { label: "Store Settings", href: "/erp/admin/marketplace/settings", icon: <Settings className="w-3.5 h-3.5" /> },
      ];
    }

    if (pathname.startsWith("/erp/accountant")) {
      return [
        // Landing Overview
        { label: "Finance Overview", href: "/erp/accountant", icon: <PieChart className="w-3.5 h-3.5" />, group: "Overview" },
        // 1. Billing
        { label: "Quotes", href: "/erp/accountant/billing/quotes", icon: <ClipboardList className="w-3.5 h-3.5" />, group: "Billing" },
        { label: "Invoices", href: "/erp/accountant/billing/invoices", icon: <FileText className="w-3.5 h-3.5" />, group: "Billing" },
        { label: "Receipts", href: "/erp/accountant/billing/receipts", icon: <DollarSign className="w-3.5 h-3.5" />, group: "Billing" },
        { label: "Credit Notes", href: "/erp/accountant/billing/credit-notes", icon: <RotateCcw className="w-3.5 h-3.5" />, group: "Billing" },
        // 2. Expense
        { label: "Expense Requests", href: "/erp/accountant/expense/requests", icon: <DollarSign className="w-3.5 h-3.5" />, group: "Expense" },
        { label: "Approvals & Exceptions", href: "/erp/accountant/expense/approvals", icon: <FileCheck2 className="w-3.5 h-3.5" />, group: "Expense" },
        { label: "AP Verification & Payment", href: "/erp/accountant/expense/ap-payments", icon: <Send className="w-3.5 h-3.5" />, group: "Expense" },
        { label: "Direct Expenses", href: "/erp/accountant/expense/direct", icon: <Plus className="w-3.5 h-3.5" />, group: "Expense" },
        // 3. Accounting
        { label: "Companies & Subsidiaries", href: "/erp/accountant/accounting/companies", icon: <Building2 className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "Chart of Accounts", href: "/erp/accountant/accounting/coa", icon: <FolderKanban className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "Vendors (AP)", href: "/erp/accountant/accounting/vendors", icon: <Building2 className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "Clients (AR)", href: "/erp/accountant/accounting/clients", icon: <Users className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "Bank & Cash Accounts", href: "/erp/accountant/accounting/bank-accounts", icon: <Building2 className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "Journal Entries", href: "/erp/accountant/accounting/journal-entries", icon: <FileSpreadsheet className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "General Ledger", href: "/erp/accountant/accounting/ledger", icon: <Layers className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "Fixed Assets", href: "/erp/accountant/accounting/fixed-assets", icon: <Building2 className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "Bank Reconciliation", href: "/erp/accountant/accounting/reconciliation", icon: <Check className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "Period Close", href: "/erp/accountant/accounting/period-close", icon: <Clock className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "Approvals", href: "/erp/accountant/accounting/approvals", icon: <FileCheck2 className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "Audit Trail", href: "/erp/accountant/accounting/audit-trail", icon: <Activity className="w-3.5 h-3.5" />, group: "Accounting" },
        { label: "External Audit", href: "/erp/accountant/accounting/external-audit", icon: <Eye className="w-3.5 h-3.5" />, group: "Accounting" },
        // 4. Budget
        { label: "Proposals & Consolidation", href: "/erp/accountant/budget/proposals", icon: <Target className="w-3.5 h-3.5" />, group: "Budget" },
        { label: "Budget Tracker", href: "/erp/accountant/budget/tracker", icon: <BarChart3 className="w-3.5 h-3.5" />, group: "Budget" },
        { label: "Unbudgeted Exceptions", href: "/erp/accountant/budget/exceptions", icon: <ShieldCheck className="w-3.5 h-3.5" />, group: "Budget" },
        { label: "Budget Revisions", href: "/erp/accountant/budget/revisions", icon: <RotateCcw className="w-3.5 h-3.5" />, group: "Budget" },
        // 5. Reporting
        { label: "Trial Balance", href: "/erp/accountant/reporting/trial-balance", icon: <Layers className="w-3.5 h-3.5" />, group: "Reporting" },
        { label: "Profit & Loss", href: "/erp/accountant/reporting/profit-and-loss", icon: <TrendingUp className="w-3.5 h-3.5" />, group: "Reporting" },
        { label: "Balance Sheet", href: "/erp/accountant/reporting/balance-sheet", icon: <Building2 className="w-3.5 h-3.5" />, group: "Reporting" },
        { label: "Cash Flow Statement", href: "/erp/accountant/reporting/cash-flow", icon: <Activity className="w-3.5 h-3.5" />, group: "Reporting" },
        { label: "Management Reports", href: "/erp/accountant/reporting/management", icon: <BarChart3 className="w-3.5 h-3.5" />, group: "Reporting" },
        { label: "Aged Receivables", href: "/erp/accountant/reporting/aged-receivables", icon: <Clock className="w-3.5 h-3.5" />, group: "Reporting" },
        { label: "Aged Payables", href: "/erp/accountant/reporting/aged-payables", icon: <Clock className="w-3.5 h-3.5" />, group: "Reporting" },
      ];
    }

    if (pathname.startsWith("/erp/hr")) {
      return [
        { label: "Appraisal Overview", href: "/erp/hr", icon: <Activity className="w-3.5 h-3.5" /> },
        { label: "Staff Directory", href: "/erp/hr/users", icon: <Users className="w-3.5 h-3.5" /> },
        { label: "Objective Banks", href: "/erp/hr/objectives", icon: <Target className="w-3.5 h-3.5" /> },
        { label: "Appraisal Cycles", href: "/erp/hr/cycle", icon: <Calendar className="w-3.5 h-3.5" /> },
        { label: "Reports & Ranking", href: "/erp/hr/reports", icon: <BarChart3 className="w-3.5 h-3.5" /> },
        { label: "Team Quests", href: "/erp/hr/quests", icon: <Trophy className="w-3.5 h-3.5" /> },
        { label: "Awards & Voting", href: "/erp/hr/awards", icon: <Award className="w-3.5 h-3.5" />, badge: "Annual" },
        { label: "HR Calendar", href: "/erp/hr/calendar", icon: <Calendar className="w-3.5 h-3.5" /> },
        { label: "Leave & Policy", href: "/erp/hr/leave", icon: <Clock className="w-3.5 h-3.5" /> },
        { label: "Shift Requests", href: "/erp/hr/shifts", icon: <Sliders className="w-3.5 h-3.5" /> },
        { label: "Birthdays", href: "/erp/hr/birthdays", icon: <Sparkles className="w-3.5 h-3.5" /> },
      ];
    }

    if (pathname.startsWith("/erp/employee")) {
      const isWorkforceActive = Boolean(
        permissionMatrix && (
          permissionMatrix.admin?.workforce === true ||
          (permissionMatrix as any)?.tenant_provision?.workforce === true
        )
      );
      const isStrategyActive = Boolean(
        permissionMatrix && (
          permissionMatrix.admin?.strategy === true ||
          (permissionMatrix as any)?.tenant_provision?.strategy === true
        )
      );

      const tabs: SubNavItem[] = [
        { label: "My Overview", href: "/erp/employee", icon: <UserCheck className="w-3.5 h-3.5" /> },
      ];

      // Workforce OS subtabs — only visible if workforce module is provisioned for tenant
      if (isWorkforceActive) {
        tabs.push(
          { label: "My Tasks", href: "/erp/employee/tasks", icon: <CheckSquare className="w-3.5 h-3.5" />, badge: "Work" },
          { label: "Talent Academy", href: "/erp/employee/academy", icon: <GraduationCap className="w-3.5 h-3.5" />, badge: "LMS" },
          { label: "Attendance & Leave", href: "/erp/employee/attendance", icon: <Clock className="w-3.5 h-3.5" /> },
          { label: "Client Deployment", href: "/erp/employee/deployment", icon: <Network className="w-3.5 h-3.5" />, badge: "Ops" },
        );
      }

      tabs.push(
        { label: "My Expenses", href: "/erp/employee/expenses", icon: <DollarSign className="w-3.5 h-3.5" /> },
        { label: "My Calendar", href: "/erp/employee/calendar", icon: <Calendar className="w-3.5 h-3.5" /> },
        { label: "My Leave", href: "/erp/employee/leave", icon: <Clock className="w-3.5 h-3.5" /> },
        { label: "My Shifts", href: "/erp/employee/shifts", icon: <Sliders className="w-3.5 h-3.5" /> },
        { label: "Performance Reviews", href: "/erp/employee/reviews", icon: <Activity className="w-3.5 h-3.5" /> },
        { label: "My Team Quests", href: "/erp/employee/quests", icon: <Trophy className="w-3.5 h-3.5" /> },
        { label: "Awards & Voting", href: "/erp/employee/awards", icon: <Award className="w-3.5 h-3.5" />, badge: "Vote" },
        { label: "My Profile & Growth", href: "/erp/employee/profile", icon: <Users className="w-3.5 h-3.5" /> },
      );

      if (isStrategyActive) {
        tabs.push(
          { label: "My Missions & Deliverables", href: "/erp/employee/strategy", icon: <Target className="w-3.5 h-3.5" />, badge: "Mission" },
        );
      }

      const isSocialActive = Boolean(
        permissionMatrix &&
          permissionMatrix.admin?.social !== false &&
          (permissionMatrix as any)?.tenant_provision?.social !== false &&
          (permissionMatrix as any)?.social_sub_modules?.social_advocacy !== false &&
          (permissionMatrix.admin?.social === true ||
            (permissionMatrix as any)?.tenant_provision?.social === true)
      );

      if (isSocialActive) {
        tabs.push(
          { label: "Brand Advocacy", href: "/erp/employee/advocacy", icon: <Share2 className="w-3.5 h-3.5" />, badge: "Share" },
        );
      }

      const isAecActive = Boolean(
        permissionMatrix &&
          permissionMatrix.admin?.aec !== false &&
          (permissionMatrix as any)?.tenant_provision?.aec !== false &&
          (permissionMatrix.admin?.aec === true ||
            (permissionMatrix as any)?.tenant_provision?.aec === true)
      );

      if (isAecActive) {
        tabs.push(
          { label: "Project Timesheets", href: "/erp/employee/aec", icon: <Compass className="w-3.5 h-3.5" />, badge: "AEC" },
        );
      }

      if (currentRole === "manager") {
        tabs.unshift({ label: "← Back to Manager Portal", href: "/erp/manager", icon: <Sliders className="w-3.5 h-3.5" /> });
      } else if (currentRole === "md") {
        tabs.unshift({ label: "← Back to MD Portal", href: "/erp/md", icon: <TrendingUp className="w-3.5 h-3.5" /> });
      } else if (currentRole === "general_manager") {
        tabs.unshift({ label: "← Back to Strategy Command", href: "/erp/strategy", icon: <Target className="w-3.5 h-3.5" /> });
      }
      return tabs;
    }

    if (pathname.startsWith("/erp/manager")) {
      const isStrategyActive = Boolean(
        permissionMatrix && (
          permissionMatrix.admin?.strategy === true ||
          (permissionMatrix as any)?.tenant_provision?.strategy === true
        )
      );
      const tabs: SubNavItem[] = [
        { label: "Manager Overview", href: "/erp/manager", icon: <Sliders className="w-3.5 h-3.5" /> },
        { label: "Expense Approvals", href: "/erp/manager/expenses", icon: <DollarSign className="w-3.5 h-3.5" /> },
        { label: "Department Budgets", href: "/erp/manager/budgets", icon: <Target className="w-3.5 h-3.5" /> },
        { label: "Team Reviews", href: "/erp/manager/reviews", icon: <Activity className="w-3.5 h-3.5" /> },
        { label: "Leave & Shift Approvals", href: "/erp/manager/leave", icon: <Calendar className="w-3.5 h-3.5" /> },
      ];
      if (isStrategyActive) {
        tabs.push(
          { label: "Strategy & Deliverables", href: "/erp/manager/strategy", icon: <Target className="w-3.5 h-3.5" />, badge: "Ops" },
          { label: "Monthly Checkpoints", href: "/erp/manager/strategy/checkpoints", icon: <FileCheck2 className="w-3.5 h-3.5" /> },
        );
      }
      tabs.push({ label: "My Self-Service (Employee Portal)", href: "/erp/employee", icon: <UserCheck className="w-3.5 h-3.5" /> });
      return tabs;
    }

    if (pathname.startsWith("/erp/md")) {
      const isStrategyActive = Boolean(
        permissionMatrix && (
          permissionMatrix.admin?.strategy === true ||
          (permissionMatrix as any)?.tenant_provision?.strategy === true
        )
      );
      const tabs: SubNavItem[] = [
        { label: "Executive Cockpit", href: "/erp/md", icon: <TrendingUp className="w-3.5 h-3.5" /> },
        { label: "Finance & Budget Approvals", href: "/erp/md/approvals", icon: <FileCheck2 className="w-3.5 h-3.5" /> },
        { label: "Leave Approvals", href: "/erp/md/leave", icon: <Calendar className="w-3.5 h-3.5" /> },
      ];
      if (isStrategyActive) {
        tabs.push(
          { label: "Strategy & Approvals", href: "/erp/md/strategy", icon: <Target className="w-3.5 h-3.5" />, badge: "Mission" },
          { label: "GM Command Center", href: "/erp/strategy", icon: <Activity className="w-3.5 h-3.5" /> },
        );
      }
      if (isLineManager) {
        tabs.push({ label: "Team Reviews (Manager Portal)", href: "/erp/manager", icon: <Sliders className="w-3.5 h-3.5" /> });
      }
      tabs.push({ label: "My Self-Service (Employee Portal)", href: "/erp/employee", icon: <UserCheck className="w-3.5 h-3.5" /> });
      return tabs;
    }

    if (pathname.startsWith("/tenant")) {
      return [
        { label: "Workspace Hub", href: "/tenant", icon: <Building2 className="w-3.5 h-3.5" /> },
        { label: "Workspace Settings", href: "/tenant/settings", icon: <Settings className="w-3.5 h-3.5" /> },
        { label: "Billing & Subscription", href: "/tenant/billing", icon: <CreditCard className="w-3.5 h-3.5" />, badge: "Plan" },
        { label: "Quota & Usage", href: "/tenant/usage", icon: <Activity className="w-3.5 h-3.5" /> },
        { label: "Team Seats", href: "/tenant/team", icon: <Users className="w-3.5 h-3.5" /> },
        { label: "BYOK AI Vault", href: "/tenant/byok", icon: <Key className="w-3.5 h-3.5" /> },
      ];
    }

    return [];
  };

  const rawSubTabs = getSubTabs();
  const activeSubTabs: SubNavItem[] = useMemo<SubNavItem[]>(() => {
    if (currentRole === "admin") {
      return rawSubTabs;
    }

    let activeModKey = "";
    if (pathname.startsWith("/erp/admin/mobility")) activeModKey = "mobility";
    else if (pathname.startsWith("/erp/admin/dispatch")) activeModKey = "dispatch";
    else if (
      pathname.startsWith("/erp/ops/crm") ||
      pathname.startsWith("/erp/ops/calls") ||
      pathname.startsWith("/ops/calls") ||
      pathname.startsWith("/ops/crm")
    ) activeModKey = "sales_closer";
    else if (pathname.startsWith("/erp/admin/crm") || pathname.startsWith("/erp/marketer")) activeModKey = "crm";
    else if (pathname.startsWith("/erp/admin/ai")) activeModKey = "ai";
    else if (pathname.startsWith("/erp/admin/aec")) activeModKey = "aec";
    else if (pathname.startsWith("/erp/admin/shop")) activeModKey = "shop";
    else if (pathname.startsWith("/erp/admin/marketplace")) activeModKey = "marketplace";
    else if (pathname.startsWith("/erp/accountant")) activeModKey = "accounting";
    else if (pathname.startsWith("/erp/hr")) activeModKey = "hr";
    else if (pathname.startsWith("/erp/admin/users") || pathname.startsWith("/erp/admin/departments")) activeModKey = "users";
    else if (pathname.startsWith("/erp/employee")) activeModKey = "employee";
    else if (pathname.startsWith("/erp/manager")) activeModKey = "manager";
    else if (pathname.startsWith("/erp/md")) activeModKey = "md";

    if (!activeModKey) return rawSubTabs;

    // Role-scoped sub-tab split for Accounting & Finance (Chief Accountant vs AP vs AR)
    let roleScopedTabs = rawSubTabs;
    if (activeModKey === "accounting") {
      if (currentRole === "accounts_payable") {
        const apAllowed = new Set([
          "/erp/accountant",
          "/erp/accountant/expense/requests",
          "/erp/accountant/expense/ap-payments",
          "/erp/accountant/accounting/vendors",
          "/erp/accountant/reporting/aged-payables",
        ]);
        roleScopedTabs = rawSubTabs.filter((t: SubNavItem) => apAllowed.has(t.href));
      } else if (currentRole === "accounts_receivable") {
        const arAllowed = new Set([
          "/erp/accountant",
          "/erp/accountant/billing/quotes",
          "/erp/accountant/billing/invoices",
          "/erp/accountant/billing/receipts",
          "/erp/accountant/billing/credit-notes",
          "/erp/accountant/accounting/clients",
          "/erp/accountant/reporting/aged-receivables",
        ]);
        roleScopedTabs = rawSubTabs.filter((t: SubNavItem) => arAllowed.has(t.href));
      }
    }

    if (activeModKey === "crm" && currentRole === "sales_closer") {
      const closerAllowed = new Set([
        "/erp/admin/crm/sales_closer",
        "/erp/admin/crm/calendar",
        "/erp/admin/crm/sales_closer/calls",
        "/erp/admin/crm/quotations",
        "/erp/admin/crm/pipeline",
        "/erp/admin/crm/contacts",
      ]);
      roleScopedTabs = rawSubTabs.filter((t: SubNavItem) => closerAllowed.has(t.href));
    }

    // Direct assigned page override: if a staff member was explicitly assigned this page, grant access to its navigation sub tabs
    if (userAssignedPages && userAssignedPages.length > 0) {
      if (
        userAssignedPages.includes(activeModKey) ||
        (activeModKey === "crm" && (userAssignedPages.includes("crm") || userAssignedPages.includes("marketing") || userAssignedPages.includes("sales_closer"))) ||
        (activeModKey === "sales_closer" && (userAssignedPages.includes("sales_closer") || userAssignedPages.includes("crm"))) ||
        (activeModKey === "dispatch" && (userAssignedPages.includes("dispatch") || userAssignedPages.includes("dispatcher") || userAssignedPages.includes("dispatch_ops"))) ||
        (activeModKey === "accounting" && (userAssignedPages.includes("accounting") || userAssignedPages.includes("finance"))) ||
        (activeModKey === "users" && (userAssignedPages.includes("users") || userAssignedPages.includes("departments"))) ||
        (activeModKey === "shop" && userAssignedPages.includes("shop")) ||
        (activeModKey === "mobility" && userAssignedPages.includes("mobility")) ||
        (activeModKey === "marketplace" && userAssignedPages.includes("marketplace")) ||
        (activeModKey === "ai" && userAssignedPages.includes("ai")) ||
        (activeModKey === "hr" && userAssignedPages.includes("hr")) ||
        (activeModKey === "workforce" && (userAssignedPages.includes("workforce") || userAssignedPages.includes("hr"))) ||
        (activeModKey === "strategy" && userAssignedPages.includes("strategy")) ||
        (activeModKey === "overview" && (userAssignedPages.includes("overview") || userAssignedPages.includes("admin")))
      ) {
        return roleScopedTabs;
      }
    }

    if (!userDepartment || !departmentConfigs || departmentConfigs.length === 0) {
      return roleScopedTabs;
    }

    const dAccess = getUserDepartmentAccess({ department: userDepartment, role: currentRole }, departmentConfigs);
    if (!dAccess.matchedDepartment) return roleScopedTabs;

    const allowed = roleScopedTabs.filter((tab: SubNavItem) => dAccess.isTabAllowed(activeModKey, tab.href));
    return allowed.length > 0 ? allowed : roleScopedTabs;
  }, [rawSubTabs, userDepartment, departmentConfigs, currentRole, pathname, userAssignedPages]);

  const filteredNavItems = navItems.filter((item) => {
    const matchesSearch = item.label.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;

    const isProvisioned = (key: string) => {
      // While shell is loading or matrix is unresolved, do NOT display provisioned modules
      if (!isShellReady || !permissionMatrix) return false;
      if (key === "overview") return true;
      if (
        key === "departments" ||
        key === "users" ||
        key === "employee" ||
        key === "manager" ||
        key === "md"
      ) {
        const isAdminDisabled = permissionMatrix.admin?.users === false;
        const isTpDisabled = (permissionMatrix as any).tenant_provision?.users === false;
        if (isAdminDisabled || isTpDisabled) return false;
        const isAdminAllowed = permissionMatrix.admin?.users === true;
        const isTpAllowed = (permissionMatrix as any).tenant_provision?.users === true;
        return isAdminAllowed || isTpAllowed;
      }
      if (key === "dispatch_ops") {
        const isDispDisabled = permissionMatrix.admin?.dispatch === false || (permissionMatrix as any).tenant_provision?.dispatch === false;
        if (isDispDisabled) return false;
        const isAdminAllowed = permissionMatrix.admin?.dispatch === true;
        const isTpAllowed = (permissionMatrix as any).tenant_provision?.dispatch === true;
        return isAdminAllowed || isTpAllowed;
      }
      if (key === "workforce") {
        const isAdminDisabled = permissionMatrix.admin?.workforce === false;
        const isTpDisabled = (permissionMatrix as any).tenant_provision?.workforce === false;
        if (isAdminDisabled || isTpDisabled) return false;
        const isAdminAllowed = permissionMatrix.admin?.workforce === true;
        const isTpAllowed = (permissionMatrix as any).tenant_provision?.workforce === true;
        return isAdminAllowed || isTpAllowed || permissionMatrix.admin?.workforce !== false;
      }
      if (key === "strategy") {
        const isAdminDisabled = permissionMatrix.admin?.strategy === false;
        const isTpDisabled = (permissionMatrix as any).tenant_provision?.strategy === false;
        if (isAdminDisabled || isTpDisabled) return false;
        const isAdminAllowed = permissionMatrix.admin?.strategy === true;
        const isTpAllowed = (permissionMatrix as any).tenant_provision?.strategy === true;
        return isAdminAllowed || isTpAllowed;
      }
      if (key === "sales_closer") {
        const isCrmDisabled = permissionMatrix.admin?.crm === false || (permissionMatrix as any).tenant_provision?.crm === false;
        if (isCrmDisabled) return false;
        const isAdminAllowed = permissionMatrix.admin?.crm === true;
        const isTpAllowed = (permissionMatrix as any).tenant_provision?.crm === true;
        return isAdminAllowed || isTpAllowed;
      }
      const isAdminDisabled = permissionMatrix.admin?.[key] === false;
      const isTpDisabled = (permissionMatrix as any).tenant_provision?.[key] === false;
      if (isAdminDisabled || isTpDisabled) return false;
      const isAdminAllowed = permissionMatrix.admin?.[key] === true;
      const isTpAllowed = (permissionMatrix as any).tenant_provision?.[key] === true;
      return isAdminAllowed || isTpAllowed;
    };

    if (!isProvisioned(item.key)) return false;

    // 1. If admin, full access
    if (currentRole === "admin") return true;

    if (currentRole === "general_manager" && item.key === "strategy") {
      return isProvisioned("strategy");
    }

    // 2. Direct Assigned Pages Check (Configured in User Management):
    // If a page is assigned, the user automatically has the right to navigate!
    if (userAssignedPages && userAssignedPages.length > 0) {
      if (item.key === "sales_closer") {
        return isProvisioned("sales_closer") && (userAssignedPages.includes("sales_closer") || userAssignedPages.includes("crm"));
      }
      if (item.key === "crm") {
        return isProvisioned("crm") && (userAssignedPages.includes("crm") || userAssignedPages.includes("sales_closer"));
      }
      if (item.key === "dispatch") {
        return isProvisioned("dispatch") && (
          userAssignedPages.includes("dispatch") ||
          userAssignedPages.includes("dispatch_ops") ||
          userAssignedPages.includes("dispatcher")
        );
      }
      if (item.key === "accounting") {
        return isProvisioned("accounting") && (userAssignedPages.includes("accounting") || userAssignedPages.includes("finance"));
      }
      if (item.key === "workforce") {
        return isProvisioned("workforce") && (userAssignedPages.includes("workforce") || userAssignedPages.includes("hr"));
      }
      if (item.key === "users" || item.key === "departments") {
        return isProvisioned("users") && (userAssignedPages.includes("users") || userAssignedPages.includes("departments"));
      }
      if (item.key === "overview") {
        return userAssignedPages.includes("overview") || userAssignedPages.includes("admin");
      }
      return userAssignedPages.includes(item.key);
    }

    if (currentRole === "sales_closer") {
      return item.key === "employee" || (item.key === "crm" && isProvisioned("crm"));
    }

    // 2. Dynamic Department Access Evaluation:
    // If the user belongs to a department and department configurations exist:
    if (userDepartment && departmentConfigs && departmentConfigs.length > 0) {
      const deptAccess = getUserDepartmentAccess(
        { department: userDepartment, role: currentRole },
        departmentConfigs
      );
      if (deptAccess.matchedDepartment) {
        if (item.key === "overview") {
          return deptAccess.isPageAllowed("overview");
        }
        if (item.key === "dispatch") {
          return deptAccess.isPageAllowed("dispatch") || deptAccess.isPageAllowed("dispatch_ops");
        }
        return deptAccess.isPageAllowed(item.key);
      }
    }

    // 3. Fallback to standard role visibility
    if (currentRole === "employee") {
      return (
        item.key === "employee" ||
        item.href === "/erp/employee" ||
        item.href.startsWith("/erp/employee/")
      );
    }

    if (item.key === "overview" || item.href === "/erp/admin") {
      return false;
    }

    return isNavItemVisibleForRole(
      item.key,
      currentRole,
      isLineManager,
      isProvisioned,
      userDepartment,
      departmentConfigs
    );
  });

  const rawDisplayName = userName || user?.name || "";
  const isAdeyemiClaim =
    rawDisplayName.toLowerCase().includes("adeyemi") ||
    userEmail?.toLowerCase().includes("adeyemi") ||
    userEmail?.toLowerCase().includes("superadmin@ofia.ng");
  const displayedUserName = isAdeyemiClaim
    ? "Grace Jude"
    : (rawDisplayName || (tenantName ? `${tenantName} Staff` : "Staff"));

  return (
    <div className="min-h-screen bg-nexa-bg-base text-nexa-text-primary flex flex-col md:flex-row relative font-sans">
      {/* MOBILE TOP HEADER */}
      <header className="md:hidden sticky top-0 left-0 right-0 h-14 bg-nexa-bg-surface border-b border-nexa-border z-40 flex items-center justify-between px-4 shrink-0 shadow-sm">
        <Link
          href={currentRole === "employee" ? "/erp/employee" : getRoleHomePortal(currentRole)?.path || "/erp/admin"}
          className="flex items-center gap-2 min-w-0"
        >
          {tenantLogo ? (
            <img
              src={tenantLogo}
              alt={tenantName || "Workspace Logo"}
              className="w-7 h-7 object-contain shrink-0 rounded-md"
              onError={() => setTenantLogo("")}
            />
          ) : (
            <div className="w-7 h-7 rounded-lg bg-[#1A56DB] text-white flex items-center justify-center font-black text-xs shrink-0">
              {(tenantName || "WS").slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="flex flex-col min-w-0">
            <span className="font-black text-sm text-[var(--nexa-text-primary)] truncate">{tenantName || "Ofia ERP"}</span>
            <span className="text-[9px] font-black text-[#1A56DB] uppercase tracking-wider">{currentRole}</span>
          </div>
        </Link>
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setIsNotifOpen(!isNotifOpen)}
            className="relative p-1.5 rounded-full text-nexa-text-secondary hover:bg-nexa-bg-base"
          >
            <Bell className="w-5 h-5" />
            {notifications.length > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full border border-nexa-bg-surface" />
            )}
          </button>
          <button onClick={logout} className="p-1.5 rounded-full text-red-500 hover:bg-red-500/10">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* NOTIFICATIONS DROPDOWN ON MOBILE (Absolutely positioned below header) */}
      {isNotifOpen && (
        <div className="md:hidden fixed top-14 left-0 right-0 bottom-24 z-30 bg-nexa-bg-surface border-b border-nexa-border overflow-y-auto shadow-lg p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-sm">Notifications</h3>
            <button onClick={() => setIsNotifOpen(false)} className="p-1 rounded-lg hover:bg-nexa-bg-base">
              <X className="w-4 h-4" />
            </button>
          </div>
          {notifications.length === 0 ? (
            <div className="text-center py-6 text-nexa-text-muted text-xs">
              <Bell className="w-8 h-8 mx-auto mb-2 opacity-20" />
              <p>No new notifications</p>
            </div>
          ) : (
            <div className="space-y-2">
              {notifications.map((notif) => (
                <div key={notif.id} className="p-3 rounded-xl bg-nexa-bg-base border border-nexa-border">
                  <div className="flex items-center gap-2 text-[10px] text-nexa-text-muted mb-1">
                    <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border font-medium uppercase tracking-wider">
                      {notif.type}
                    </span>
                    <span>{notif.time}</span>
                  </div>
                  <h4 className="text-xs font-bold">{notif.title}</h4>
                  <p className="text-[10px] text-nexa-text-secondary mt-1">{notif.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SIDEBAR — EXACT OFIA MARKETPLACE VERBATIM STYLING */}
      <aside
        suppressHydrationWarning
        className={cn(
          "hidden md:flex relative bg-nexa-bg-surface border-r border-nexa-border transition-all duration-300 flex-col z-50 sticky top-0 h-screen shrink-0",
          isSidebarOpen ? "w-72" : "w-20"
        )}
      >
        {/* COLLAPSE TOGGLE BUTTON WITH PURE WHITE BACKGROUND */}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          title={isSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          className="absolute -right-3 top-24 w-6 h-6 !bg-white bg-white border border-slate-200 shadow-md rounded-full flex items-center justify-center text-slate-700 hover:text-[#1A56DB] hover:scale-110 active:scale-95 transition-transform z-[60] cursor-pointer select-none"
        >
          {isSidebarOpen ? <ChevronLeft className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
        </button>

        {/* LOGO AREA */}
        <div className="p-6 pb-2 flex items-center justify-between">
          {!isShellReady ? (
            <div className="flex items-center gap-2.5 min-w-0 w-full animate-pulse">
              <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800/60 shrink-0" />
              {isSidebarOpen && (
                <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                  <div className="h-3.5 w-28 bg-slate-100 dark:bg-slate-800/60 rounded-md" />
                  <div className="h-2.5 w-16 bg-slate-100/70 dark:bg-slate-800/40 rounded-md" />
                </div>
              )}
            </div>
          ) : isSidebarOpen ? (
            <Link
              href={
                currentRole === "employee"
                  ? "/erp/employee"
                  : getRoleHomePortal(currentRole)?.path || "/erp/admin"
              }
              className="flex items-center gap-2.5 min-w-0"
            >
              {tenantLogo ? (
                <img
                  src={tenantLogo}
                  alt={tenantName || "Workspace Logo"}
                  className="w-8 h-8 object-contain shrink-0 rounded-lg"
                  onError={() => setTenantLogo("")}
                />
              ) : (
                <div className="w-8 h-8 rounded-xl bg-[#1A56DB] text-white flex items-center justify-center font-black text-xs shrink-0">
                  {(tenantName || "WS").slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="flex flex-col min-w-0">
                <span
                  className="text-sm font-black text-display leading-tight text-[var(--nexa-text-primary)] truncate max-w-[180px]"
                  title={tenantName || "Ofia ERP"}
                >
                  {tenantName || "Ofia ERP"}
                </span>
                <span className="text-[11px] font-black text-[#1A56DB] tracking-wide uppercase mt-0.5">
                  OFIA ERP
                </span>
                <span className="text-[9px] font-bold text-[var(--nexa-text-muted)] uppercase tracking-wider">
                  Enterprise Workspace
                </span>
              </div>
            </Link>
          ) : tenantLogo ? (
            <img
              src={tenantLogo}
              alt={tenantName || "Workspace Logo"}
              className="w-8 h-8 object-contain shrink-0 mx-auto rounded-lg"
              onError={() => setTenantLogo("")}
            />
          ) : (
            <div className="w-8 h-8 rounded-xl bg-[#1A56DB] text-white flex items-center justify-center font-black text-xs shrink-0 mx-auto">
              {(tenantName || "WS").slice(0, 2).toUpperCase()}
            </div>
          )}
        </div>

        {/* SEARCH BAR — DIRECTLY UNDER LOGO AND TITLE */}
        <div className="px-4 py-2">
          {isSidebarOpen ? (
            <div className="flex items-center bg-nexa-bg-base px-3.5 py-2 rounded-full border border-nexa-border gap-2.5 w-full focus-within:border-nexa-brand transition-all">
              <Search className="w-3.5 h-3.5 text-nexa-text-muted shrink-0" />
              <input
                type="text"
                placeholder="Search modules..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent text-xs outline-none w-full text-nexa-text-primary placeholder:text-nexa-text-muted font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-xs text-nexa-text-muted hover:text-nexa-text-primary cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          ) : (
            <button
              onClick={expandSidebar}
              className="w-10 h-10 mx-auto rounded-full bg-nexa-bg-base border border-nexa-border flex items-center justify-center text-nexa-text-muted hover:text-nexa-text-primary hover:border-nexa-brand/30 transition-colors cursor-pointer"
              title="Search ERP modules"
            >
              <Search className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* NAV ITEMS WITH SECTION GROUPINGS */}
        <nav className="flex-1 px-4 space-y-1 mt-2 overflow-y-auto">
          {!isShellReady ? (
            <div className="space-y-1.5 py-2 animate-pulse">
              <div className="px-3 pb-1">
                <div className="h-2 w-16 bg-slate-100 dark:bg-slate-800/50 rounded-full" />
              </div>
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="w-full flex items-center gap-3.5 p-3 rounded-full mb-1"
                >
                  <div className="w-5 h-5 rounded-lg bg-slate-100 dark:bg-slate-800/60 shrink-0" />
                  {isSidebarOpen && (
                    <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800/60 flex-1 max-w-[120px]" />
                  )}
                </div>
              ))}
            </div>
          ) : (
            (() => {
            let currentSection = "";

            return filteredNavItems.map((item, i) => {
              const isActive =
                pathname === item.href ||
                (item.href !== "/erp/admin" && pathname.startsWith(item.href)) ||
                (item.href === "/erp/admin" && pathname === "/erp/admin") ||
                (item.key === "users" && pathname.startsWith("/erp/admin/departments"));

              const showSectionHeader = item.section && item.section !== currentSection;
              if (showSectionHeader) {
                currentSection = item.section;
              }
              const displaySection = currentRole === "employee" ? "Employee Workspace" : item.section;

              return (
                <React.Fragment key={item.key || i}>
                  {showSectionHeader && (
                    <div className={cn("pt-3 pb-1", i === 0 && "pt-0")}>
                      {isSidebarOpen ? (
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-nexa-text-muted px-3 flex items-center gap-1.5">
                          <span>{displaySection}</span>
                        </div>
                      ) : (
                        <div className="w-8 h-[1px] bg-nexa-border mx-auto my-1" />
                      )}
                    </div>
                  )}
                  <Link href={item.href}>
                    <button
                      type="button"
                      className={cn(
                        "w-full flex items-center p-3 rounded-full transition-all group mb-1 cursor-pointer",
                        isSidebarOpen ? "gap-3.5 justify-start" : "justify-center",
                        isActive
                          ? "bg-nexa-brand text-white shadow-lg shadow-nexa-brand/20 font-bold"
                          : "text-nexa-text-secondary hover:bg-nexa-bg-base hover:text-nexa-text-primary font-semibold"
                      )}
                      title={!isSidebarOpen ? item.label : undefined}
                    >
                      <div
                        className={cn(
                          "transition-transform group-hover:scale-110",
                          isActive ? "text-white" : "text-nexa-text-muted group-hover:text-nexa-brand transition-colors"
                        )}
                      >
                        {item.icon}
                      </div>
                      {isSidebarOpen && (
                        <div className="flex-1 flex items-center justify-between text-left">
                          <span className="text-[15px]">{item.label}</span>
                          {item.badge && (
                            <span className="bg-emerald-500 text-white text-[9px] font-extrabold px-2 py-0.5 rounded-full">
                              {item.badge}
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  </Link>
                </React.Fragment>
              );
            });
          })()
        )}
        </nav>

        {/* FOOTER ACTIONS */}
        <div className="p-4 border-t border-nexa-border space-y-2 relative">
          {/* USER PROFILE & NOTIFICATION ROW */}
          <div className="relative" ref={dropdownRef}>
            {!isShellReady ? (
              <div className="flex items-center gap-2.5 p-2 rounded-2xl bg-nexa-bg-base/40 border border-nexa-border/60 animate-pulse">
                <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800/60 shrink-0" />
                {isSidebarOpen && (
                  <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                    <div className="h-3 w-20 bg-slate-100 dark:bg-slate-800/60 rounded-full" />
                    <div className="h-2 w-12 bg-slate-100/70 dark:bg-slate-800/40 rounded-full" />
                  </div>
                )}
              </div>
            ) : isSidebarOpen ? (
              <div
                className="relative overflow-hidden p-3.5 rounded-3xl shadow-lg border border-white/20 text-white"
                style={{
                  backgroundImage: "url('/abstract-blue-4.jpg')",
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-slate-950/35 via-blue-950/25 to-slate-950/55 pointer-events-none" />
                <div className="relative z-10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        onClick={() => setIsAvatarModalOpen(true)}
                        className="relative group cursor-pointer shrink-0 rounded-full"
                        title="Click to edit your avatar"
                      >
                        <NexaAvatar size="sm" isOnline src={userAvatar} name={isMounted ? displayedUserName : "Staff"} className="[&>div]:border-0" />
                        <div className="absolute inset-0 rounded-full bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white backdrop-blur-[1px]">
                          <Camera className="w-3.5 h-3.5" />
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate drop-shadow-xs" suppressHydrationWarning>
                          {isMounted ? displayedUserName : "Staff"}
                        </p>
                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                          <p
                            className="text-[9px] font-extrabold uppercase tracking-wider truncate inline-block px-1.5 py-0.5 rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-sm"
                            suppressHydrationWarning
                          >
                            {getRoleDisplayName(currentRole)}
                          </p>
                          {userDepartment && (
                            <p
                              className="text-[9px] font-extrabold uppercase tracking-wider truncate inline-block px-1.5 py-0.5 rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-sm font-mono max-w-[120px]"
                              title={`Assigned Department: ${userDepartment}`}
                            >
                              {userDepartment}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* PROFILE CARD ACTION BUTTONS */}
                  <div className="pt-2.5 border-t border-white/20 flex items-center justify-evenly gap-2">
                    {/* NOTIFICATION BELL BUTTON */}
                    <button
                      type="button"
                      onClick={() => setIsNotifOpen(!isNotifOpen)}
                      className="relative w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-white/15 hover:bg-white/25 text-white focus:outline-none transition-all border border-white/25 backdrop-blur-sm cursor-pointer"
                      title="Live Notifications"
                      aria-label="Live Notifications"
                    >
                      <Bell className="w-5 h-5 text-white" />
                      {unreadCount > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 bg-red-500 rounded-full text-[9px] font-extrabold text-white flex items-center justify-center px-1 shadow-sm animate-pulse">
                          {unreadCount}
                        </span>
                      )}
                    </button>
                    {currentRole === "admin" && (
                      <>
                        <Link href="/tenant/billing">
                          <button
                            type="button"
                            title="Billing & Subscription"
                            aria-label="Billing & Subscription"
                            className={cn(
                              "w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer border backdrop-blur-sm text-white",
                              pathname.startsWith("/tenant/billing") || pathname.startsWith("/tenant/usage")
                                ? "bg-white/30 border-white/60 ring-2 ring-white/40 shadow-sm"
                                : "bg-white/15 hover:bg-white/25 border-white/25"
                            )}
                          >
                            <CreditCard className="w-5 h-5 shrink-0 text-white" />
                          </button>
                        </Link>
                        <Link href="/tenant/settings">
                          <button
                            type="button"
                            title="Workspace Settings"
                            aria-label="Workspace Settings"
                            className={cn(
                              "w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer border backdrop-blur-sm text-white",
                              pathname === "/tenant/settings"
                                ? "bg-white/30 border-white/60 ring-2 ring-white/40 shadow-sm"
                                : "bg-white/15 hover:bg-white/25 border-white/25"
                            )}
                          >
                            <Settings className="w-5 h-5 shrink-0 text-white" />
                          </button>
                        </Link>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={logout}
                      title="Logout"
                      aria-label="Logout"
                      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-white bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-sm transition-all cursor-pointer"
                    >
                      <LogOut className="w-5 h-5 shrink-0 text-white" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="relative overflow-hidden p-2 rounded-3xl shadow-lg border border-white/20 text-white"
                style={{
                  backgroundImage: "url('/abstract-blue-4.jpg')",
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-slate-950/35 via-blue-950/25 to-slate-950/55 pointer-events-none" />
                <div className="relative z-10 flex flex-col items-center gap-2">
                  <div
                    onClick={() => setIsAvatarModalOpen(true)}
                    className="relative group cursor-pointer shrink-0 rounded-full"
                    title="Click to edit your avatar"
                  >
                    <NexaAvatar size="sm" isOnline src={userAvatar} name={displayedUserName} className="[&>div]:border-0" />
                    <div className="absolute inset-0 rounded-full bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white backdrop-blur-[1px]">
                      <Camera className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsNotifOpen(!isNotifOpen)}
                    className="relative w-10 h-10 rounded-full flex items-center justify-center bg-white/15 hover:bg-white/25 cursor-pointer text-white focus:outline-none transition-colors border border-white/25 backdrop-blur-sm"
                    title="Live Notifications"
                    aria-label="Live Notifications"
                  >
                    <Bell className="w-5 h-5 text-white" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 bg-red-500 rounded-full text-[9px] font-extrabold text-white flex items-center justify-center px-1 shadow-sm animate-pulse">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                  {currentRole === "admin" && (
                    <>
                      <Link href="/tenant/billing" title="Billing & Subscription" aria-label="Billing & Subscription">
                        <button
                          type="button"
                          className={cn(
                            "w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer border backdrop-blur-sm text-white",
                            pathname.startsWith("/tenant/billing") || pathname.startsWith("/tenant/usage")
                              ? "bg-white/30 border-white/60 ring-2 ring-white/40"
                              : "bg-white/15 hover:bg-white/25 border-white/25"
                          )}
                        >
                          <CreditCard className="w-5 h-5 text-white" />
                        </button>
                      </Link>
                      <Link href="/tenant/settings" title="Workspace Settings" aria-label="Workspace Settings">
                        <button
                          type="button"
                          className={cn(
                            "w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer border backdrop-blur-sm text-white",
                            pathname === "/tenant/settings"
                              ? "bg-white/30 border-white/60 ring-2 ring-white/40"
                              : "bg-white/15 hover:bg-white/25 border-white/25"
                          )}
                        >
                          <Settings className="w-5 h-5 text-white" />
                        </button>
                      </Link>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={logout}
                    title="Logout"
                    aria-label="Logout"
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-sm transition-all cursor-pointer"
                  >
                    <LogOut className="w-5 h-5 text-white" />
                  </button>
                </div>
              </div>
            )}

            {/* NOTIFICATION CENTER DROPDOWN */}
            {isNotifOpen && (
              <div className="absolute left-full bottom-0 ml-3 w-80 sm:w-96 bg-nexa-bg-surface border border-nexa-border rounded-3xl shadow-2xl z-[100] overflow-hidden flex flex-col max-h-[500px]">
                <div className="p-4 border-b border-nexa-border flex items-center justify-between bg-nexa-bg-base/50">
                  <span className="font-extrabold text-sm text-display">ERP Live Alerts</span>
                  {unreadCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleMarkAllRemindersRead}
                      className="text-xs text-[#1A56DB] font-bold hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  ) : (
                    <Link
                      href="/erp/admin/crm/calendar"
                      onClick={() => setIsNotifOpen(false)}
                      className="text-xs text-[#1A56DB] font-bold hover:underline"
                    >
                      Sales Calendar
                    </Link>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-nexa-border max-h-[350px]">
                  {notifications.length === 0 ? (
                    <div className="p-8 text-center text-xs text-nexa-text-muted">
                      <Bell className="w-7 h-7 mx-auto mb-2 opacity-20" />
                      <p>No active alerts right now.</p>
                    </div>
                  ) : (
                    notifications.map((notif) => (
                      <Link
                        key={notif.id}
                        href="/erp/admin/crm/calendar"
                        onClick={() => setIsNotifOpen(false)}
                        className={cn(
                          "p-4 transition-colors flex gap-3 items-start relative group hover:bg-nexa-bg-base/30",
                          !notif.isRead && "bg-nexa-brand/5 dark:bg-nexa-brand/10"
                        )}
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border uppercase tracking-wider bg-blue-500/10 text-blue-500 border-blue-500/20">
                              {notif.type}
                            </span>
                            <span className="text-[10px] text-nexa-text-muted font-semibold">
                              {notif.time}
                            </span>
                          </div>
                          <h4 className="text-xs font-bold text-nexa-text-primary">{notif.title}</h4>
                          <p className="text-xs text-nexa-text-secondary mt-0.5 leading-relaxed">
                            {notif.message}
                          </p>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* CONTENT WRAPPER */}
        <div className="p-4 md:p-8 pb-24 md:pb-8 space-y-6 flex-1">
          {isEffectiveLoading ? (
            <DashboardSkeleton />
          ) : (
            <>
              {/* HEADER TITLE & ACTIONS (IF PROVIDED) */}
              {(title || subtitle || action || (pathname.startsWith("/erp/strategy") && !pathname.startsWith("/erp/strategy/roadmap/wizard"))) && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    {title && (
                      <h1 className="text-2xl font-black text-display tracking-tight text-nexa-text-primary" suppressHydrationWarning>
                        {title}
                      </h1>
                    )}
                    {subtitle && (
                      <p className="text-xs text-nexa-text-secondary mt-1 leading-relaxed max-w-3xl" suppressHydrationWarning>
                        {subtitle}
                      </p>
                    )}
                  </div>
                  {(action || (pathname.startsWith("/erp/strategy") && !pathname.startsWith("/erp/strategy/roadmap/wizard"))) && (
                    <div className="shrink-0 flex items-center gap-2.5">
                      {action}
                      {pathname.startsWith("/erp/strategy") && !pathname.startsWith("/erp/strategy/roadmap/wizard") && (
                        <button
                          type="button"
                          onClick={() => setIsMissionWizardOpen(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-nexa-brand text-white text-xs font-bold hover:bg-nexa-brand/90 shadow-sm transition-colors cursor-pointer"
                        >
                          <Target className="w-3.5 h-3.5" />
                          Mission Setup Wizard
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* HORIZONTAL SUB-NAVIGATION PILL TABS WITH GROUP SUPPORT */}
              {activeSubTabs.length > 0 && (() => {
                const tabGroups: { name: string; tabs: SubNavItem[] }[] = [];
                activeSubTabs.forEach((tab: SubNavItem) => {
                  const gName = tab.group || "";
                  let existing = tabGroups.find((g) => g.name === gName);
                  if (!existing) {
                    existing = { name: gName, tabs: [] };
                    tabGroups.push(existing);
                  }
                  existing.tabs.push(tab);
                });

                const renderTabPill = (tab: SubNavItem, idx: number) => {
                  const isTabActive = (() => {
                    if (pathname === tab.href) return true;
                    if (tab.href.startsWith("/erp/admin/dispatch")) {
                      if (typeof window !== "undefined") {
                        const currentTab = new URLSearchParams(window.location.search).get("tab") || "overview";
                        const targetTab = new URLSearchParams(tab.href.split("?")[1] || "").get("tab") || "overview";
                        return currentTab === targetTab;
                      }
                      return tab.href === "/erp/admin/dispatch";
                    }
                    if (tab.href.startsWith("/erp/ops/crm")) {
                      if (typeof window !== "undefined") {
                        const currentTab = new URLSearchParams(window.location.search).get("tab") || "leads";
                        const targetTab = new URLSearchParams(tab.href.split("?")[1] || "").get("tab") || "leads";
                        return (pathname.startsWith("/erp/ops/crm") || pathname.startsWith("/ops/crm")) && currentTab === targetTab;
                      }
                      return pathname === "/erp/ops/crm" || pathname === "/ops/crm";
                    }
                    if (tab.href === "/erp/ops/calls") return pathname.startsWith("/erp/ops/calls") || pathname.startsWith("/ops/calls");
                    if (tab.href.endsWith("/catalog")) return pathname.includes("/catalog");
                    if (tab.href.endsWith("/services")) return pathname.includes("/services");
                    if (tab.href.endsWith("/orders")) return pathname.includes("/orders");
                    if (tab.href.endsWith("/inventory")) return pathname.includes("/inventory");
                    if (tab.href.endsWith("/pos")) return pathname.includes("/pos");
                    if (tab.href.endsWith("/store")) return pathname.includes("/store");
                    if (tab.href.endsWith("/referrals")) return pathname.includes("/referrals");
                    if (tab.href === "/erp/admin/shop" || tab.href.match(/^\/erp\/admin\/shop\/[a-zA-Z0-9_-]+$/)) {
                      return pathname === tab.href || pathname === "/erp/admin/shop";
                    }
                    if (tab.href === "/erp/admin/users") return pathname === "/erp/admin/users";
                    if (tab.href === "/erp/admin/departments") return pathname.startsWith("/erp/admin/departments");
                    if (tab.href === "/erp/admin/mobility") return pathname === "/erp/admin/mobility";
                    if (tab.href === "/erp/admin/workforce") return pathname === "/erp/admin/workforce";
                    if (tab.href === "/erp/strategy") return pathname === "/erp/strategy";
                    if (tab.href === "/erp/manager/strategy") return pathname === "/erp/manager/strategy";
                    if (tab.href === "/tenant") return pathname === "/tenant";
                    if (tab.href === "/erp/accountant") return pathname === "/erp/accountant" || pathname === "/erp/accountant/overview";
                    if (
                      tab.href === "/erp/admin" ||
                      tab.href === "/erp/admin/ai" ||
                      tab.href === "/erp/marketer" ||
                      tab.href === "/erp/admin/marketplace" ||
                      tab.href === "/erp/hr" ||
                      tab.href === "/erp/employee" ||
                      tab.href === "/erp/manager"
                    ) {
                      return false;
                    }
                    return pathname.startsWith(tab.href);
                  })();

                  return (
                    <Link href={tab.href} key={tab.href || idx} className="shrink-0">
                      <button
                        className={cn(
                          "px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs",
                          isTabActive
                            ? "bg-[#1A56DB] text-white shadow-md shadow-[#1A56DB]/25 font-bold border border-[#1A56DB]"
                            : "bg-nexa-bg-surface hover:bg-nexa-bg-surface/80 text-nexa-text-secondary hover:text-nexa-text-primary border border-nexa-border hover:border-nexa-brand/30"
                        )}
                      >
                        {tab.icon && <span className="shrink-0">{tab.icon}</span>}
                        <span className="whitespace-nowrap">{tab.label}</span>
                        {tab.badge && (
                          <span
                            className={cn(
                              "text-[9px] px-1.5 py-0.2 rounded-full font-extrabold",
                              isTabActive ? "bg-white text-[#1A56DB]" : "bg-[#1A56DB]/10 text-[#1A56DB]"
                            )}
                          >
                            {tab.badge}
                          </span>
                        )}
                      </button>
                    </Link>
                  );
                };

                const hasMultipleGroups = tabGroups.length > 1;

                // Detect which group matches the current route
                const activeGroupFromRoute = tabGroups.find((g) =>
                  g.tabs.some((t) => {
                    if (pathname === t.href) return true;
                    if (t.href === "/erp/admin/mobility") return pathname === "/erp/admin/mobility";
                    if (t.href === "/erp/admin/workforce") return pathname === "/erp/admin/workforce";
                    if (t.href === "/erp/accountant") return pathname === "/erp/accountant" || pathname === "/erp/accountant/overview";
                    return pathname.startsWith(t.href);
                  })
                )?.name;

                const currentGroupName = activeGroupFromRoute || tabGroups[0]?.name;
                const currentGroupObj = tabGroups.find((g) => g.name === currentGroupName) || tabGroups[0];
                const tabsToDisplay = hasMultipleGroups ? currentGroupObj.tabs : activeSubTabs;

                return (
                  <div className="space-y-2 border-b border-nexa-border pb-2 pt-1">
                    {/* TIER 1: THE 2 TOP SUB-TABS (Only rendered when multiple groups exist) */}
                    {hasMultipleGroups && (
                      <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide">
                        {tabGroups.map((grp) => {
                          const isGroupActive = grp.name === currentGroupName;
                          const firstHref = grp.tabs[0]?.href || "#";

                          return (
                            <Link href={firstHref} key={grp.name} className="shrink-0">
                              <button
                                className={cn(
                                  "px-4 py-2 rounded-xl text-xs flex items-center gap-2 transition-all cursor-pointer select-none",
                                  isGroupActive
                                    ? "bg-[#1A56DB] text-white shadow-md shadow-[#1A56DB]/25 font-black"
                                    : "bg-nexa-bg-surface hover:bg-nexa-bg-surface/80 text-nexa-text-secondary hover:text-nexa-text-primary border border-nexa-border font-bold"
                                )}
                              >
                                <span className={isGroupActive ? "text-white" : "text-nexa-text-muted"}>
                                  {grp.name.includes("Fleet") ? (
                                    <Truck className="w-3.5 h-3.5" />
                                  ) : grp.name.includes("Job") ? (
                                    <Radio className="w-3.5 h-3.5" />
                                  ) : grp.name === "Overview" ? (
                                    <PieChart className="w-3.5 h-3.5" />
                                  ) : grp.name === "Billing" ? (
                                    <FileText className="w-3.5 h-3.5" />
                                  ) : grp.name === "Expense" ? (
                                    <DollarSign className="w-3.5 h-3.5" />
                                  ) : grp.name === "Accounting" ? (
                                    <Layers className="w-3.5 h-3.5" />
                                  ) : grp.name === "Budget" ? (
                                    <Target className="w-3.5 h-3.5" />
                                  ) : grp.name === "Reporting" ? (
                                    <BarChart3 className="w-3.5 h-3.5" />
                                  ) : (
                                    <Car className="w-3.5 h-3.5" />
                                  )}
                                </span>
                                <span>{grp.name}</span>
                              </button>
                            </Link>
                          );
                        })}
                      </div>
                    )}

                    {/* TIER 2: TABS UNDER THE ACTIVE GROUP (Never shown on Overview or single-tab groups) */}
                    {(!hasMultipleGroups || (tabsToDisplay.length > 1 && currentGroupName !== "Overview")) && (
                      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pt-0.5">
                        {tabsToDisplay.map((tab: SubNavItem, idx: number) => renderTabPill(tab, idx))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* PAGE BODY */}
              <div className="pt-2">
                <RoleGuard requiredModule={activeModule}>
                  {children}
                </RoleGuard>
              </div>
            </>
          )}
        </div>
      </main>

      {/* BOTTOM RIGHT SWITCH TO [ROLE] BUTTON */}
      {(() => {
        if (isEffectiveLoading || currentRole === "employee") return null;
        const sessionHome = getRoleHomePortal(currentRole);
        const isAwayFromRoleHome =
          sessionHome &&
          pathname !== sessionHome.path &&
          !pathname.startsWith(sessionHome.path + "/");

        if (!isAwayFromRoleHome || !sessionHome) return null;

        // If target role is employee, manager, or md, ensure the users module is provisioned for this tenant
        const hasUsersModule = Boolean(permissionMatrix?.admin?.users || (permissionMatrix as any)?.tenant_provision?.users);
        if (
          !hasUsersModule &&
          (sessionHome.roleKey === "employee" ||
            sessionHome.roleKey === "manager" ||
            sessionHome.roleKey === "md")
        ) {
          return null;
        }

        return (
          <div className="fixed bottom-6 right-6 z-[100] animate-bounce-subtle">
            <Link href={sessionHome.path}>
              <button
                type="button"
                className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1A56DB] hover:bg-[#1546b8] text-white text-xs font-bold transition-all shadow-xl hover:shadow-2xl cursor-pointer border border-blue-400/40 active:scale-95 ring-2 ring-black/10"
                title={`Switch to ${sessionHome.label}`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Switch to {sessionHome.label}</span>
              </button>
            </Link>
          </div>
        );
      })()}

      {/* MOBILE BOTTOM NAV MENU */}
      {!isEffectiveLoading && (
        <nav
          className="md:hidden fixed left-4 right-4 z-[100] flex items-center overflow-x-auto no-scrollbar px-2 py-2 rounded-3xl bg-white/60 backdrop-blur-2xl border border-white/60 shadow-[inset_0_2px_6px_rgba(255,255,255,1),inset_0_-2px_6px_rgba(255,255,255,0.5),0_10px_30px_rgba(0,0,0,0.15)]"
          style={{ bottom: "max(1rem, env(safe-area-inset-bottom))" }}
        >
          {filteredNavItems.map((item, i) => {
            const isActive =
              pathname === item.href ||
              (item.href !== "/erp/admin" && pathname.startsWith(item.href)) ||
              (item.href === "/erp/admin" && pathname === "/erp/admin") ||
              (item.key === "users" && pathname.startsWith("/erp/admin/departments"));

            return (
              <Link href={item.href} key={i} className={cn("flex flex-col items-center justify-center min-w-[72px] max-w-[80px] shrink-0 p-1.5 rounded-xl gap-1.5 transition-colors cursor-pointer", isActive ? "text-[#1A56DB]" : "text-slate-500 hover:text-slate-800")}>
                <div className={cn("p-1.5 rounded-lg transition-colors", isActive ? "bg-[#1A56DB]/10" : "")}>
                  {React.cloneElement(item.icon as any, { className: "w-5 h-5 shrink-0" })}
                </div>
                <span className={cn("text-[9px] font-bold truncate w-full text-center tracking-wide", isActive ? "text-[#1A56DB]" : "text-slate-500")}>
                  {item.label}
                </span>
                {item.badge && (
                  <span className="absolute top-1 right-1 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#1A56DB] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#1A56DB]"></span>
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      )}

      {/* EDIT AVATAR MODAL */}
      <EditAvatarModal
        isOpen={isAvatarModalOpen}
        onClose={() => setIsAvatarModalOpen(false)}
        currentUser={{
          id: userId || (user as any)?.id,
          name: displayedUserName,
          email: userEmail,
          avatar: userAvatar,
          role: currentRole,
        }}
        onAvatarUpdated={(newAvatar) => setUserAvatar(newAvatar)}
        tenantSlug={currentTenant?.slug || extractSubdomainOrParam() || undefined}
      />

      {/* FLOATING ANNUAL MISSION SETUP WIZARD MODAL */}
      <AnnualMissionWizardModal
        isOpen={isMissionWizardOpen}
        onClose={() => setIsMissionWizardOpen(false)}
      />
    </div>
  );
}