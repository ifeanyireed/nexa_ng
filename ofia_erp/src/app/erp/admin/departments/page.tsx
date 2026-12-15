"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  FolderTree,
  Layers,
  Plus,
  Users,
  DollarSign,
  X,
  RefreshCw,
  ChevronDown,
  Search,
  Briefcase,
  Edit3,
  Trash2,
  UserCheck,
  Shield,
  ArrowRight,
  ExternalLink,
  Mail,
  AlertTriangle,
  Filter,
  Target,
  BarChart3,
  LayoutGrid,
  List,
  Calendar,
} from "lucide-react";
import { ErpAdminShell } from "@/components/erp/ErpAdminShell";
import { ErpStatGrid } from "@/components/erp/ErpStatCard";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaAvatar } from "@/components/nexa/NexaAvatar";
import { Pagination } from "@/components/nexa/Pagination";
import { useAuth } from "@/components/nexa/AuthContext";
import { useActiveTenant } from "@/lib/tenant-context";
import { getParentDept, INITIAL_USERS } from "@/lib/erp-store";
import { resolveAvatarUrl } from "@/lib/avatar";

interface DepartmentItem {
  code: string;
  name: string;
  head: string;
  headCount: number;
  budget?: string;
  costCenter?: string;
  departmentGroup?: string;
  tenantSlug?: string;
}

interface DepartmentGroupItem {
  id: string;
  name: string;
  description: string;
  color: string;
  head_name: string;
  departmentCodes?: string[];
  departments?: string[];
}

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  designation: string;
  avatar: string;
  managerName?: string;
  managerId?: string;
  company?: string;
}

function ERPDepartmentsContent() {
  const router = useRouter();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const tenantSlugParam = searchParams.get("tenant");

  const {
    tenants,
    activeTenant,
    setActiveTenant,
    isLoading: isTenantLoading,
    reloadTenants,
  } = useActiveTenant(user?.email, tenantSlugParam);

  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [departmentGroups, setDepartmentGroups] = useState<DepartmentGroupItem[]>([]);
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [isLoadingDepartments, setIsLoadingDepartments] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");

  // Pagination
  const [page, setPage] = useState(1);
  const itemsPerPage = 8;

  // Modal State for Add & Edit
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentItem | null>(null);

  const [formCode, setFormCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formHead, setFormHead] = useState("");
  const [formGroup, setFormGroup] = useState("");

  // Modal State for Department Groups (MD Rollup)
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<DepartmentGroupItem | null>(null);
  const [grpName, setGrpName] = useState("");
  const [grpDesc, setGrpDesc] = useState("");
  const [grpColor, setGrpColor] = useState("#1A56DB");
  const [grpHead, setGrpHead] = useState("");
  const [grpDeptCodes, setGrpDeptCodes] = useState<string[]>([]);

  // Modal State for Viewing Members
  const [viewingDept, setViewingDept] = useState<DepartmentItem | null>(null);
  const [memberSearch, setMemberSearch] = useState("");

  // Modal State for Deleting
  const [deletingDept, setDeletingDept] = useState<DepartmentItem | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const isUserInDepartment = (u: StaffUser, deptName: string): boolean => {
    const userDept = (u.department || "").toLowerCase().trim();
    const dName = deptName.toLowerCase().trim();
    if (!userDept) return false;

    if (userDept.includes(dName) || dName.includes(userDept)) return true;
    if (getParentDept(u.department) === deptName) return true;

    if (dName.includes("finance") && userDept.includes("finance")) return true;
    if (dName.includes("fleet") && userDept.includes("fleet")) return true;
    if (dName.includes("it") && (userDept.includes("it") || userDept.includes("erp") || userDept.includes("system"))) return true;
    if (dName.includes("human resources") && (userDept.includes("hr") || userDept.includes("human"))) return true;
    if (dName.includes("commercial") && (userDept.includes("market") || userDept.includes("commercial") || userDept.includes("growth"))) return true;
    if (dName.includes("executive") && (userDept.includes("exec") || userDept.includes("admin") || userDept.includes("management"))) return true;

    return false;
  };

  const fetchDepartmentData = async () => {
    try {
      setIsLoadingDepartments(true);
      const slug = activeTenant?.slug || "";
      if (!slug) {
        setDepartments([]);
        setDepartmentGroups([]);
        setUsers([]);
        return;
      }
      const headers: Record<string, string> = { "x-tenant-slug": slug };

      // 1. Fetch live staff users
      const userUrl = slug ? `/api/erp/users?tenant=${encodeURIComponent(slug)}` : "/api/erp/users";
      let loadedUsers: StaffUser[] = [];
      try {
        const uRes = await fetch(userUrl, { headers, cache: "no-store" });
        let rawUsers: any[] = [];
        if (uRes.ok) {
          const uData = await uRes.json();
          if (Array.isArray(uData) && uData.length > 0) {
            rawUsers = uData;
          } else if (Array.isArray(uData?.users) && uData.users.length > 0) {
            rawUsers = uData.users;
          }
        }
        if (rawUsers.length === 0 && INITIAL_USERS && INITIAL_USERS.length > 0) {
          rawUsers = INITIAL_USERS;
        }
        loadedUsers = rawUsers.map((u: any, idx: number) => ({
          ...u,
          avatar: resolveAvatarUrl(u.avatar, u.name || u.id, idx),
        }));
        setUsers(loadedUsers);
      } catch (uErr) {
        console.warn("Failed to fetch users for department mapping:", uErr);
        if (INITIAL_USERS && INITIAL_USERS.length > 0) {
          loadedUsers = INITIAL_USERS.map((u: any, idx: number) => ({
            ...u,
            avatar: resolveAvatarUrl(u.avatar, u.name || u.id, idx),
          }));
          setUsers(loadedUsers);
        }
      }

      // 2. Fetch departments & department groups from ERP
      const deptUrl = slug ? `/api/erp/departments?tenant=${encodeURIComponent(slug)}` : "/api/erp/departments";
      const grpUrl = slug ? `/api/erp/department-groups?tenant=${encodeURIComponent(slug)}` : "/api/erp/department-groups";
      const [res, grpRes] = await Promise.all([
        fetch(deptUrl, { headers, cache: "no-store" }),
        fetch(grpUrl, { headers, cache: "no-store" }).catch(() => null),
      ]);

      if (grpRes && grpRes.ok) {
        const gData = await grpRes.json().catch(() => null);
        setDepartmentGroups(gData?.success && Array.isArray(gData.groups) ? gData.groups : []);
      } else {
        setDepartmentGroups([]);
      }

      let baseDepts: DepartmentItem[] = [];
      if (res.ok) {
        const data = await res.json();
        baseDepts = Array.isArray(data) ? data : [];
      }

      // 3. Match and compute real-time dynamic headcount and assigned staff
      const mapped = baseDepts.map((d) => {
        const matchingStaff = loadedUsers.filter((u) => isUserInDepartment(u, d.name));
        const computedCount = matchingStaff.length > 0 ? matchingStaff.length : d.headCount;

        // Try to identify head if empty or placeholder
        let dynamicHead = d.head;
        if (!dynamicHead || dynamicHead === "Pending Appointment") {
          const leader = matchingStaff.find(
            (u) =>
              u.role === "manager" ||
              u.role === "admin" ||
              u.role === "md" ||
              u.designation?.toLowerCase().includes("head") ||
              u.designation?.toLowerCase().includes("manager") ||
              u.designation?.toLowerCase().includes("director")
          );
          if (leader) {
            dynamicHead = leader.name;
          }
        }

        return {
          ...d,
          head: dynamicHead || d.head || "Pending Appointment",
          headCount: computedCount,
        };
      });

      setDepartments(mapped);
    } catch (e) {
      console.error("Failed to fetch department hierarchy from database:", e);
    } finally {
      setIsLoadingDepartments(false);
    }
  };

  useEffect(() => {
    fetchDepartmentData();
  }, [activeTenant?.slug, activeTenant?.id]);

  const handleOpenAddModal = () => {
    setEditingDept(null);
    setFormCode(`DEPT-${Math.floor(100 + Math.random() * 900)}`);
    setFormName("");
    setFormHead("");
    setFormGroup("");
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (dept: DepartmentItem) => {
    setEditingDept(dept);
    setFormCode(dept.code);
    setFormName(dept.name);
    setFormHead(dept.head);
    setFormGroup(dept.departmentGroup || "");
    setIsFormModalOpen(true);
  };

  const handleOpenGroupModal = (group: DepartmentGroupItem | null) => {
    setEditingGroup(group);
    setGrpName(group?.name || "");
    setGrpDesc(group?.description || "");
    setGrpColor(group?.color || "#1A56DB");
    setGrpHead(group?.head_name || "");
    setGrpDeptCodes(group?.departmentCodes || []);
    setIsGroupModalOpen(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grpName.trim()) return;
    try {
      setIsSaving(true);
      const slug = activeTenant?.slug || "";
      const res = await fetch("/api/erp/department-groups", {
        method: editingGroup ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(slug ? { "x-tenant-slug": slug } : {}),
        },
        body: JSON.stringify({
          id: editingGroup?.id,
          name: grpName.trim(),
          description: grpDesc.trim(),
          color: grpColor,
          headName: grpHead.trim(),
          departmentCodes: grpDeptCodes,
          replaceAssignments: true,
          tenantSlug: slug || undefined,
        }),
      });
      if (!res.ok) throw new Error("Failed to save department group");
      showToast(editingGroup ? `Group '${grpName}' updated!` : `Group '${grpName}' created!`);
      setIsGroupModalOpen(false);
      await fetchDepartmentData();
    } catch (err: any) {
      showToast(err?.message || "Failed to save department group");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteGroup = async (group: DepartmentGroupItem) => {
    const slug = activeTenant?.slug || "";
    await fetch(`/api/erp/department-groups?id=${encodeURIComponent(group.id)}`, {
      method: "DELETE",
      headers: slug ? { "x-tenant-slug": slug } : {},
    });
    showToast(`Group '${group.name}' removed.`);
    await fetchDepartmentData();
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formCode.trim()) return;

    try {
      setIsSaving(true);
      const payload: DepartmentItem = {
        code: formCode.toUpperCase().trim(),
        name: formName.trim(),
        head: formHead.trim() || "Pending Appointment",
        headCount: editingDept ? editingDept.headCount : 1,
        departmentGroup: formGroup.trim(),
        tenantSlug: activeTenant?.slug || undefined,
      };

      const res = await fetch("/api/erp/departments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(activeTenant?.slug ? { "x-tenant-slug": activeTenant.slug } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error("Failed to persist department update");
      }

      showToast(
        editingDept
          ? `Department '${formName}' successfully updated!`
          : `New division '${formName}' created for ${activeTenant?.name || "organization"}!`
      );
      setIsFormModalOpen(false);
      await fetchDepartmentData();
    } catch (err) {
      console.error("Error saving department:", err);
      // Optimistic local state update
      const updatedItem: DepartmentItem = {
        code: formCode.toUpperCase().trim(),
        name: formName.trim(),
        head: formHead.trim() || "Pending Appointment",
        headCount: editingDept ? editingDept.headCount : 1,
        departmentGroup: formGroup.trim(),
      };

      if (editingDept) {
        setDepartments((prev) => prev.map((d) => (d.code === editingDept.code ? updatedItem : d)));
      } else {
        setDepartments((prev) => [...prev, updatedItem]);
      }
      setIsFormModalOpen(false);
      showToast(`Department division '${formName}' saved!`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDepartment = async (dept: DepartmentItem) => {
    try {
      setIsSaving(true);
      const res = await fetch(`/api/erp/departments?code=${encodeURIComponent(dept.code)}`, {
        method: "DELETE",
        headers: {
          ...(activeTenant?.slug ? { "x-tenant-slug": activeTenant.slug } : {}),
        },
      });

      setDepartments((prev) => prev.filter((d) => d.code !== dept.code));
      setDeletingDept(null);
      showToast(`Department '${dept.name}' removed successfully.`);
      if (res.ok) {
        await fetchDepartmentData();
      }
    } catch (err) {
      console.error("Failed to delete department:", err);
      setDepartments((prev) => prev.filter((d) => d.code !== dept.code));
      setDeletingDept(null);
      showToast(`Department '${dept.name}' removed.`);
    } finally {
      setIsSaving(false);
    }
  };

  const displayTenantName = activeTenant?.name || "Enterprise Workspace";

  const filteredDepts = useMemo(() => {
    const q = search.toLowerCase().trim();
    return departments.filter((d) => {
      const matchesSearch =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        d.head.toLowerCase().includes(q) ||
        (d.departmentGroup || "").toLowerCase().includes(q);
      const matchesGroup =
        groupFilter === "" || (d.departmentGroup || "") === groupFilter;
      return matchesSearch && matchesGroup;
    });
  }, [departments, search, groupFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredDepts.length / itemsPerPage));

  useEffect(() => {
    if (page > totalPages && totalPages > 0) {
      setPage(totalPages);
    }
  }, [totalPages, page]);

  const startIndex = (page - 1) * itemsPerPage;
  const paginatedDepts = filteredDepts.slice(startIndex, startIndex + itemsPerPage);

  const totalHeadcount = useMemo(() => {
    return users.length > 0 ? users.length : departments.reduce((acc, d) => acc + d.headCount, 0);
  }, [users, departments]);

  const potentialManagers = useMemo(() => {
    return users
      .filter((u) => u.name && u.name.trim().length > 0)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [users]);

  // Selected department staff for member modal
  const departmentMembers = useMemo(() => {
    if (!viewingDept) return [];
    const members = users.filter((u) => isUserInDepartment(u, viewingDept.name));
    if (!memberSearch.trim()) return members;
    const q = memberSearch.toLowerCase().trim();
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.designation?.toLowerCase().includes(q) ||
        m.role?.toLowerCase().includes(q)
    );
  }, [viewingDept, users, memberSearch]);

  return (
    <ErpAdminShell
      title="Corporate Divisions & Departments"
      subtitle={`Enterprise organizational divisions, department groups, leadership lines, and staff headcount for ${displayTenantName}.`}
      activeModule="users"
      action={
        <div className="flex items-center gap-2.5 flex-wrap">
          <Link href="/erp/hr/reports">
            <NexaButton
              size="sm"
              variant="outline"
              className="rounded-full"
              leftIcon={<BarChart3 className="w-3.5 h-3.5" />}
            >
              Analytics
            </NexaButton>
          </Link>

          <button
            onClick={() => {
              reloadTenants();
              fetchDepartmentData();
            }}
            disabled={isLoadingDepartments || isTenantLoading}
            className="p-2 rounded-full border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] hover:bg-[var(--nexa-bg-base)] text-[var(--nexa-text-secondary)] transition-colors cursor-pointer"
            title="Refresh from Database"
          >
            <RefreshCw
              className={`w-4 h-4 text-[#1A56DB] ${isLoadingDepartments || isTenantLoading ? "animate-spin" : ""}`}
            />
          </button>

          <NexaButton
            size="sm"
            variant="primary"
            onClick={handleOpenAddModal}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            className="bg-[#1A56DB] text-white rounded-full font-bold shadow-xs cursor-pointer"
          >
            Add Corporate Division
          </NexaButton>
        </div>
      }
    >
      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 p-4 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-bold flex items-center gap-2 shadow-2xl animate-in fade-in backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {toastMessage}
        </div>
      )}

      <div className="space-y-8 font-sans">
        {/* TOP 4 KPI CARDS — EXACT MATCHING /erp/hr VERBATIM */}
        <ErpStatGrid
          stats={[
            {
              label: "Corporate Divisions",
              value: isLoadingDepartments ? "..." : `${departments.length} Divisions`,
              change: "100% Active",
              trend: "up",
              icon: <FolderTree className="w-5 h-5 text-blue-500" />,
              sub: "Corporate divisions configured",
            },
            {
              label: "Corporate Headcount",
              value: isLoadingDepartments ? "..." : `${totalHeadcount} Staff`,
              change: "Enrolled",
              trend: "up",
              icon: <Users className="w-5 h-5 text-emerald-500" />,
              sub: "Active personnel assigned",
            },
            {
              label: "Department Groups",
              value: isLoadingDepartments ? "..." : `${departmentGroups.length} Active`,
              change: "Rollup",
              trend: "up",
              icon: <Target className="w-5 h-5 text-purple-500" />,
              sub: "MD performance rollup groups",
            },
            {
              label: "Active Tenant",
              value: displayTenantName,
              change: "Connected",
              trend: "up",
              icon: <Building2 className="w-5 h-5 text-amber-500" />,
              sub: activeTenant?.slug || "Enterprise workspace",
            },
          ]}
        />

        {/* DEPARTMENT PERFORMANCE GROUPS (MD ROLLUP) */}
        <NexaCard variant="glass" padding="lg" className="space-y-4 rounded-3xl">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-3 border-b border-[var(--nexa-border)]">
            <div>
              <h3 className="font-extrabold text-sm text-[var(--nexa-text-primary)]">
                Department Performance Groups (MD Rollup)
              </h3>
              <p className="text-[11px] text-[var(--nexa-text-muted)] font-medium">
                Tie multiple departments into executive groups so MD Portal dials aggregate cumulative staff performance per group.
              </p>
            </div>
            <NexaButton
              size="sm"
              variant="outline"
              onClick={() => handleOpenGroupModal(null)}
              className="rounded-full text-xs font-bold shrink-0"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
            >
              Create Group
            </NexaButton>
          </div>

          {departmentGroups.length === 0 ? (
            <p className="text-xs text-[var(--nexa-text-muted)]">
              No department groups configured yet. Create a group to combine departments into cumulative MD performance dials.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {departmentGroups.map((grp) => (
                <div key={grp.id} className="p-4 rounded-2xl border border-[var(--nexa-border)] bg-[var(--nexa-bg-base)]/60 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: grp.color || "#1A56DB" }} />
                      <span className="font-bold text-xs text-[var(--nexa-text-primary)] truncate">{grp.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleOpenGroupModal(grp)}
                        className="p-1 rounded-full hover:bg-[var(--nexa-bg-surface)] text-[var(--nexa-text-muted)] hover:text-[#1A56DB] cursor-pointer"
                        title="Edit Group"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteGroup(grp)}
                        className="p-1 rounded-full hover:bg-red-500/10 text-[var(--nexa-text-muted)] hover:text-red-500 cursor-pointer"
                        title="Delete Group"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {grp.head_name && (
                    <p className="text-[11px] text-[var(--nexa-text-muted)]">Lead: {grp.head_name}</p>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {(grp.departments || []).length === 0 ? (
                      <span className="text-[10px] text-[var(--nexa-text-muted)] italic">No departments assigned</span>
                    ) : (
                      (grp.departments || []).map((dn) => (
                        <span key={dn} className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] text-[var(--nexa-text-primary)]">
                          {dn}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </NexaCard>

        {/* DIVISIONS CARD CONTAINER */}
        <NexaCard variant="glass" padding="lg" className="space-y-4 rounded-3xl">
          {/* Card Header & Controls */}
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-3 border-b border-[var(--nexa-border)]">
            <div>
              <h3 className="font-extrabold text-sm text-[var(--nexa-text-primary)]">
                Corporate Divisions &amp; Departments Roster
              </h3>
              <p className="text-[11px] text-[var(--nexa-text-muted)] font-medium">
                Administrative hierarchy, department groups, and divisional leadership lines
              </p>
            </div>

            {/* Filters & View Switcher */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--nexa-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search divisions..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="pl-8 pr-3 py-1.5 bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-[var(--nexa-text-primary)] font-bold rounded-full text-xs outline-none focus:border-[#1A56DB] transition-colors w-40 sm:w-48"
                />
              </div>

              <select
                value={groupFilter}
                onChange={(e) => {
                  setGroupFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-[var(--nexa-text-primary)] font-bold rounded-full text-xs outline-none cursor-pointer"
              >
                <option value="">All Groups</option>
                {departmentGroups.map((g) => (
                  <option key={g.id} value={g.name}>
                    {g.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center p-0.5 rounded-full bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)]">
                <button
                  onClick={() => setViewMode("table")}
                  className={`p-1.5 rounded-full transition-colors ${viewMode === "table" ? "bg-[var(--nexa-bg-surface)] text-[#1A56DB] shadow-xs" : "text-[var(--nexa-text-muted)] hover:text-[var(--nexa-text-primary)]"}`}
                  title="Table View"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode("grid")}
                  className={`p-1.5 rounded-full transition-colors ${viewMode === "grid" ? "bg-[var(--nexa-bg-surface)] text-[#1A56DB] shadow-xs" : "text-[var(--nexa-text-muted)] hover:text-[var(--nexa-text-primary)]"}`}
                  title="Card Grid View"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* TABLE VIEW */}
          {isLoadingDepartments ? (
            <div className="p-12 text-center text-xs text-[var(--nexa-text-muted)]">
              <RefreshCw className="w-5 h-5 mx-auto animate-spin mb-2 text-[#1A56DB]" />
              Loading departmental divisions for {displayTenantName}...
            </div>
          ) : filteredDepts.length === 0 ? (
            <div className="p-12 text-center text-xs text-[var(--nexa-text-muted)]">
              {departments.length === 0
                ? 'No departments configured for this workspace yet. Click "New Division" to create your first department.'
                : "No departmental divisions match the selected filters."}
            </div>
          ) : viewMode === "table" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--nexa-border)] text-[var(--nexa-text-muted)]">
                    <th className="pb-3 px-3 font-bold uppercase tracking-wider">Division Name & Code</th>
                    <th className="pb-3 px-3 font-bold uppercase tracking-wider">Divisional Lead</th>
                    <th className="pb-3 px-3 font-bold uppercase tracking-wider">Department Group</th>
                    <th className="pb-3 px-3 font-bold uppercase tracking-wider">Headcount</th>
                    <th className="pb-3 px-3 font-bold uppercase tracking-wider text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--nexa-border)] text-[var(--nexa-text-primary)]">
                  {paginatedDepts.map((d, idx) => {
                    const matchedStaff = users.filter((u) => isUserInDepartment(u, d.name));
                    const previewAvatars = matchedStaff.slice(0, 3);
                    const extraCount = matchedStaff.length > 3 ? matchedStaff.length - 3 : 0;

                    return (
                      <tr key={d.code} className="hover:bg-[var(--nexa-bg-base)]/50 transition-colors">
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[11px] font-bold text-[#1A56DB] bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
                              {d.code}
                            </span>
                            <div>
                              <p className="font-bold text-xs">{d.name}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 font-medium">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[var(--nexa-text-primary)] truncate max-w-[180px]">
                              {d.head}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          {d.departmentGroup ? (
                            <NexaBadge variant="brand" size="sm" className="rounded-full">
                              {d.departmentGroup}
                            </NexaBadge>
                          ) : (
                            <span className="text-[11px] text-[var(--nexa-text-muted)]">Ungrouped</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center -space-x-1.5 overflow-hidden">
                              {previewAvatars.map((staff, sIdx) => (
                                <div key={sIdx} className="relative ring-2 ring-[var(--nexa-bg-surface)] rounded-full">
                                  <NexaAvatar size="sm" name={staff.name} src={staff.avatar} className="w-5 h-5 text-[8px]" />
                                </div>
                              ))}
                            </div>
                            <span className="font-bold text-xs">
                              {matchedStaff.length > 0 ? matchedStaff.length : d.headCount} Staff
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <NexaButton
                              size="sm"
                              variant="outline"
                              onClick={() => setViewingDept(d)}
                              className="rounded-full text-xs h-7 px-3"
                              leftIcon={<Users className="w-3 h-3" />}
                            >
                              Roster
                            </NexaButton>
                            <button
                              onClick={() => handleOpenEditModal(d)}
                              className="p-1.5 rounded-full hover:bg-[var(--nexa-bg-base)] text-[var(--nexa-text-muted)] hover:text-[#1A56DB] transition-colors cursor-pointer"
                              title="Edit Division Details"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeletingDept(d)}
                              className="p-1.5 rounded-full hover:bg-red-500/10 text-[var(--nexa-text-muted)] hover:text-red-500 transition-colors cursor-pointer"
                              title="Delete Division"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* GRID VIEW */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {paginatedDepts.map((d) => {
                const matchedStaff = users.filter((u) => isUserInDepartment(u, d.name));
                const previewAvatars = matchedStaff.slice(0, 3);
                const extraCount = matchedStaff.length > 3 ? matchedStaff.length - 3 : 0;

                return (
                  <NexaCard
                    key={d.code}
                    variant="glass"
                    padding="md"
                    className="space-y-3.5 border border-[var(--nexa-border)] shadow-xs rounded-2xl flex flex-col justify-between hover:border-[#1A56DB]/50 transition-all group"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-[#1A56DB] bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
                            {d.code}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => handleOpenEditModal(d)}
                            className="p-1.5 rounded-full hover:bg-[var(--nexa-bg-base)] text-[var(--nexa-text-muted)] hover:text-[#1A56DB] transition-colors cursor-pointer"
                            title="Edit Division Details"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeletingDept(d)}
                            className="p-1.5 rounded-full hover:bg-red-500/10 text-[var(--nexa-text-muted)] hover:text-red-500 transition-colors cursor-pointer"
                            title="Delete Division"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <h3 className="font-bold text-sm text-[var(--nexa-text-primary)] leading-tight">{d.name}</h3>
                      {d.departmentGroup && (
                        <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                          Group: {d.departmentGroup}
                        </span>
                      )}

                      <div className="space-y-2 text-xs text-[var(--nexa-text-secondary)] font-mono pt-2 border-t border-[var(--nexa-border)]">
                        <div className="flex justify-between items-center">
                          <span className="text-[var(--nexa-text-muted)]">Divisional Lead:</span>
                          <span className="font-bold text-[var(--nexa-text-primary)] truncate max-w-[170px]" title={d.head}>
                            {d.head}
                          </span>
                        </div>
                        <div className="flex justify-between items-center pt-1">
                          <span className="text-[var(--nexa-text-muted)]">Staff Enrolled:</span>
                          <span className="font-bold text-[var(--nexa-text-primary)]">
                            {matchedStaff.length > 0 ? matchedStaff.length : d.headCount} Members
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[var(--nexa-border)] flex items-center justify-between gap-2">
                      <div className="flex items-center -space-x-1.5 overflow-hidden">
                        {previewAvatars.map((staff, idx) => (
                          <div key={idx} className="relative ring-2 ring-[var(--nexa-bg-surface)] rounded-full">
                            <NexaAvatar size="sm" name={staff.name} src={staff.avatar} className="w-6 h-6 text-[9px]" />
                          </div>
                        ))}
                        {extraCount > 0 && (
                          <div className="w-6 h-6 rounded-full bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-[9px] font-bold text-[var(--nexa-text-muted)] flex items-center justify-center ring-2 ring-[var(--nexa-bg-surface)]">
                            +{extraCount}
                          </div>
                        )}
                      </div>

                      <NexaButton
                        size="sm"
                        variant="outline"
                        onClick={() => setViewingDept(d)}
                        className="rounded-full text-xs h-7 px-3"
                        leftIcon={<Users className="w-3.5 h-3.5" />}
                      >
                        View Roster
                      </NexaButton>
                    </div>
                  </NexaCard>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={filteredDepts.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setPage}
          />
        </NexaCard>
      </div>

      {/* ADD / EDIT DEPARTMENT MODAL */}
      {isGroupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans">
          <div className="w-full max-w-md bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--nexa-border)] pb-3">
              <div>
                <h2 className="text-base font-black text-[var(--nexa-text-primary)]">
                  {editingGroup ? "Edit Department Group" : "Create Department Group"}
                </h2>
                <p className="text-xs text-[var(--nexa-text-secondary)]">
                  Select which departments roll up into this executive performance dial.
                </p>
              </div>
              <button
                onClick={() => setIsGroupModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-[var(--nexa-bg-base)] text-[var(--nexa-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGroup} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 space-y-1">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Group Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Commercial & Growth"
                    value={grpName}
                    onChange={(e) => setGrpName(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] outline-none focus:border-[#1A56DB] text-[var(--nexa-text-primary)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Dial Color</label>
                  <select
                    value={grpColor}
                    onChange={(e) => setGrpColor(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] outline-none text-[var(--nexa-text-primary)]"
                  >
                    <option value="#1A56DB">Blue</option>
                    <option value="#059669">Emerald</option>
                    <option value="#7C3AED">Purple</option>
                    <option value="#D97706">Amber</option>
                    <option value="#DC2626">Rose</option>
                    <option value="#0891B2">Cyan</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Group Lead (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Chief Operating Officer"
                  value={grpHead}
                  onChange={(e) => setGrpHead(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] outline-none focus:border-[#1A56DB] text-[var(--nexa-text-primary)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Member Departments</label>
                <div className="max-h-40 overflow-y-auto space-y-1.5 p-2.5 rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)]">
                  {departments.map((dept) => {
                    const checked = grpDeptCodes.includes(dept.code);
                    return (
                      <label key={dept.code} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setGrpDeptCodes((prev) =>
                              checked ? prev.filter((c) => c !== dept.code) : [...prev, dept.code]
                            )
                          }
                          className="accent-[#1A56DB]"
                        />
                        <span className="font-semibold text-[var(--nexa-text-primary)]">{dept.name}</span>
                        <span className="text-[10px] text-[var(--nexa-text-muted)] font-mono">({dept.code})</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--nexa-border)] flex items-center justify-end gap-2">
                <NexaButton size="sm" variant="outline" type="button" onClick={() => setIsGroupModalOpen(false)} className="rounded-full px-4 font-bold">
                  Cancel
                </NexaButton>
                <NexaButton size="sm" variant="primary" type="submit" disabled={isSaving} className="bg-[#1A56DB] text-white rounded-full font-bold px-4">
                  {isSaving ? "Saving..." : editingGroup ? "Update Group" : "Create Group"}
                </NexaButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT DEPARTMENT MODAL */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans">
          <div className="w-full max-w-md bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] rounded-3xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-[var(--nexa-border)] pb-3">
              <div>
                <h2 className="text-base font-black text-[var(--nexa-text-primary)]">
                  {editingDept ? "Edit Corporate Division" : "Add Corporate Division"}
                </h2>
                <p className="text-xs text-[var(--nexa-text-secondary)]">
                  Configure corporate division and department group for &apos;{displayTenantName}&apos;.
                </p>
              </div>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-[var(--nexa-bg-base)] text-[var(--nexa-text-muted)] hover:text-[var(--nexa-text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDepartment} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Division Code *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. DIV-OPS"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] outline-none focus:border-[#1A56DB] font-mono text-[var(--nexa-text-primary)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Division Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Customer Support & Success"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] outline-none focus:border-[#1A56DB] text-[var(--nexa-text-primary)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Divisional Lead</label>
                {potentialManagers.length > 0 ? (
                  <select
                    value={formHead}
                    onChange={(e) => setFormHead(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] outline-none focus:border-[#1A56DB] text-[var(--nexa-text-primary)] cursor-pointer"
                  >
                    <option value="">-- Select Divisional Lead --</option>
                    {potentialManagers.map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name} ({m.designation || m.role})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder="e.g. Samuel Ade"
                    value={formHead}
                    onChange={(e) => setFormHead(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] outline-none focus:border-[#1A56DB] text-[var(--nexa-text-primary)]"
                  />
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[var(--nexa-text-primary)]">Department Group (MD Rollup)</label>
                <select
                  value={formGroup}
                  onChange={(e) => setFormGroup(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] outline-none focus:border-[#1A56DB] text-[var(--nexa-text-primary)] cursor-pointer"
                >
                  <option value="">Ungrouped / Standalone</option>
                  {departmentGroups.map((g) => (
                    <option key={g.id} value={g.name}>{g.name}</option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-[var(--nexa-border)] flex items-center justify-end gap-2">
                <NexaButton
                  size="sm"
                  variant="outline"
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="rounded-full px-4 font-bold cursor-pointer"
                >
                  Cancel
                </NexaButton>
                <NexaButton
                  size="sm"
                  variant="primary"
                  type="submit"
                  disabled={isSaving}
                  className="bg-[#1A56DB] text-white rounded-full font-bold px-4 cursor-pointer"
                >
                  {isSaving ? "Saving..." : editingDept ? "Save Changes" : "Create Division"}
                </NexaButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW DEPARTMENT MEMBERS ROSTER MODAL */}
      {viewingDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans">
          <div className="w-full max-w-2xl bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] rounded-3xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
            {/* MODAL HEADER */}
            <div className="flex items-center justify-between border-b border-[var(--nexa-border)] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-[#1A56DB] bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
                    {viewingDept.code}
                  </span>
                  {viewingDept.departmentGroup && (
                    <NexaBadge variant="brand" size="sm" className="rounded-full">
                      {viewingDept.departmentGroup}
                    </NexaBadge>
                  )}
                </div>
                <h2 className="text-base font-black text-[var(--nexa-text-primary)] mt-1">
                  {viewingDept.name} — Staff Roster
                </h2>
                <p className="text-xs text-[var(--nexa-text-secondary)]">
                  {departmentMembers.length} staff enrolled in this division • Lead:{" "}
                  <span className="font-bold text-[var(--nexa-text-primary)]">{viewingDept.head}</span>
                </p>
              </div>
              <button
                onClick={() => setViewingDept(null)}
                className="p-1.5 rounded-full hover:bg-[var(--nexa-bg-base)] text-[var(--nexa-text-muted)] hover:text-[var(--nexa-text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* SEARCH MEMBERS */}
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--nexa-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search enrolled staff by name, email, or designation..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] text-[var(--nexa-text-primary)] outline-none focus:border-[#1A56DB]"
              />
            </div>

            {/* MEMBERS LIST */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[220px]">
              {departmentMembers.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--nexa-text-muted)] bg-[var(--nexa-bg-base)] rounded-2xl border border-[var(--nexa-border)]">
                  {memberSearch
                    ? `No staff member matches "${memberSearch}".`
                    : "No staff members are currently assigned to this division."}
                </div>
              ) : (
                departmentMembers.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-2xl bg-[var(--nexa-bg-base)] border border-[var(--nexa-border)] flex items-center justify-between gap-3 hover:border-[#1A56DB]/40 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <NexaAvatar size="md" name={m.name} src={m.avatar} isOnline />
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-[var(--nexa-text-primary)]">{m.name}</h4>
                          <span className="text-[10px] uppercase font-extrabold px-2 py-0.5 rounded-full bg-[#1A56DB]/10 text-[#1A56DB]">
                            {m.role}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--nexa-text-secondary)] font-medium">
                          {m.designation || "Staff Member"} • <span className="font-mono text-[10px]">{m.email}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setViewingDept(null);
                          router.push(`/erp/admin/users?search=${encodeURIComponent(m.name)}`);
                        }}
                        className="p-1.5 text-xs text-[var(--nexa-text-muted)] hover:text-[#1A56DB] rounded-lg hover:bg-[var(--nexa-bg-surface)] transition-colors cursor-pointer"
                        title="Manage User in Staff Directory"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* MODAL FOOTER */}
            <div className="pt-3 border-t border-[var(--nexa-border)] flex items-center justify-between">
              <button
                onClick={() => {
                  setViewingDept(null);
                  router.push(`/erp/admin/users?dept=${encodeURIComponent(viewingDept.name)}`);
                }}
                className="text-xs font-bold text-[#1A56DB] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Manage in Staff Directory</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <NexaButton
                size="sm"
                variant="outline"
                onClick={() => setViewingDept(null)}
                className="rounded-full px-4 font-bold cursor-pointer"
              >
                Close
              </NexaButton>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans">
          <div className="w-full max-w-sm bg-[var(--nexa-bg-surface)] border border-[var(--nexa-border)] rounded-3xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-10 h-10 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-black text-[var(--nexa-text-primary)]">Delete Corporate Division?</h3>
              <p className="text-xs text-[var(--nexa-text-secondary)]">
                Are you sure you want to delete{" "}
                <span className="font-bold text-[var(--nexa-text-primary)]">{deletingDept.name}</span> (
                {deletingDept.code})?
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <NexaButton
                size="sm"
                variant="outline"
                onClick={() => setDeletingDept(null)}
                className="rounded-full px-4 font-bold cursor-pointer"
              >
                Cancel
              </NexaButton>
              <NexaButton
                size="sm"
                variant="primary"
                onClick={() => handleDeleteDepartment(deletingDept)}
                disabled={isSaving}
                className="bg-red-600 hover:bg-red-700 text-white rounded-full font-bold px-4 cursor-pointer"
              >
                {isSaving ? "Deleting..." : "Confirm Delete"}
              </NexaButton>
            </div>
          </div>
        </div>
      )}
    </ErpAdminShell>
  );
}

export default function ERPDepartmentsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-[var(--nexa-text-muted)]">
          <RefreshCw className="w-5 h-5 mx-auto animate-spin mb-2 text-[#1A56DB]" />
          Loading corporate divisions...
        </div>
      }
    >
      <ERPDepartmentsContent />
    </Suspense>
  );
}
