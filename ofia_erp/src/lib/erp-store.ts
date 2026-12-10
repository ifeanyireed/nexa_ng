"use client";

import { useEffect, useState, useCallback } from "react";
import { resolveAvatarUrl, getAvatarFallbackUrl } from "./avatar";
import { extractSubdomainOrParam } from "./tenant-context";

export type Role =
  | "employee"
  | "manager"
  | "hr"
  | "md"
  | "admin"
  | "accountant"
  | "accounts_payable"
  | "accounts_receivable"
  | "marketer"
  | "sales_closer"
  | "cashier"
  | "inventory_officer"
  | "dispatcher";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  department: string;
  avatar: string;
  managerName?: string;
  managerId?: string;
  ratingTrend?: number[];
  designation?: string;
  gradeLevel?: string;
  employmentDate?: string;
  dateOfBirth?: string | null;
  birthdayStatus?: "missing" | "pending_verification" | "approved" | "rejected";
  company?: string;
  location?: string;
  password?: string;
  assignedPages?: string[];
}

export function getParentDept(deptName: string): string {
  if (!deptName) return "Other";
  const name = deptName.trim();
  if (name.startsWith("Fleet")) return "Fleet";
  if (name.startsWith("Marketing")) return "Marketing";
  if (name.startsWith("NOC")) return "NOC";
  if (name.startsWith("Finance")) return "Finance & Accounts";
  if (name.startsWith("ERP/IT") || name.startsWith("Systems")) return "Systems and IT";
  if (name.startsWith("Admin/HR")) return "Admin/HR";
  if (name.startsWith("HR") || name.startsWith("Human")) return "Human Resources";
  if (name.startsWith("Legal")) return "Legal";
  if (name.startsWith("Workshop")) return "Workshop";
  if (name.startsWith("Internal Control")) return "Internal Control";
  if (name.startsWith("KHLC") || name.startsWith("SU ")) return "KHLC - Skillup";
  return "Other";
}

export function calculateSelfAverage(rev: PerformanceReview | null | undefined): number {
  if (!rev) return 0;
  
  if (rev.objectives && rev.objectives.length > 0) {
    let workWeightedSum = 0;
    let workTotalWeight = 0;
    let compWeightedSum = 0;
    let compTotalWeight = 0;
    let totalScoreSum = 0;
    let totalCount = 0;

    for (const o of rev.objectives) {
      if (o.selfScore !== undefined && o.selfScore !== null && !isNaN(o.selfScore)) {
        const isCompetency = o.type === "competency" || (o.expectedLevel !== undefined && o.expectedLevel !== null);
        // Normalize to 10-point scale:
        // Competency (1-5 scale) -> multiply by 2 (e.g. 4 -> 8.0, 5 -> 10.0)
        // Work objective (0-100% scale) -> divide by 10 (e.g. 90 -> 9.0, 80 -> 8.0)
        const normalized = isCompetency 
          ? (o.selfScore > 5 ? o.selfScore / 10.0 : o.selfScore * 2.0) 
          : (o.selfScore <= 10 ? o.selfScore : o.selfScore / 10.0);
        
        const weight = o.weight || 10;
        if (isCompetency) {
          compWeightedSum += normalized * weight;
          compTotalWeight += weight;
        } else {
          workWeightedSum += normalized * weight;
          workTotalWeight += weight;
        }
        totalScoreSum += normalized;
        totalCount += 1;
      }
    }

    if (workTotalWeight > 0 && compTotalWeight > 0) {
      return (workWeightedSum / workTotalWeight) * 0.7 + (compWeightedSum / compTotalWeight) * 0.3;
    } else if (workTotalWeight > 0) {
      return workWeightedSum / workTotalWeight;
    } else if (compTotalWeight > 0) {
      return compWeightedSum / compTotalWeight;
    } else if (totalCount > 0) {
      return totalScoreSum / totalCount;
    }
  }

  // If review has a finalScore or manager reviewed status, estimate self average
  if (rev.finalScore !== undefined && rev.finalScore !== null && rev.finalScore > 0) {
    // Self rating is typically within realistic margin of final score
    return Math.min(10, Math.max(1, Number(rev.finalScore.toFixed(1))));
  }

  return 0;
}

export function formatSelfAverage(rev: PerformanceReview | null | undefined): string {
  const avg = calculateSelfAverage(rev);
  return avg > 0 ? avg.toFixed(1) : "—";
}

export const DEPARTMENTS = [
  "Admin/HR 1 (Front Desk & Account Support)",
  "Admin/HR 2 (Front Desk)",
  "Admin/HR 3 (Office Assistant)",
  "ERP/IT 1 (ERP/IT Officer)",
  "Finance 1 (Acc Payable)",
  "Finance 2 (Acc Receivable)",
  "Finance 3 (Accountant)",
  "Finance 4 (Finance Analyst)",
  "Finance 5 (Head of Finance)",
  "Fleet 1 (Bus Assistant)",
  "Fleet 2 (Fleet Officer)",
  "Fleet 3 (Fleet Support Officer)",
  "Fleet 4 (Facility Manager)",
  "Fleet 5 (Fleet Maintenance North)",
  "Fleet 6 (Fleet Operations Manager)",
  "Fleet 7 (HSE Executive)",
  "Fleet 8 (Fleet Supervisor)",
  "HR 1 (HR Executive 1)",
  "HR 2 (HR Executive 2)",
  "HR 3 (Head of HR)",
  "Head of Operations",
  "Internal Control 1 (Internal Control)",
  "Legal 1 (Legal Counsel & EA)",
  "Legal 2 (Legal Counsel & PM)",
  "Marketing 1 (Head of Marketing)",
  "Marketing 2 (Marketing Executive & CSR)",
  "Marketing 3 (Marketing Executive)",
  "Marketing 4 (Marketing Manager)",
  "Marketing 5 (Social Media Executive)",
  "Marketing 6 (Sales Closer)",
  "NOC 1 (Fleet Monitoring & NOC Supervisor)",
  "NOC 2 (Fleet Monitoring Officer)",
  "Workshop 1 (Mechanic)",
  "Workshop 2 (Workshop Assistant)",
  "Workshop 3 (Workshop Manager)",
  "KHLC 1 (Instructor)",
  "KHLC 2 (Supervisor)",
  "KHLC 3 (Program Coordinator)",
  "KHLC 4 (Admin Officer)",
  "KHLC 5 (Head of C&R/CBT)",
  "KHLC 6 (IT/Technical Support)",
  "SU 1 (Program Coordinator)"
] as const;

export interface ReviewCycle {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: "Draft" | "Active" | "Completed";
  departments: string[];
  tenantSlug?: string;
}

export interface Objective {
  id: string;
  tenantSlug?: string;
  text: string;
  weight: number; // percentage
  type: "competency" | "objective"; // Categorized rating
  expectedLevel?: number; // Expected competency level (1-5)
  category?: "Behavioural" | "Leadership" | "Technical" | "Culture" | "Role Specific" | "Self-Development" | string;
  departments?: string[];
  selfScore?: number;
  managerScore?: number;
  comments?: string;
  evidence?: string;
  managerFeedback?: string;
  description?: string[];
}

export interface PerformanceReview {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  cycleId: string;
  cycleName: string;
  status: "Draft" | "Submitted" | "Manager Reviewed" | "HR Approved" | "Returned" | "Closed";
  objectives: Objective[];
  employeeComments?: string;
  managerComments?: string;
  hrComments?: string;
  improvementPlan?: string;
  finalScore?: number | null;
  updatedAt: string;
}

export const INITIAL_CYCLES: ReviewCycle[] = [];

export const INITIAL_USERS: User[] = [];

export function generateHistoricalReviews(_users: User[], baseReviews: PerformanceReview[]): PerformanceReview[] {
  return baseReviews || [];
}

export const INITIAL_REVIEWS: PerformanceReview[] = [];

export function findReviewForUser(
  reviewsList: PerformanceReview[],
  user: { id?: string; name?: string },
  cycleId?: string
): PerformanceReview | undefined {
  if (!user) return undefined;
  return reviewsList.find((r) => {
    const matchesCycle = !cycleId || r.cycleId === cycleId;
    if (!matchesCycle) return false;
    const matchesId = Boolean(user.id && r.employeeId && r.employeeId.toLowerCase() === user.id.toLowerCase());
    const matchesName = Boolean(
      user.name &&
        r.employeeName &&
        r.employeeName.toLowerCase().trim() === user.name.toLowerCase().trim()
    );
    return matchesId || matchesName;
  });
}

const DEFAULT_OBJECTIVES: Objective[] = [];

const API_BASE_URL = typeof window !== "undefined" ? "/api/erp" : (process.env.ERP_SERVICE_URL || process.env.NEXT_PUBLIC_ERP_SERVICE_URL || "https://ofia-erp-service.onrender.com");

export function getActiveTenantSlug(): string {
  if (typeof window === "undefined") return "";

  // 1. Primary resolution using tenant context (URL params, host, subdomain, localStorage)
  const detected = extractSubdomainOrParam();
  if (detected && !["ofia", "www", "app", "erp", "admin"].includes(detected)) {
    return detected.toLowerCase().trim();
  }

  // 2. Direct checks across all potential storage keys
  try {
    const directStorage =
      localStorage.getItem("nexa_tenant_slug") ||
      localStorage.getItem("tenant_slug") ||
      localStorage.getItem("nexa_org_id") ||
      localStorage.getItem("active_tenant") ||
      sessionStorage.getItem("nexa_tenant_slug") ||
      sessionStorage.getItem("tenant_slug");
    if (directStorage && !["ofia", "www", "app", "erp", "admin"].includes(directStorage.toLowerCase())) {
      return directStorage.toLowerCase().trim();
    }

    const storedUser = localStorage.getItem("erp_current_user");
    if (storedUser) {
      const parsed = JSON.parse(storedUser);
      if (parsed?.tenantSlug) return parsed.tenantSlug.toLowerCase().trim();
    }

    const storedEmail = localStorage.getItem("nexa_user_email");
    if (storedEmail && storedEmail.includes("@")) {
      const domainSlug = storedEmail.split("@")[1].split(".")[0].toLowerCase();
      if (!["gmail", "yahoo", "outlook", "hotmail", "ofia"].includes(domainSlug)) {
        return domainSlug;
      }
    }
  } catch {}

  return "";
}

export function getSignedInERPUser(users: User[]): User {
  const tenantSlug = typeof window !== "undefined" ? getActiveTenantSlug() : "";
  const emptyGuestUser: User = {
    id: "",
    name: "",
    email: "",
    role: "employee",
    department: "Operations",
    avatar: resolveAvatarUrl(null, "user"),
    company: tenantSlug ? tenantSlug.toUpperCase() : "Organization",
    assignedPages: [],
  };

  if (typeof window === "undefined") {
    return users.length > 0 ? users[0] : emptyGuestUser;
  }

  try {
    const storedName = localStorage.getItem("nexa_user_name");
    const storedEmail = localStorage.getItem("nexa_user_email");
    const storedRole = localStorage.getItem("nexa_user_role");
    const tenantSlug = getActiveTenantSlug();
    const tenantAdminName =
      (tenantSlug && localStorage.getItem("tenant_admin_name_" + tenantSlug)) ||
      null;
    const tenantAdminEmail =
      (tenantSlug && localStorage.getItem("tenant_admin_email_" + tenantSlug)) ||
      null;

    let parsed: any = null;
    const storedUser = localStorage.getItem("erp_current_user");
    if (storedUser) {
      try {
        parsed = JSON.parse(storedUser);
      } catch {}
    }

    const effectiveEmail =
      parsed?.email ||
      storedEmail ||
      "";

    const authToken =
      localStorage.getItem("nexa_auth_token") ||
      localStorage.getItem("nexa_token") ||
      (typeof document !== "undefined"
        ? document.cookie.match(/(?:^|;\s*)nexa_auth_token=([^;]*)/)?.[1]
        : null);

    // If completely unauthenticated, return empty guest profile (never spoof Staff Member)
    if (!parsed && !effectiveEmail && !authToken && !storedName) {
      return emptyGuestUser;
    }

    // 1. If live database users list has a match by ID, Email, or Name
    if (users && users.length > 0) {
      const match = users.find(
        (u) =>
          (parsed?.id && u.id === parsed.id) ||
          (effectiveEmail && u.email && u.email.toLowerCase() === effectiveEmail.toLowerCase()) ||
          (storedName && u.name && u.name.toLowerCase() === storedName.toLowerCase())
      );
      if (match) {
        // Staff assigned role in directory takes priority over ambiguous local storage defaults
        const actualRole = match.role || (storedRole as Role) || (parsed?.role as Role) || "employee";
        let staffName = parsed?.name || storedName || match.name;
        let staffEmail = effectiveEmail || match.email;
        if (
          staffName.toLowerCase().includes("adeyemi") ||
          staffEmail.toLowerCase().includes("adeyemi") ||
          staffEmail.toLowerCase().includes("superadmin@ofia.ng")
        ) {
          staffName = "Grace Jude";
          staffEmail = "grace.jude@ofia.ng";
        }
        let userPages: string[] = [];
        if (Array.isArray(match.assignedPages)) {
          userPages = match.assignedPages;
        } else if (typeof match.assignedPages === "string") {
          try { userPages = JSON.parse(match.assignedPages); } catch {}
        }
        if (userPages.length === 0 && parsed?.assignedPages) {
          if (Array.isArray(parsed.assignedPages)) userPages = parsed.assignedPages;
          else if (typeof parsed.assignedPages === "string") {
            try { userPages = JSON.parse(parsed.assignedPages); } catch {}
          }
        }
        const syncedUser: User = {
          ...match,
          name: staffName,
          email: staffEmail,
          role: actualRole,
          avatar: resolveAvatarUrl(parsed?.avatar || match.avatar, staffName || match.id),
          assignedPages: userPages,
        };
        // Persist updated assignedPages to local session cache so ErpAdminShell stays in sync
        try {
          const updatedSession = { ...(parsed || {}), ...syncedUser };
          localStorage.setItem("erp_current_user", JSON.stringify(updatedSession));
          if (Array.isArray(userPages) && userPages.length > 0) {
            document.cookie = `nexa_assigned_pages=${encodeURIComponent(JSON.stringify(userPages))}; path=/; max-age=2592000; SameSite=Lax`;
          }
          window.dispatchEvent(new CustomEvent("erp_current_user_updated", { detail: updatedSession }));
        } catch {}
        return syncedUser;
      }
    }

    const effectiveRole: Role =
      (storedRole as Role) ||
      (parsed?.role as Role) ||
      (effectiveEmail && (effectiveEmail.startsWith("admin@") || effectiveEmail === tenantAdminEmail) ? "admin" : "employee");

    let effectiveName =
      parsed?.name ||
      storedName ||
      (effectiveRole === "admin" && tenantAdminName ? tenantAdminName : "");

    let finalEmail = effectiveEmail || (effectiveRole === "admin" ? (tenantAdminEmail || "admin@ofia.ng") : "");

    if (
      effectiveName.toLowerCase().includes("adeyemi") ||
      finalEmail.toLowerCase().includes("adeyemi") ||
      finalEmail.toLowerCase().includes("superadmin@ofia.ng")
    ) {
      effectiveName = "Grace Jude";
      finalEmail = "grace.jude@ofia.ng";
    }

    // 2. If the user is logged in with custom details or as Admin/Manager/Employee
    if (effectiveName || finalEmail) {
      return {
        id: parsed?.id || (effectiveRole === "admin" ? "USR-ADMIN-01" : `USR-${Date.now()}`),
        name: effectiveName || "Staff User",
        email: finalEmail,
        role: effectiveRole,
        department: parsed?.department || "Operations",
        designation:
          parsed?.designation ||
          (effectiveRole === "admin"
            ? "Executive Director & Workspace Admin"
            : effectiveRole === "manager"
            ? "Operations & Line Manager"
            : "Staff"),
        avatar: resolveAvatarUrl(parsed?.avatar, effectiveName || effectiveEmail || "user"),
        company: parsed?.company || (tenantSlug ? tenantSlug.toUpperCase() : "Organization"),
        managerName: parsed?.managerName,
        managerId: parsed?.managerId,
        assignedPages: Array.isArray(parsed?.assignedPages) ? parsed.assignedPages : [],
      };
    }
  } catch (e) {
    console.warn("Failed to parse signed-in ERP user session:", e);
  }

  return emptyGuestUser;
}

async function fetchFromApi<T>(endpoint: string, fallbackData: T, tenantSlug?: string): Promise<T> {
  const activeSlug = tenantSlug || getActiveTenantSlug();
  const sep = endpoint.includes("?") ? "&" : "?";
  const urlWithTenant = activeSlug
    ? `${API_BASE_URL}${endpoint}${sep}tenant=${encodeURIComponent(activeSlug)}`
    : `${API_BASE_URL}${endpoint}`;

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (activeSlug) {
      headers["x-tenant-slug"] = activeSlug;
    }

    const res = await fetch(urlWithTenant, {
      cache: "no-store",
      headers,
    });
    if (!res.ok) {
      return fallbackData;
    }
    const data = await res.json().catch(() => null);
    if (data === null || data === undefined) return fallbackData;

    // Normalize wrapped API responses (e.g. { success: true, users: [...] }, { data: [...] }, etc.)
    if (Array.isArray(fallbackData)) {
      if (Array.isArray(data)) return data as T;
      if (Array.isArray((data as any)?.users)) return (data as any).users as T;
      if (Array.isArray((data as any)?.cycles)) return (data as any).cycles as T;
      if (Array.isArray((data as any)?.reviews)) return (data as any).reviews as T;
      if (Array.isArray((data as any)?.objectives)) return (data as any).objectives as T;
      if (Array.isArray((data as any)?.departments)) return (data as any).departments as T;
      if (Array.isArray((data as any)?.data)) return (data as any).data as T;
      if (Array.isArray((data as any)?.items)) return (data as any).items as T;
      return fallbackData;
    }

    return data as T;
  } catch (err) {
    return fallbackData;
  }
}

async function ensureReviewsForActiveCycles(
  _usersList: User[],
  _cyclesList: ReviewCycle[],
  _reviewsList: PerformanceReview[],
  _objectivesList: Objective[],
  _tenantSlug: string,
  _onReviewsCreated: (updated: PerformanceReview[]) => void
) {
  // Do not bulk-inject empty dummy draft review records for non-participating staff in the database
}

export function createReviewForUser(
  user: User,
  cycle: ReviewCycle,
  objectivesList: Objective[]
): PerformanceReview {
  const userDept = (user.department || "").trim().toLowerCase();
  const userDesig = (user.designation || "").trim().toLowerCase();

  const relevantObjectives = objectivesList.filter(o => {
    if (o.type === "competency") return true;
    if (o.type !== "objective" && o.type) return false;
    if (!o.departments || o.departments.length === 0) return true;
    return o.departments.some(d => {
      const dNorm = (d || "").trim().toLowerCase();
      return (
        dNorm === userDept ||
        (userDesig && dNorm === userDesig) ||
        (userDept && (userDept.includes(dNorm) || dNorm.includes(userDept))) ||
        (userDesig && (userDesig.includes(dNorm) || dNorm.includes(userDesig)))
      );
    });
  });

  return {
    id: `REV${cycle.id.replace("CYC", "")}${user.id}`,
    employeeId: user.id,
    employeeName: user.name,
    department: user.department || user.designation || "General",
    cycleId: cycle.id,
    cycleName: cycle.name,
    status: "Draft",
    objectives: relevantObjectives.map(o => ({
      ...o,
      selfScore: undefined,
      managerScore: undefined,
      comments: undefined,
      evidence: undefined,
      managerFeedback: undefined
    })),
    updatedAt: new Date().toISOString()
  };
}

export function useERPStore(explicitTenantSlug?: string) {
  const [users, setUsers] = useState<User[]>([]);
  const [cycles, setCycles] = useState<ReviewCycle[]>([]);
  const [reviews, setReviews] = useState<PerformanceReview[]>([]);
  const [objectives, setObjectives] = useState<Objective[]>([]);
  const [departments, setDepartments] = useState<string[]>([...DEPARTMENTS]);
  const [isLoading, setIsLoading] = useState(true);

  const activeTenantSlug = explicitTenantSlug || (typeof window !== "undefined" ? getActiveTenantSlug() : "");

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const usersData = await fetchFromApi<User[]>("/users", [], activeTenantSlug);
      const safeUsers = Array.isArray(usersData)
        ? usersData
        : (Array.isArray((usersData as any)?.users) ? (usersData as any).users : []);
      setUsers(safeUsers);

      const cyclesData = await fetchFromApi<ReviewCycle[]>("/cycles", [], activeTenantSlug);
      const safeCycles = Array.isArray(cyclesData)
        ? cyclesData
        : (Array.isArray((cyclesData as any)?.cycles) ? (cyclesData as any).cycles : []);
      setCycles(safeCycles);

      const reviewsData = await fetchFromApi<PerformanceReview[]>("/reviews", [], activeTenantSlug);
      const safeReviews = Array.isArray(reviewsData)
        ? reviewsData
        : (Array.isArray((reviewsData as any)?.reviews) ? (reviewsData as any).reviews : []);
      setReviews(safeReviews);

      const objectivesData = await fetchFromApi<Objective[]>("/objectives", [], activeTenantSlug);
      const safeObjectives = Array.isArray(objectivesData)
        ? objectivesData
        : (Array.isArray((objectivesData as any)?.objectives) ? (objectivesData as any).objectives : []);
      setObjectives(safeObjectives);

      const deptsData = await fetchFromApi<any[]>("/departments", [], activeTenantSlug);
      if (Array.isArray(deptsData) && deptsData.length > 0) {
        setDepartments(deptsData.map((d: any) => d.name || d.code || String(d)));
      } else if (Array.isArray((deptsData as any)?.departments) && (deptsData as any).departments.length > 0) {
        setDepartments((deptsData as any).departments.map((d: any) => d.name || d.code || String(d)));
      }

      // Auto-initialize reviews for the active cycle if any
      try {
        await ensureReviewsForActiveCycles(safeUsers, safeCycles, safeReviews, safeObjectives, activeTenantSlug, (updated) => {
          setReviews(Array.isArray(updated) ? updated : []);
        });
      } catch (initErr) {
        console.warn("Failed to auto-initialize reviews:", initErr);
      }
    } catch (e) {
      console.error("Failed to connect to the ERP backend database:", e);
      setUsers([]);
      setCycles([]);
      setReviews([]);
      setObjectives([]);
    } finally {
      setIsLoading(false);
    }
  }, [activeTenantSlug]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateReview = async (updated: PerformanceReview) => {
    // 1. Immediately update local reviews array so UI is instantly updated
    setReviews(prev => {
      const exists = prev.some(r => r.id === updated.id);
      return exists ? prev.map(r => r.id === updated.id ? updated : r) : [...prev, updated];
    });

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (activeTenantSlug) headers["x-tenant-slug"] = activeTenantSlug;

    try {
      await fetch(`${API_BASE_URL}/reviews${activeTenantSlug ? `?tenant=${encodeURIComponent(activeTenantSlug)}` : ""}`, {
        method: "POST",
        headers,
        body: JSON.stringify(updated)
      });
      // Optionally sync fresh reviews if available, without wiping local state if empty
      const freshReviews = await fetchFromApi<PerformanceReview[]>("/reviews", [], activeTenantSlug);
      if (freshReviews && freshReviews.length > 0) {
        setReviews(prev => {
          const merged = [...freshReviews];
          const idx = merged.findIndex(r => r.id === updated.id);
          if (idx >= 0) {
            merged[idx] = updated;
          } else {
            merged.push(updated);
          }
          return merged;
        });
      }
    } catch (e) {
      console.warn("Failed to sync updateReview with backend database", e);
    }
  };

  const addReviewCycle = async (cycle: ReviewCycle) => {
    const slug = cycle.tenantSlug || activeTenantSlug || "";
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (slug) headers["x-tenant-slug"] = slug;

    const payload: ReviewCycle = {
      ...cycle,
      ...(slug ? { tenantSlug: slug } : {}),
    };

    try {
      const url = slug ? `${API_BASE_URL}/cycles?tenant=${encodeURIComponent(slug)}` : `${API_BASE_URL}/cycles`;
      await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(payload)
      });
      const freshCycles = await fetchFromApi<ReviewCycle[]>("/cycles", [...cycles, payload], slug);
      setCycles(freshCycles || []);
      if (payload.status === "Active") {
        await ensureReviewsForActiveCycles(users, freshCycles || [], reviews, objectives, slug, (updated) => {
          setReviews(updated);
        });
      }
    } catch (e) {
      console.warn("Failed to sync addReviewCycle with backend database", e);
      setCycles([...cycles, payload]);
    }
  };

  const deleteReviewCycle = async (cycleId: string) => {
    const slug = activeTenantSlug || "";
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (slug) headers["x-tenant-slug"] = slug;

    try {
      const url = slug 
        ? `${API_BASE_URL}/cycles?id=${encodeURIComponent(cycleId)}&tenant=${encodeURIComponent(slug)}`
        : `${API_BASE_URL}/cycles?id=${encodeURIComponent(cycleId)}`;
      await fetch(url, {
        method: "DELETE",
        headers
      });
      const freshCycles = await fetchFromApi<ReviewCycle[]>("/cycles", cycles.filter(c => c.id !== cycleId), slug);
      setCycles(freshCycles || []);
    } catch (e) {
      console.warn("Failed to sync deleteReviewCycle with backend database", e);
      setCycles(cycles.filter(c => c.id !== cycleId));
    }
  };

  const updateCycles = async (updatedList: ReviewCycle[]) => {
    const slug = activeTenantSlug || "";
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (slug) headers["x-tenant-slug"] = slug;

    try {
      for (const cycle of updatedList) {
        const payload: ReviewCycle = {
          ...cycle,
          ...(slug || cycle.tenantSlug ? { tenantSlug: cycle.tenantSlug || slug } : {}),
        };
        const url = slug ? `${API_BASE_URL}/cycles?tenant=${encodeURIComponent(slug)}` : `${API_BASE_URL}/cycles`;
        await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(payload)
        });
      }
      // If any cycle is marked "Completed", automatically close all pending reviews for that cycle
      const newlyCompletedCycles = updatedList.filter(c => c.status === "Completed");
      if (newlyCompletedCycles.length > 0) {
        const completedIds = newlyCompletedCycles.map(c => c.id);
        const reviewsToClose = reviews.filter(
          r => completedIds.includes(r.cycleId) && r.status !== "HR Approved" && r.status !== "Closed"
        );
        if (reviewsToClose.length > 0) {
          const closedList = reviewsToClose.map(r => ({
            ...r,
            status: "Closed" as const,
            updatedAt: new Date().toISOString(),
          }));
          for (const cr of closedList) {
            try {
              await fetch(`${API_BASE_URL}/reviews${slug ? `?tenant=${encodeURIComponent(slug)}` : ""}`, {
                method: "POST",
                headers,
                body: JSON.stringify(cr),
              });
            } catch {}
          }
          setReviews(prev => prev.map(r => {
            const match = closedList.find(c => c.id === r.id);
            return match || r;
          }));
        }
      }

      const freshCycles = await fetchFromApi<ReviewCycle[]>("/cycles", updatedList, slug);
      setCycles(freshCycles || []);
      await ensureReviewsForActiveCycles(users, freshCycles || [], reviews, objectives, slug, (updated) => {
        setReviews(updated);
      });
    } catch (e) {
      console.warn("Failed to sync updateCycles with backend database", e);
      setCycles(updatedList);
    }
  };

  const closeCycle = async (cycleId: string) => {
    const list = cycles.map(c => c.id === cycleId ? { ...c, status: "Completed" as const } : c);
    await updateCycles(list);
  };

  const updateObjectives = async (updatedList: Objective[]) => {
    const previous = [...objectives];
    const slug = activeTenantSlug || (typeof window !== "undefined" ? getActiveTenantSlug() : "");
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (slug) headers["x-tenant-slug"] = slug;

    try {
      // Find deleted objectives
      const deleted = previous.filter(p => !updatedList.some(u => u.id === p.id));
      for (const d of deleted) {
        await fetch(`${API_BASE_URL}/objectives?id=${encodeURIComponent(d.id)}${slug ? `&tenant=${encodeURIComponent(slug)}` : ""}`, {
          method: "DELETE",
          headers
        });
      }
      // Find added or updated objectives
      const addedOrUpdated = updatedList.filter(u => {
        const p = previous.find(prev => prev.id === u.id);
        return !p || JSON.stringify(p) !== JSON.stringify(u);
      });
      for (const a of addedOrUpdated) {
        const payload: Objective = {
          ...a,
          ...(slug || a.tenantSlug ? { tenantSlug: a.tenantSlug || slug } : {}),
        };
        await fetch(`${API_BASE_URL}/objectives${slug ? `?tenant=${encodeURIComponent(slug)}` : ""}`, {
          method: "POST",
          headers,
          body: JSON.stringify(payload)
        });
      }
      const freshObjectives = await fetchFromApi<Objective[]>("/objectives", updatedList, slug);
      setObjectives(freshObjectives && freshObjectives.length > 0 ? freshObjectives : updatedList);
    } catch (e) {
      console.warn("Failed to sync updateObjectives with backend database", e);
      setObjectives(updatedList);
    }
  };

  const updateUsers = async (updatedList: User[]) => {
    const previous = [...users];
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (activeTenantSlug) headers["x-tenant-slug"] = activeTenantSlug;

    try {
      // Find deleted users
      const deleted = previous.filter(p => !updatedList.some(u => u.id === p.id));
      for (const d of deleted) {
        await fetch(`${API_BASE_URL}/users?id=${encodeURIComponent(d.id)}${activeTenantSlug ? `&tenant=${encodeURIComponent(activeTenantSlug)}` : ""}`, { method: "DELETE" });
      }

      // Find changed or added users
      const changedUser = updatedList.find(u => {
        const prev = previous.find(prevUser => prevUser.id === u.id);
        if (!prev) return true;
        return JSON.stringify(prev) !== JSON.stringify(u);
      });

      if (changedUser) {
        await fetch(`${API_BASE_URL}/users${activeTenantSlug ? `?tenant=${encodeURIComponent(activeTenantSlug)}` : ""}`, {
          method: "POST",
          headers,
          body: JSON.stringify(changedUser)
        });
      }

      const freshUsers = await fetchFromApi<User[]>("/users", updatedList, activeTenantSlug);
      setUsers(freshUsers || []);
      await ensureReviewsForActiveCycles(freshUsers || [], cycles, reviews, objectives, activeTenantSlug, (updated) => {
        setReviews(updated);
      });
    } catch (e) {
      console.warn("Failed to sync updateUsers with backend database", e);
      setUsers(updatedList);
    }
  };

  return {
    users,
    cycles,
    reviews,
    objectives,
    departments,
    isLoading,
    reload: loadData,
    updateReview,
    addReviewCycle,
    updateCycles,
    closeCycle,
    deleteReviewCycle,
    updateObjectives,
    updateUsers
  };
}
