"use client";

import React, { useState } from "react";
import { Building2, Plus, UserPlus, Users, CheckCircle2, X } from "lucide-react";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { strategyFetch } from "@/lib/strategy-client";
import { QUESTION_PLACEHOLDERS, type WizardDraftPayload } from "./wizard-types";

interface Props {
  payload: WizardDraftPayload;
  onChange: (next: WizardDraftPayload) => void;
  companyProfile: { name: string; slug: string; industry: string };
  departments: Array<{ code: string; name: string; head: string; headCount: number }>;
  staff: Array<{ id: string; name: string; email: string; role: string; department: string; designation: string }>;
  onOrgRefresh: () => Promise<void>;
  canEdit: boolean;
}

export function Stage01CompanyProfile({
  payload,
  onChange,
  companyProfile,
  departments,
  staff,
  onOrgRefresh,
  canEdit,
}: Props) {
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [deptCode, setDeptCode] = useState("");
  const [deptName, setDeptName] = useState("");
  const [deptHead, setDeptHead] = useState("");
  const [deptSaving, setDeptSaving] = useState(false);
  const [deptError, setDeptError] = useState("");

  const [showUserModal, setShowUserModal] = useState(false);
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userRole, setUserRole] = useState("employee");
  const [userDept, setUserDept] = useState("");
  const [userDesignation, setUserDesignation] = useState("");
  const [userSaving, setUserSaving] = useState(false);
  const [userError, setUserError] = useState("");

  const updatePeriod = (patch: Partial<WizardDraftPayload["planningPeriod"]>) => {
    onChange({
      ...payload,
      planningPeriod: { ...payload.planningPeriod, ...patch },
    });
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeptError("");
    const cleanCode = deptCode.trim().toUpperCase();
    const cleanName = deptName.trim();
    if (!cleanCode || !cleanName) {
      setDeptError("Department code and name are required.");
      return;
    }
    if (departments.some((d) => d.code.toUpperCase() === cleanCode || d.name.toLowerCase() === cleanName.toLowerCase())) {
      setDeptError("A department with this code or name already exists in this organization.");
      return;
    }

    setDeptSaving(true);
    try {
      const res = await strategyFetch("/api/erp/departments", {
        method: "POST",
        body: JSON.stringify({
          code: cleanCode,
          name: cleanName,
          head: deptHead.trim() || "Pending Appointment",
          headCount: 0,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to create department");
      setDeptCode("");
      setDeptName("");
      setDeptHead("");
      setShowDeptModal(false);
      await onOrgRefresh();
    } catch (err: any) {
      setDeptError(err.message || "Failed to create department");
    } finally {
      setDeptSaving(false);
    }
  };

  const handleCreatePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError("");
    const cleanName = userName.trim();
    const cleanEmail = userEmail.trim().toLowerCase();
    if (!cleanName || !cleanEmail) {
      setUserError("Full name and work email are required.");
      return;
    }
    if (staff.some((s) => s.email.toLowerCase() === cleanEmail)) {
      setUserError("A user with this email already exists in this organization.");
      return;
    }

    setUserSaving(true);
    try {
      const assignedPages =
        userRole === "general_manager"
          ? ["strategy", "employee"]
          : userRole === "md"
          ? ["md", "strategy", "employee"]
          : userRole === "manager"
          ? ["manager", "employee"]
          : userRole === "marketer"
          ? ["crm", "employee"]
          : ["employee"];

      const res = await strategyFetch("/api/erp/users", {
        method: "POST",
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          role: userRole,
          department: userDept,
          designation: userDesignation.trim() || userDept,
          company: companyProfile.name,
          assignedPages,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to create person");
      setUserName("");
      setUserEmail("");
      setUserRole("employee");
      setUserDept("");
      setUserDesignation("");
      setShowUserModal(false);
      await onOrgRefresh();
    } catch (err: any) {
      setUserError(err.message || "Failed to create person");
    } finally {
      setUserSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <NexaCard className="p-6">
        <div className="mb-4">
          <h3 className="text-base font-bold text-slate-900">Company & Planning Period</h3>
          <p className="text-xs text-slate-500">
            Existing company and HR records are loaded automatically. Choose your planning period below.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
            <input
              readOnly
              value={companyProfile.name}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Planning Year *</label>
            <input
              type="number"
              disabled={!canEdit}
              value={payload.planningPeriod.fiscalYear}
              onChange={(e) => {
                const yr = e.target.value ? Number(e.target.value) : "";
                updatePeriod({
                  fiscalYear: yr,
                  startDate: yr && !payload.planningPeriod.startDate ? `${yr}-01-01` : payload.planningPeriod.startDate,
                  endDate: yr && !payload.planningPeriod.endDate ? `${yr}-12-31` : payload.planningPeriod.endDate,
                });
              }}
              placeholder={QUESTION_PLACEHOLDERS.planningYear}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date *</label>
              <input
                type="date"
                disabled={!canEdit}
                value={payload.planningPeriod.startDate}
                onChange={(e) => updatePeriod({ startDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">End Date *</label>
              <input
                type="date"
                disabled={!canEdit}
                value={payload.planningPeriod.endDate}
                onChange={(e) => updatePeriod({ endDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Managing Director (Executive Approver)</label>
            <select
              disabled={!canEdit}
              value={payload.planningPeriod.mdId}
              onChange={(e) => updatePeriod({ mdId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">Select Managing Director from HR directory...</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.role})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">General Manager (Execution Coordinator)</label>
            <select
              disabled={!canEdit}
              value={payload.planningPeriod.gmId}
              onChange={(e) => updatePeriod({ gmId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">Select General Manager from HR directory...</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.role})
                </option>
              ))}
            </select>
          </div>
        </div>
      </NexaCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <NexaCard className="p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-indigo-600" />
              <h4 className="text-sm font-bold text-slate-900">Departments ({departments.length})</h4>
            </div>
            {canEdit && (
              <NexaButton variant="outline" size="sm" onClick={() => setShowDeptModal(true)}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Add Department
              </NexaButton>
            )}
          </div>
          <p className="text-xs text-slate-500 mb-3">
            Retrieved from canonical HR Departments. Add missing departments directly here without leaving the wizard.
          </p>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
            {departments.length === 0 ? (
              <div className="p-4 text-xs text-slate-400 text-center">No departments found yet. Click &ldquo;Add Department&rdquo; to create one.</div>
            ) : (
              departments.map((d) => (
                <div key={d.code} className="px-3 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-800">{d.name}</span>
                    <span className="ml-2 text-slate-400">({d.code})</span>
                  </div>
                  <span className="text-slate-600">{d.head || "No head assigned"}</span>
                </div>
              ))
            )}
          </div>
        </NexaCard>

        <NexaCard className="p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <h4 className="text-sm font-bold text-slate-900">People & Department Heads ({staff.length})</h4>
            </div>
            {canEdit && (
              <NexaButton variant="outline" size="sm" onClick={() => setShowUserModal(true)}>
                <UserPlus className="w-3.5 h-3.5 mr-1" /> Add Person
              </NexaButton>
            )}
          </div>
          <p className="text-xs text-slate-500 mb-3">
            Retrieved from canonical HR/Users directory. Newly added people are immediately available across all stages.
          </p>
          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
            {staff.length === 0 ? (
              <div className="p-4 text-xs text-slate-400 text-center">No staff records found yet. Click &ldquo;Add Person&rdquo; to onboard someone.</div>
            ) : (
              staff.map((s) => (
                <div key={s.id} className="px-3 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-slate-800">{s.name}</div>
                    <div className="text-slate-400">{s.email}</div>
                  </div>
                  <div className="text-right">
                    <NexaBadge variant="default">{s.role}</NexaBadge>
                    <div className="text-[11px] text-slate-500 mt-0.5">{s.department || "Unassigned"}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </NexaCard>
      </div>

      {/* Inline Add Department Modal */}
      {showDeptModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-base font-bold text-slate-900">Add Missing Department</h4>
              <button onClick={() => setShowDeptModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            {deptError && <div className="mb-3 p-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs">{deptError}</div>}
            <form onSubmit={handleCreateDepartment} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department Code *</label>
                <input
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  placeholder="What short code identifies this department? (e.g., DEPT-ENG)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department Name *</label>
                <input
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="What is the official name of this department?"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department Head (Optional)</label>
                <select
                  value={deptHead}
                  onChange={(e) => setDeptHead(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="">Select department head...</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.name}>{s.name} ({s.role})</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <NexaButton type="button" variant="outline" onClick={() => setShowDeptModal(false)}>Cancel</NexaButton>
                <NexaButton type="submit" disabled={deptSaving}>
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                  {deptSaving ? "Saving..." : "Create Department"}
                </NexaButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline Add Person Modal */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-base font-bold text-slate-900">Add Missing Person</h4>
              <button onClick={() => setShowUserModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            {userError && <div className="mb-3 p-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs">{userError}</div>}
            <form onSubmit={handleCreatePerson} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="What is this person's full name?"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Work Email *</label>
                <input
                  type="email"
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                  placeholder="What work email address will they sign in with?"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ERP Role *</label>
                  <select
                    value={userRole}
                    onChange={(e) => setUserRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="employee">Employee</option>
                    <option value="manager">Department Head / Manager</option>
                    <option value="general_manager">General Manager (GM)</option>
                    <option value="md">Managing Director (MD)</option>
                    <option value="marketer">Marketing / Growth Lead</option>
                    <option value="accountant">Finance / Accountant</option>
                    <option value="hr">HR</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <select
                    value={userDept}
                    onChange={(e) => setUserDept(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Select department...</option>
                    {departments.map((d) => (
                      <option key={d.code} value={d.name}>{d.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Job Title / Designation</label>
                <input
                  value={userDesignation}
                  onChange={(e) => setUserDesignation(e.target.value)}
                  placeholder="What is their role or title within the department?"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <NexaButton type="button" variant="outline" onClick={() => setShowUserModal(false)}>Cancel</NexaButton>
                <NexaButton type="submit" disabled={userSaving}>
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                  {userSaving ? "Adding..." : "Add Person"}
                </NexaButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
