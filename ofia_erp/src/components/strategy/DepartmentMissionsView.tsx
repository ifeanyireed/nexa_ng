"use client";

import React, { useEffect, useState } from "react";
import { strategyFetch } from "@/lib/strategy-client";
import { NexaCard } from "@/components/nexa/NexaCard";
import { NexaBadge } from "@/components/nexa/NexaBadge";
import { NexaButton } from "@/components/nexa/NexaButton";
import type { PortalScope } from "./MissionControlView";

export function DepartmentMissionsView({ portalScope }: { portalScope: PortalScope }) {
  const [tab, setTab] = useState<"missions" | "directory">("missions");
  const [data, setData] = useState<any>({ departmentMissions: [], directory: [] });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await strategyFetch("/api/erp/strategy/departments");
      const j = await res.json();
      if (j.success) setData(j);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleReview = async (id: string, action: "gm_review" | "md_approve") => {
    await strategyFetch("/api/erp/strategy/departments", {
      method: "PATCH",
      body: JSON.stringify({ id, action }),
    });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex gap-2">
        <button
          onClick={() => setTab("missions")}
          className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === "missions" ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-700"}`}
        >
          Department Missions
        </button>
        <button
          onClick={() => setTab("directory")}
          className={`px-4 py-2 rounded-xl text-xs font-bold ${tab === "directory" ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-700"}`}
        >
          Department Directory
        </button>
      </div>

      <NexaCard className="p-5">
        {loading ? (
          <p className="text-xs text-slate-500">Loading departments...</p>
        ) : tab === "missions" ? (
          data.departmentMissions.length === 0 ? (
            <p className="text-xs text-slate-500">No department missions created yet.</p>
          ) : (
            <div className="space-y-3">
              {data.departmentMissions.map((m: any) => (
                <div key={m.id} className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{m.department_name}</span>
                      <NexaBadge variant={m.proposal_status === "approved" ? "success" : "warning"}>{m.proposal_status}</NexaBadge>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{m.mission_statement}</p>
                  </div>
                  <div className="flex gap-2">
                    {portalScope === "gm" && m.proposal_status === "submitted" && (
                      <NexaButton onClick={() => handleReview(m.id, "gm_review")}>Mark GM Reviewed</NexaButton>
                    )}
                    {portalScope === "md" && m.proposal_status !== "approved" && (
                      <NexaButton onClick={() => handleReview(m.id, "md_approve")}>Approve Mission</NexaButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.directory.map((d: any) => (
              <div key={d.departmentCode} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                <p className="text-sm font-bold text-slate-900">{d.departmentName}</p>
                <p className="text-xs text-slate-500 mt-1">Head: {d.headName}</p>
                <p className="text-xs text-slate-600 mt-2">
                  Deliverables: {d.approvedDeliverables}/{d.totalDeliverables} • Score: {d.executionScore}%
                </p>
              </div>
            ))}
          </div>
        )}
      </NexaCard>
    </div>
  );
}
