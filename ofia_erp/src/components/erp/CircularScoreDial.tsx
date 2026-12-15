"use client";

import React from "react";

interface CircularScoreDialProps {
  score: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label: string;
  sublabel?: string;
  badgeText?: string;
  onClick?: () => void;
}

export function CircularScoreDial({
  score,
  max = 10,
  size = 112,
  strokeWidth = 9,
  color,
  label,
  sublabel,
  badgeText,
  onClick,
}: CircularScoreDialProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(max, Number(score || 0)));
  const pct = max > 0 ? clamped / max : 0;
  const dashOffset = circumference * (1 - pct);

  const resolvedColor =
    color ||
    (clamped <= 0
      ? "#94A3B8"
      : clamped >= 8
      ? "#10B981"
      : clamped >= 6.5
      ? "#1A56DB"
      : clamped >= 5
      ? "#F59E0B"
      : "#EF4444");

  return (
    <button
      type="button"
      onClick={onClick}
      className="p-4 rounded-2xl bg-slate-50/80 hover:bg-white border border-slate-100 hover:border-blue-200 hover:shadow-md transition-all flex flex-col items-center text-center gap-2.5 cursor-pointer group"
    >
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={resolvedColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-black text-slate-900 leading-none">
            {clamped > 0 ? clamped.toFixed(1) : "—"}
          </span>
          <span className="text-[10px] font-bold text-slate-400 mt-0.5">/ {max}</span>
        </div>
      </div>

      <div className="space-y-0.5 min-w-0 w-full">
        <p className="text-xs font-extrabold text-slate-800 group-hover:text-blue-700 truncate" title={label}>
          {label}
        </p>
        {sublabel && (
          <p className="text-[10px] font-semibold text-slate-400 truncate" title={sublabel}>
            {sublabel}
          </p>
        )}
        {badgeText && (
          <span className="inline-block mt-1 text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500">
            {badgeText}
          </span>
        )}
      </div>
    </button>
  );
}
