"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { CheckCircle2, AlertTriangle, Loader2, FileText } from "lucide-react";

function AecDrawingVerifyInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const qrToken = String(params?.qrToken || "");
  const tenant = searchParams.get("tenant") || "";

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!qrToken || !tenant) {
      setError("Both qrToken and ?tenant=<slug> are required to verify this drawing.");
      setLoading(false);
      return;
    }
    fetch(`/api/erp/aec/verify/${encodeURIComponent(qrToken)}?tenant=${encodeURIComponent(tenant)}`, {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) throw new Error(json.error || "Verification failed");
        setData(json);
      })
      .catch((err) => setError(err?.message || "Failed to verify drawing"))
      .finally(() => setLoading(false));
  }, [qrToken, tenant]);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
      <div className="max-w-lg w-full rounded-3xl border border-slate-800 bg-slate-900 p-8 space-y-6">
        <div className="text-xs font-bold uppercase tracking-widest text-teal-400">
          Ofia AEC Drawing Verification
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <Loader2 className="w-4 h-4 animate-spin text-teal-400" /> Checking revision status...
          </div>
        ) : error ? (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            {error}
          </div>
        ) : (
          <>
            <div
              className={`p-5 rounded-2xl border flex items-center gap-3 ${
                data.isSafeForConstruction
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-300"
              }`}
            >
              {data.isSafeForConstruction ? (
                <CheckCircle2 className="w-7 h-7 shrink-0" />
              ) : (
                <AlertTriangle className="w-7 h-7 shrink-0" />
              )}
              <div>
                <p className="font-black text-base">
                  {data.isSafeForConstruction
                    ? "APPROVED FOR CONSTRUCTION (LATEST)"
                    : !data.isLatest
                    ? "SUPERSEDED REVISION — DO NOT BUILD"
                    : `STATUS: ${String(data.drawingStatus).toUpperCase()} (NOT AFC)`}
                </p>
                <p className="text-xs opacity-80 mt-0.5">
                  Revision {data.revCode} · Latest registered revision: {data.currentRevision}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-sm text-slate-300">
              <p><span className="text-slate-500">Project:</span> {data.projectCode} — {data.projectTitle}</p>
              <p><span className="text-slate-500">Drawing No.:</span> <span className="font-mono font-bold">{data.drawingNo}</span></p>
              <p><span className="text-slate-500">Title:</span> {data.drawingTitle}</p>
              <p><span className="text-slate-500">Discipline:</span> <span className="capitalize">{data.discipline}</span></p>
              {data.approvedBy && <p><span className="text-slate-500">Approved By:</span> {data.approvedBy}</p>}
            </div>

            {data.fileUrl && (
              <a
                href={data.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-bold"
              >
                <FileText className="w-4 h-4" /> View Drawing File
              </a>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function AecDrawingVerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
          <Loader2 className="w-5 h-5 animate-spin text-teal-400" />
        </div>
      }
    >
      <AecDrawingVerifyInner />
    </Suspense>
  );
}
