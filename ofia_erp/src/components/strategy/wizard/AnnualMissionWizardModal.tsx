"use client";

import React, { useEffect } from "react";
import { Target, X } from "lucide-react";
import { AnnualMissionWizard } from "./AnnualMissionWizard";
import type { PlanMode } from "./wizard-types";

interface AnnualMissionWizardModalProps {
  isOpen: boolean;
  initialMode?: PlanMode;
  onClose: () => void;
}

export function AnnualMissionWizardModal({
  isOpen,
  initialMode = "initial_setup",
  onClose,
}: AnnualMissionWizardModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-slate-50 rounded-3xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-nexa-brand/10 text-nexa-brand flex items-center justify-center shrink-0">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Annual Mission Setup Wizard</h2>
              <p className="text-xs text-slate-500">
                11-stage guided planning for annual missions, business lines, campaigns, deliverables, and executive approval.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Annual Mission Setup Wizard"
            className="w-9 h-9 rounded-full border border-slate-200 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          <AnnualMissionWizard initialMode={initialMode} onClose={onClose} />
        </div>
      </div>
    </div>
  );
}
