"use client";

import React, { useState, useEffect, useCallback } from "react";
import { BusinessShell } from "@/components/business/BusinessShell";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { HrCalendarGrid } from "@/components/erp/HrCalendarGrid";
import { useERPStore } from "@/lib/erp-store";
import { useActiveTenant } from "@/lib/tenant-context";
import { useAuth } from "@/components/nexa/AuthContext";
import { hrCalendarFetch, useSignedInERPUser } from "@/lib/hr-calendar-client";
import { Clock, Users } from "lucide-react";

export default function EmployeeCalendarPage() {
  const { user: authUser } = useAuth();
  const { activeTenant } = useActiveTenant(authUser?.email);
  const { users } = useERPStore();
  const actor = useSignedInERPUser(users);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [calMode, setCalMode] = useState<"month" | "annual">("month");
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrCalendarFetch(`/api/erp/hr-calendar/events?year=${year}`, {
        tenantSlug: activeTenant?.slug,
        actor,
      });
      setEvents(res.events || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [year, activeTenant?.slug, actor?.id]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  return (
    <BusinessShell
      title="My HR Calendar"
      subtitle="Company-wide events, public holidays, departmental programmes, and activities assigned to you."
    >
      {error && <div className="mb-4 p-3 rounded-lg bg-rose-50 text-rose-700 text-sm">{error}</div>}

      <div className="space-y-6">
        <HrCalendarGrid
          year={year}
          month={month}
          mode={calMode}
          events={events}
          canManage={false}
          onMonthChange={(y, m) => {
            setYear(y);
            setMonth(m);
          }}
          onModeChange={setCalMode}
        />

        <NexaCard className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold">Permitted Events ({events.length})</h3>
            {loading && <span className="text-xs text-[var(--nexa-text-secondary)]">Syncing...</span>}
          </div>
          {events.length === 0 ? (
            <p className="text-xs text-[var(--nexa-text-secondary)]">No published HR events for {year}.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {events.map((ev) => (
                <div key={ev.id} className="p-3 rounded-lg border border-[var(--nexa-border)] bg-[var(--nexa-bg-surface)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      style={{ backgroundColor: `${ev.categoryColor || "#2563EB"}1A`, color: ev.categoryColor || "#2563EB", borderColor: `${ev.categoryColor || "#2563EB"}40` }}
                      className="px-2 py-0.5 rounded-full text-[11px] font-bold border"
                    >
                      {ev.categoryLabel || ev.category.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs font-mono text-[var(--nexa-text-secondary)]">{ev.startDate}</span>
                  </div>
                  <div className="font-bold text-sm">{ev.title}</div>
                  {ev.resolvedTags && ev.resolvedTags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {ev.resolvedTags.map((t: any) => (
                        <span
                          key={t.name}
                          style={{ backgroundColor: `${t.color}20`, color: t.color, borderColor: `${t.color}40` }}
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold border"
                        >
                          {t.name}
                        </span>
                      ))}
                    </div>
                  )}
                  {ev.description && <p className="text-xs text-[var(--nexa-text-secondary)]">{ev.description}</p>}
                  <div className="text-[11px] text-[var(--nexa-text-secondary)] flex items-center gap-3">
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {ev.startDate} → {ev.endDate}</span>
                    <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {ev.visibility.replace(/_/g, " ")}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </NexaCard>
      </div>
    </BusinessShell>
  );
}
