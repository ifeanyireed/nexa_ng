"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import { ArrowUpRight, Inbox } from "lucide-react";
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
  const [busyId, setBusyId] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const r = await strategyFetch(`/api/erp/strategy/inbox?scope=${encodeURIComponent(portalScope)}`);
      const j = await r.json();
      if (j?.success) setInbox(j);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [portalScope]);

  const runAction = async (id: string, url: string, body: any) => {
    setBusyId(id);
    try {
      await strategyFetch(url, { method: "PATCH", body: JSON.stringify(body) });
      await load();
    } finally {
      setBusyId("");
    }
  };

  const getBucketHref = (key: string) => {
    if (key === "proposals") return "/erp/strategy/departments";
    if (key === "checkpoints") return portalScope === "manager" ? "/erp/manager/strategy/checkpoints" : "/erp/strategy/checkpoints";
    if (key === "claims") return "/erp/strategy/field-ops";
    if (portalScope === "employee") return "/erp/employee/strategy";
    if (portalScope === "manager") return "/erp/manager/strategy";
    return "/erp/strategy/deliverables";
  };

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
              <div className="flex items-center gap-2">
                <NexaBadge variant={b.count > 0 ? "warning" : "neutral"}>{b.count}</NexaBadge>
                <Link href={getBucketHref(b.key)} aria-label={`Open ${b.label}`} title="Open" className="text-indigo-600 hover:text-indigo-800 inline-flex items-center">
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
            {(!b.items || b.items.length === 0) ? (
              <p className="text-xs text-slate-400">No pending items in this queue.</p>
            ) : (
              <ul className="space-y-2">
                {b.items.map((item: any) => (
                  <li key={item.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <Link href={getBucketHref(b.key)} className="font-semibold text-slate-800 hover:text-indigo-600 truncate flex-1 min-w-0">
                      {item.title || item.department_name || item.employee_name || item.id}
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {b.key === "proposals" && portalScope === "gm" && (
                        <NexaButton
                          disabled={busyId === item.id}
                          onClick={() => runAction(item.id, "/api/erp/strategy/departments", { id: item.id, action: "gm_review" })}
                        >
                          Review
                        </NexaButton>
                      )}
                      {b.key === "awaiting_review" && (portalScope === "manager" || portalScope === "gm") && (
                        <>
                          <NexaButton
                            disabled={busyId === item.id}
                            onClick={() => runAction(item.id, "/api/erp/strategy/deliverables", { id: item.id, status: "approved" })}
                          >
                            Approve
                          </NexaButton>
                          <NexaButton
                            variant="outline"
                            disabled={busyId === item.id}
                            onClick={() => runAction(item.id, "/api/erp/strategy/deliverables", { id: item.id, status: "changes_requested" })}
                          >
                            Return
                          </NexaButton>
                        </>
                      )}
                      {b.key === "claims" && portalScope === "gm" && (
                        <NexaButton
                          disabled={busyId === item.id}
                          onClick={() => runAction(item.id, "/api/erp/strategy/field-ops", { id: item.id, kind: "claim", status: "gm_approved" })}
                        >
                          Approve & AP
                        </NexaButton>
                      )}
                      {(b.key === "new" || b.key === "approaching" || b.key === "changes") && portalScope === "employee" && (
                        <NexaButton
                          disabled={busyId === item.id}
                          onClick={() => runAction(item.id, "/api/erp/strategy/deliverables", { id: item.id, status: "submitted_for_review" })}
                        >
                          Submit
                        </NexaButton>
                      )}
                      <Link href={getBucketHref(b.key)} aria-label="Open" title="Open" className="text-slate-400 hover:text-indigo-600">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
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
