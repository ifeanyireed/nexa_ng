"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { Target, ArrowUpRight } from "lucide-react";

export function CrmMissionTargetsPanel() {
  const [deliverables, setDeliverables] = useState<any[]>([]);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let active = true;
    strategyFetch("/api/erp/strategy/deliverables")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!active || !j?.success) return;
        const growthItems = (j.deliverables || []).filter(
          (d: any) =>
            d.crm_campaign_id ||
            String(d.department_code || "").toLowerCase().includes("growth") ||
            String(d.department_code || "").toLowerCase().includes("sales")
        );
        if (growthItems.length > 0) {
          setDeliverables(growthItems.slice(0, 4));
          setVisible(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!visible) return null;

  return (
    <NexaCard className="p-4 border-indigo-200 bg-indigo-50/30">
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">Mission-Linked Sales & Campaign Targets</h3>
        </div>
        <Link href="/erp/strategy/deliverables" className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1">
          Strategy & Ops <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {deliverables.map((d) => (
          <div key={d.id} className="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between text-xs">
            <div className="min-w-0 pr-2">
              <p className="font-bold text-slate-900 truncate">{d.title}</p>
              <p className="text-slate-500">
                Owner: {d.accountable_owner_name || d.accountable_owner_id} • Due {String(d.due_date || "").slice(0, 10)}
              </p>
            </div>
            <NexaBadge variant={d.status === "approved" ? "success" : "warning"}>{d.status}</NexaBadge>
          </div>
        ))}
      </div>
    </NexaCard>
  );
}
