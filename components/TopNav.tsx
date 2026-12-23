"use client";

import Link from "next/link";
import ProviderBadge from "./ProviderBadge";
import { ProviderId } from "@/lib/types";
import { BRAND } from "@/lib/brand";

export default function TopNav({
  provider,
  model,
  instructionsActive,
  fallback,
  contextTokens = 0,
  contextBudget = 12000,
  contextTrimmed = 0,
  onExport,
  onClear,
  onMenuClick,
}: {
  provider: ProviderId;
  model: string;
  instructionsActive: boolean;
  fallback: boolean;
  contextTokens?: number;
  contextBudget?: number;
  contextTrimmed?: number;
  onExport: () => void;
  onClear: () => void;
  onMenuClick?: () => void;
}) {
  const contextPct = contextBudget ? Math.min(100, Math.round((contextTokens / contextBudget) * 100)) : 0;
  const contextHot = contextPct >= 85;
  return (
    <header className="topbar-surface relative z-30 flex min-h-[68px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        {onMenuClick ? (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open chat list"
            className="btn-ghost rounded-xl p-2.5 lg:hidden"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
              <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        ) : null}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ProviderBadge provider={provider} model={provider === "auto" ? "smart routing" : model} />
            {instructionsActive ? (
              <span className="hidden rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-semibold text-violet-700 sm:inline-flex">
                Instructions active
              </span>
            ) : null}
            {fallback ? (
              <span className="hidden rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700 sm:inline-flex">
                Fallback on
              </span>
            ) : null}
            {contextTokens > 0 ? (
              <span className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold ${contextHot ? "border-rose-200 bg-rose-50 text-rose-700" : "border-slate-200 bg-slate-100 text-slate-600"}`}>
                Context ~{contextTokens.toLocaleString()} / {contextBudget.toLocaleString()}
                {contextTrimmed > 0 ? ` · ${contextTrimmed} trimmed` : ""}
              </span>
            ) : null}
          </div>
          <p className="mt-1 hidden text-[11px] font-medium tracking-wide text-slate-400 sm:block">{BRAND.productName}</p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <button onClick={onExport} className="btn-ghost hidden rounded-xl px-3.5 py-2 text-xs sm:inline-flex">
          Export
        </button>
        <button onClick={onClear} className="btn-ghost hidden rounded-xl px-3.5 py-2 text-xs sm:inline-flex">
          Clear
        </button>
        <Link href="/settings" className="btn-ghost rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900">
          Settings
        </Link>
      </div>
    </header>
  );
}
