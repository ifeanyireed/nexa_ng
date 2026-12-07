"use client";

import React, { useState, useEffect, useCallback } from "react";
import { User } from "@/lib/erp-store";
import { useActiveTenant } from "@/lib/tenant-context";
import { useAuth } from "@/components/nexa/AuthContext";
import { hrCalendarFetch } from "@/lib/hr-calendar-client";
import { Cake, CheckCircle2, Clock, AlertCircle } from "lucide-react";

export function EmployeeBirthdayCard({ actor }: { actor: Partial<User> }) {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);

  const [dob, setDob] = useState("");
  const [status, setStatus] = useState<string>("missing");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const loadSelfBirthday = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrCalendarFetch("/api/erp/hr-calendar/birthdays", {
        tenantSlug: activeTenant?.slug,
        actor,
      });
      if (res.self) {
        setDob(res.self.dateOfBirth || "");
        setStatus(res.self.birthdayStatus || "missing");
      } else if (Array.isArray(res.records)) {
        const me = res.records.find((r: any) => r.id === actor.id || r.email === actor.email);
        if (me) {
          setDob(me.dateOfBirth || "");
          setStatus(me.birthdayStatus || "missing");
        }
      }
    } catch {
      // ignore initial load error if tenant not yet resolved
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.slug, actor?.id, actor?.email]);

  useEffect(() => {
    if (actor?.id || actor?.email) loadSelfBirthday();
  }, [loadSelfBirthday, actor?.id, actor?.email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const res = await hrCalendarFetch("/api/erp/hr-calendar/birthdays", {
        method: "POST",
        tenantSlug: activeTenant?.slug,
        actor,
        body: { dateOfBirth: dob },
      });
      setStatus(res.birthdayStatus || "pending_verification");
      setFeedback({ type: "ok", msg: "Date of birth submitted for HR verification." });
    } catch (err: any) {
      setFeedback({ type: "err", msg: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-6 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <Cake className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">My Birthday Information</h3>
            <p className="text-xs text-slate-500">Used for HR verification and official company birthday celebrations.</p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
            status === "approved"
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : status === "pending_verification"
              ? "bg-amber-50 text-amber-700 border border-amber-200"
              : "bg-slate-100 text-slate-600 border border-slate-200"
          }`}
        >
          {status === "approved" && <CheckCircle2 className="w-3.5 h-3.5" />}
          {status === "pending_verification" && <Clock className="w-3.5 h-3.5" />}
          {status === "rejected" && <AlertCircle className="w-3.5 h-3.5" />}
          {status.replace(/_/g, " ").toUpperCase()}
        </span>
      </div>

      {feedback && (
        <div className={`mb-3 p-2.5 rounded-lg text-xs font-medium ${feedback.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
          {feedback.msg}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-400">Loading birthday status...</p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Date of Birth</label>
            <input
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              required
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50"
          >
            {saving ? "Submitting..." : status === "approved" ? "Request DOB Update" : "Submit for HR Verification"}
          </button>
        </form>
      )}
    </div>
  );
}
