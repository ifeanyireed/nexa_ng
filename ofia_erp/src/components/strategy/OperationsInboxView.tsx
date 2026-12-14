"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { ArrowRight, Inbox } from "lucide-react";
import type { PortalScope } from "./MissionControlView";

export function OperationsInboxWidget({ portalScope }: { portalScope: PortalScope }) {
  const [inbox, setInbox] = useState<any>(null);

  useEffect(() => {
    let active = true;
    strategyFetch(`/api/erp/strategy/inbox?scope=${encodeURIComponent(portalScope)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (active && j?.success) setInbox(j);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [portalScope]);

  const targetHref =
    portalScope === "gm"
      ? "/erp/strategy/inbox"
      : portalScope === "manager"
      ? "/erp/manager/strategy"
      : "/erp/employee/strategy";

  return (
    <NexaCard className="p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Inbox className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">
            {portalScope === "employee" ? "My Mission Inbox" : "My Operations Inbox"}
          </h3>
        </div>
        <NexaBadge variant={inbox?.totalActions > 0 ? "warning" : "success"}>
          {inbox?.totalActions ?? 0} actions
        </NexaBadge>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(inbox?.buckets || []).map((b: any) => (
          <Link
            key={b.key}
            href={targetHref}
            className="p-3 rounded-xl border border-slate-200 hover:border-indigo-300 bg-slate-50/70 transition no-underline"
          >
            <p className="text-[11px] font-semibold text-slate-500">{b.label}</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{b.count}</p>
          </Link>
        ))}
      </div>
    </NexaCard>
  );
}

export function OperationsInboxView({ portalScope }: { portalScope: PortalScope }) {
  const [inbox, setInbox] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    strategyFetch(`/api/erp/strategy/inbox?scope=${encodeURIComponent(portalScope)}`)
      .then((r) => r.json())
      .then((j) => {
        if (active && j?.success) setInbox(j);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [portalScope]);

  if (loading) {
    return <div className="p-6 text-sm text-slate-500 animate-pulse">Loading Operations Inbox...</div>;
  }

  return (
    <div className="space-y-6">
      <OperationsInboxWidget portalScope={portalScope} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(inbox?.buckets || []).map((b: any) => (
          <NexaCard key={b.key} className="p-5">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-slate-900">{b.label}</h4>
              <NexaBadge variant={b.count > 0 ? "warning" : "neutral"}>{b.count}</NexaBadge>
            </div>
            {(!b.items || b.items.length === 0) ? (
              <p className="text-xs text-slate-400">No pending items in this queue.</p>
            ) : (
              <ul className="space-y-2">
                {b.items.map((item: any) => (
                  <li key={item.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 truncate">
                      {item.title || item.department_name || item.employee_name || item.id}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </li>
                ))}
              </ul>
            )}
          </NexaCard>
        ))}
      </div>
    </div>
  );
}
