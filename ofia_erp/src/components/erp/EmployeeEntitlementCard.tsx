"use client";

import React, { useState, useEffect, useCallback } from "react";
import { User } from "@/lib/erp-store";
import { useActiveTenant } from "@/lib/tenant-context";
import { useAuth } from "@/components/nexa/AuthContext";
import { hrCalendarFetch } from "@/lib/hr-calendar-client";
import { Calendar } from "lucide-react";

export function EmployeeEntitlementCard({ actor }: { actor: Partial<User> }) {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);

  const [summary, setSummary] = useState<any>(null);
  const [annualBalance, setAnnualBalance] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadEntitlement = useCallback(async () => {
    setLoading(true);
    try {
      const targetParam = actor?.id ? `&employeeId=${encodeURIComponent(actor.id)}` : "";
      const res = await hrCalendarFetch(`/api/erp/hr-calendar/leave/entitlements?year=${new Date().getFullYear()}${targetParam}`, {
        tenantSlug: activeTenant?.slug,
        actor,
      });
      setSummary(res.entitlementSummary || null);
      const ann = (res.balances || []).find((b: any) => b.leaveType === "annual") || null;
      setAnnualBalance(ann);
      setHistory(res.history || []);
    } catch {
      // ignore if tenant not yet resolved
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.slug, actor?.id]);

  useEffect(() => {
    if (actor?.id || actor?.email) loadEntitlement();
  }, [loadEntitlement, actor?.id, actor?.email]);

  return (
    <div className="mt-6 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
      <div className="flex items-center gap-2.5 mb-4">
        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
          <Calendar className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">Annual Leave Entitlement & Balance</h3>
          <p className="text-xs text-slate-500">Assigned entitlement group, adjustments, and live leave usage (read-only).</p>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-slate-400">Loading leave entitlement...</p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <div className="text-slate-500 font-semibold">Group</div>
              <div className="font-bold text-slate-900 mt-0.5">{summary?.groupName || "Default"}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <div className="text-slate-500 font-semibold">Base / Adj</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {summary?.baseAnnualDays ?? 20}d ({summary?.percentageAdjustment ?? 0}%)
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <div className="text-slate-500 font-semibold">Final Entitlement</div>
              <div className="font-black text-blue-700 mt-0.5">{summary?.finalAnnualEntitlement ?? 20} days</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <div className="text-slate-500 font-semibold">Approved Used</div>
              <div className="font-bold text-slate-900 mt-0.5">{annualBalance?.usedDays ?? 0} days</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <div className="text-slate-500 font-semibold">Pending</div>
              <div className="font-bold text-amber-700 mt-0.5">{annualBalance?.pendingDays ?? 0} days</div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200/70">
              <div className="text-emerald-700 font-semibold">Available Balance</div>
              <div className="font-black text-emerald-800 mt-0.5">{annualBalance?.availableBalance ?? 0} days</div>
            </div>
          </div>

          {history.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Recent Leave History</h4>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {history.slice(0, 6).map((h: any) => (
                  <div key={h.id} className="text-xs flex items-center justify-between p-2 rounded-lg border border-slate-100 bg-slate-50/50">
                    <span className="font-semibold uppercase">{h.leave_type} · {String(h.start_date).slice(0, 10)} → {String(h.end_date).slice(0, 10)} ({h.days_count}d)</span>
                    <span className="text-[11px] font-bold uppercase text-slate-600">{h.status} ({h.leave_classification})</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
