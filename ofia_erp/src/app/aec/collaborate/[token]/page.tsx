"use client";

import React, { Suspense, useEffect, useState, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Loader2, Send, AlertTriangle } from "lucide-react";

function AecCollaborateInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const token = String(params?.token || "");
  const tenant = searchParams.get("tenant") || "";

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [subject, setSubject] = useState("");
  const [question, setQuestion] = useState("");
  const [subTitle, setSubTitle] = useState("");
  const [grossValuation, setGrossValuation] = useState("");

  const load = useCallback(async () => {
    if (!token || !tenant) {
      setError("Missing collaborator token or ?tenant=<slug>.");
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/erp/aec/external/${encodeURIComponent(token)}?tenant=${encodeURIComponent(tenant)}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Invalid link");
      setData(json);
    } catch (err: any) {
      setError(err?.message || "Failed to load collaborator portal");
    } finally {
      setLoading(false);
    }
  }, [token, tenant]);

  useEffect(() => {
    load();
  }, [load]);

  const submitAction = async (payload: Record<string, any>, successLabel: string) => {
    setMsg(null);
    const res = await fetch(
      `/api/erp/aec/external/${encodeURIComponent(token)}?tenant=${encodeURIComponent(tenant)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    const json = await res.json();
    if (res.ok && json.success) {
      setMsg(successLabel);
      await load();
    } else {
      setMsg(json.error || "Submission failed");
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-teal-400">
              Ofia AEC External Collaborator Portal
            </p>
            <h1 className="text-2xl font-black mt-1">
              {data?.project ? `${data.project.code} — ${data.project.title}` : "Project Workspace"}
            </h1>
          </div>
          {data?.collaborator && (
            <div className="text-right text-xs text-slate-400">
              <p className="font-bold text-white">{data.collaborator.name}</p>
              <p className="capitalize">{data.collaborator.type}</p>
            </div>
          )}
        </div>

        {loading && (
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <Loader2 className="w-4 h-4 animate-spin text-teal-400" /> Loading project workspace...
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" /> {error}
          </div>
        )}

        {msg && (
          <div className="p-4 rounded-2xl bg-teal-500/10 border border-teal-500/30 text-teal-300 text-sm font-semibold">
            {msg}
          </div>
        )}

        {!loading && data && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
              <h2 className="font-bold text-sm">Submit Request for Information (RFI)</h2>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="RFI Subject"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm"
              />
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Technical clarification needed..."
                rows={3}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  submitAction({ action: "rfi", subject, question }, "RFI submitted to consultant team.");
                  setSubject("");
                  setQuestion("");
                }}
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-sm font-bold inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> Submit RFI
              </button>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
              <h2 className="font-bold text-sm">Submit Submittal / Valuation</h2>
              <div className="flex gap-2">
                <input
                  value={subTitle}
                  onChange={(e) => setSubTitle(e.target.value)}
                  placeholder="Shop drawing / material sample"
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    submitAction({ action: "submittal", title: subTitle }, "Submittal uploaded for review.");
                    setSubTitle("");
                  }}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                >
                  Send Submittal
                </button>
              </div>
              <div className="flex gap-2 pt-2">
                <input
                  type="number"
                  value={grossValuation}
                  onChange={(e) => setGrossValuation(e.target.value)}
                  placeholder="Gross Valuation Claim (NGN)"
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    submitAction(
                      { action: "valuation", grossValuation: Number(grossValuation || 0) },
                      "Valuation submitted for QS verification."
                    );
                    setGrossValuation("");
                  }}
                  className="px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-bold"
                >
                  Claim IPC
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AecCollaboratePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
          <Loader2 className="w-5 h-5 animate-spin text-teal-400" />
        </div>
      }
    >
      <AecCollaborateInner />
    </Suspense>
  );
}
