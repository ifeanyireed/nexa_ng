"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck, Send, FileEdit } from "lucide-react";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaButton } from "@/components/nexa/NexaButton";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { formatStrategyCurrency, strategyFetch } from "@/lib/strategy-client";
import {
  QUESTION_PLACEHOLDERS,
  runPreActivationValidation,
  type PlanMode,
  type WizardDraftPayload,
} from "./wizard-types";

interface Props {
  stage: 10 | 11;
  payload: WizardDraftPayload;
  onChange: (next: WizardDraftPayload) => void;
  planMode: PlanMode;
  draftStatus: string;
  draftId: string;
  activeMissionId: string;
  amendments: any[];
  canEdit: boolean;
  isMD: boolean;
  onSubmitForReview: () => Promise<void>;
  onApproveAndActivate: (notes: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  submitting: boolean;
}

export function Stage10to11Governance({
  stage,
  payload,
  onChange,
  planMode,
  draftStatus,
  activeMissionId,
  amendments,
  canEdit,
  isMD,
  onSubmitForReview,
  onApproveAndActivate,
  onRefresh,
  submitting,
}: Props) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [approvalNotes, setApprovalNotes] = useState("");
  const [amendField, setAmendField] = useState("financial_target");
  const [amendValue, setAmendValue] = useState("");
  const [amendReason, setAmendReason] = useState("");
  const [amendMsg, setAmendMsg] = useState("");

  if (stage === 10) {
    const perf = payload.performanceRules;
    const patchPerf = (patch: Partial<WizardDraftPayload["performanceRules"]>) => {
      onChange({ ...payload, performanceRules: { ...perf, ...patch } });
    };

    return (
      <div className="space-y-6">
        <NexaCard className="p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Operational Assessment & HR Separation Policy</h3>
            <p className="text-xs text-slate-500">
              Monthly operational checkpoints are owned by department heads. HR receives approved monthly scores read-only and never approves technical/operational deliverables.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Scoring Policy Name *</label>
              <input
                disabled={!canEdit}
                value={perf.scoringPolicyName}
                onChange={(e) => patchPerf({ scoringPolicyName: e.target.value })}
                placeholder={QUESTION_PLACEHOLDERS.scoringPolicyName}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Checkpoint Ownership</label>
              <input
                readOnly
                value="Department Heads own monthly operational checkpoints"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            {[
              { key: "hrCannotApproveOperational", label: "HR cannot approve technical or operational deliverables" },
              { key: "hrReadOnlyHandoff", label: "HR receives approved monthly execution records read-only for quarterly appraisals" },
              { key: "salarySeparatedFromIncentives", label: "Keep earned base salary strictly separate from variable performance incentives" },
              { key: "requireEmployeeAcknowledgment", label: "Require employee acknowledgment & formal dispute support on checkpoints" },
              { key: "allowBlockedExceptions", label: "Support approved blocked-assignment exceptions" },
              { key: "auditDeadlineChanges", label: "Record all approved deadline changes in audit history" },
            ].map((item) => (
              <label key={item.key} className="flex items-start gap-2 p-3 rounded-xl border border-slate-200 text-xs text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={Boolean((perf as any)[item.key])}
                  onChange={(e) => patchPerf({ [item.key]: e.target.checked } as any)}
                  className="mt-0.5"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="pt-2">
            <div className="text-xs font-bold text-slate-700 mb-2">Monthly Execution Scoring Weights (%)</div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {(["deliverables", "quality", "timeliness", "reporting", "collaboration"] as const).map((k) => (
                <div key={k}>
                  <label className="block text-[11px] font-semibold text-slate-500 capitalize mb-1">{k}</label>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={perf.dimensionWeights[k]}
                    onChange={(e) =>
                      patchPerf({
                        dimensionWeights: { ...perf.dimensionWeights, [k]: Number(e.target.value || 0) },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
        </NexaCard>
      </div>
    );
  }

  // Stage 11: Consolidated Review, Approval & Activation
  const validation = runPreActivationValidation(payload);

  const proposeAmendment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMissionId || !amendReason.trim()) return;
    setAmendMsg("");
    const res = await strategyFetch("/api/erp/strategy/wizard", {
      method: "PATCH",
      body: JSON.stringify({
        action: "propose_amendment",
        missionId: activeMissionId,
        entityType: "annual_mission",
        entityId: activeMissionId,
        fieldName: amendField,
        previousValue: payload.mission.financialTarget,
        newValue: Number(amendValue || 0),
        reason: amendReason.trim(),
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setAmendMsg(j.error || "Failed to propose amendment");
      return;
    }
    setAmendValue("");
    setAmendReason("");
    setAmendMsg("Amendment submitted for MD approval.");
    await onRefresh();
  };

  const decideAmendment = async (amendmentId: string, action: "approve_amendment" | "reject_amendment") => {
    await strategyFetch("/api/erp/strategy/wizard", {
      method: "PATCH",
      body: JSON.stringify({ action, amendmentId }),
    });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Consolidated 10-Section Summary */}
      <NexaCard className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Consolidated Annual Operating Plan Review</h3>
            <p className="text-xs text-slate-500">
              Review every component before submitting for executive approval and activation.
            </p>
          </div>
          <NexaBadge variant={draftStatus === "active" ? "success" : "info"}>Status: {draftStatus}</NexaBadge>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: "Annual Target", val: formatStrategyCurrency(Number(payload.mission.financialTarget || 0), payload.mission.currency) },
            { label: "Business Lines", val: payload.businessLines.length },
            { label: "Quarterly Milestones", val: payload.milestones.length },
            { label: "Planned Campaigns", val: payload.campaigns.length },
            { label: "Dept Missions", val: payload.departmentMissions.length },
            { label: "Monthly Deliverables", val: payload.monthlyDeliverables.length },
            { label: "Staff Assignments", val: payload.assignments.length },
            { label: "Non-Financial Obj.", val: payload.objectives.length },
            { label: "Approved Campaigns", val: payload.campaigns.filter((c) => c.budgetApprovalStatus === "approved").length },
            { label: "Scoring Policy", val: payload.performanceRules.scoringPolicyName || "Not set" },
          ].map((s) => (
            <div key={s.label} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-semibold text-slate-500">{s.label}</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">{String(s.val)}</div>
            </div>
          ))}
        </div>

        {/* Validation Gate */}
        <div className="space-y-2 pt-2">
          {validation.errors.length === 0 ? (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              All 9 mandatory pre-activation validation rules passed.
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
              <div className="font-bold">Blocking Validation Errors ({validation.errors.length}):</div>
              {validation.errors.map((e, i) => (
                <div key={i}>• [Stage {e.stage}] Rule {e.rule}: {e.message}</div>
              ))}
            </div>
          )}

          {validation.warnings.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Planning Warnings ({validation.warnings.length}):
              </div>
              {validation.warnings.map((w, i) => (
                <div key={i}>• [Stage {w.stage}] {w.message}</div>
              ))}
            </div>
          )}
        </div>

        {/* Approval & Activation Controls */}
        {draftStatus !== "active" && (
          <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-slate-200">
            {canEdit && (
              <NexaButton variant="outline" disabled={submitting || !validation.valid} onClick={onSubmitForReview}>
                <Send className="w-3.5 h-3.5 mr-1.5" />
                Submit for MD Review
              </NexaButton>
            )}
            {isMD && (
              <NexaButton disabled={submitting || !validation.valid} onClick={() => setConfirmOpen(true)}>
                <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                Approve & Activate Annual Plan
              </NexaButton>
            )}
          </div>
        )}
      </NexaCard>

      {/* Ongoing Plan Management Amendments */}
      {(planMode === "ongoing_management" || draftStatus === "active") && activeMissionId && (
        <NexaCard className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileEdit className="w-4 h-4 text-indigo-600" />
            <h4 className="text-sm font-bold text-slate-900">Post-Activation Amendments & Ongoing Plan Management</h4>
          </div>
          <p className="text-xs text-slate-500">
            Activated plans are preserved as an immutable snapshot. Record any strategic target or budget change below as an audited amendment.
          </p>
          {amendMsg && <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-800 text-xs font-semibold">{amendMsg}</div>}
          <form onSubmit={proposeAmendment} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <select value={amendField} onChange={(e) => setAmendField(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="financial_target">Annual Financial Target</option>
              <option value="campaign_budget">Campaign Budget Allocation</option>
            </select>
            <input
              type="number"
              value={amendValue}
              onChange={(e) => setAmendValue(e.target.value)}
              placeholder="What new value is proposed?"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              value={amendReason}
              onChange={(e) => setAmendReason(e.target.value)}
              placeholder={QUESTION_PLACEHOLDERS.amendmentReason}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <NexaButton type="submit" size="sm">Propose Amendment</NexaButton>
          </form>

          {amendments.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {amendments.map((am) => (
                <div key={am.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-slate-800">{am.field_name}</span>
                    <span className="ml-2 text-slate-500">
                      {JSON.stringify(am.previous_value)} → {JSON.stringify(am.new_value)} · {am.reason}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <NexaBadge variant={am.approval_status === "approved" ? "success" : am.approval_status === "rejected" ? "danger" : "warning"}>
                      {am.approval_status}
                    </NexaBadge>
                    {isMD && am.approval_status === "pending" && (
                      <>
                        <button onClick={() => decideAmendment(am.id, "approve_amendment")} className="text-emerald-600 font-bold">Approve</button>
                        <button onClick={() => decideAmendment(am.id, "reject_amendment")} className="text-rose-600 font-bold">Reject</button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </NexaCard>
      )}

      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-bold">
              <Lock className="w-4 h-4 text-indigo-600" />
              Confirm Annual Operating Plan Activation
            </div>
            <p className="text-xs text-slate-600">
              Activating this plan will publish departmental missions, deliverables, and staff assignments to Manager and Employee portals and lock an immutable baseline snapshot. Subsequent changes will require audited amendments.
            </p>
            <textarea
              rows={2}
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              placeholder="Any executive approval notes for the audit trail?"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <div className="flex justify-end gap-2">
              <NexaButton variant="outline" onClick={() => setConfirmOpen(false)}>Cancel</NexaButton>
              <NexaButton
                disabled={submitting}
                onClick={async () => {
                  await onApproveAndActivate(approvalNotes);
                  setConfirmOpen(false);
                }}
              >
                {submitting ? "Activating..." : "Confirm & Activate"}
              </NexaButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
