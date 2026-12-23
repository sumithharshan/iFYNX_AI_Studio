"use client";

import type { ReactNode } from "react";

export function MetricCard({ label, value, detail, tone = "indigo" }: { label: string; value: string | number; detail?: string; tone?: "indigo" | "emerald" | "amber" | "cyan" }) {
  const tones = { indigo: "bg-indigo-500", emerald: "bg-emerald-500", amber: "bg-amber-500", cyan: "bg-cyan-500" };
  return (
    <article className="workspace-card rounded-[5px] p-4">
      <div className={`mb-3 h-1 w-7 rounded-full ${tones[tone]}`} />
      <p className="text-2xl font-semibold tracking-[-0.04em] text-slate-950">{value}</p>
      <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      {detail ? <p className="mt-2 text-[11px] text-slate-400">{detail}</p> : null}
    </article>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex min-h-52 flex-col items-center justify-center border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center">
      <div className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-slate-100 text-slate-400">+</div>
      <h3 className="mt-4 text-sm font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Modal({ open, title, description, onClose, children, wide = false }: { open: boolean; title: string; description?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0" aria-label="Close dialog" onClick={onClose} />
      <div className={`relative max-h-[88vh] w-full overflow-y-auto rounded-[5px] border border-slate-200 bg-white shadow-2xl ${wide ? "max-w-4xl" : "max-w-lg"}`}>
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white px-5 py-4">
          <div><h2 className="text-base font-semibold text-slate-950">{title}</h2>{description ? <p className="mt-1 text-xs text-slate-500">{description}</p> : null}</div>
          <button onClick={onClose} className="btn-ghost flex h-8 w-8 items-center justify-center rounded-[5px] text-sm" aria-label="Close">×</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export const inputClass = "w-full rounded-[5px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400";
export const labelClass = "mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500";
export const primaryButton = "btn-primary inline-flex items-center justify-center rounded-[5px] px-3.5 py-2.5 text-xs font-semibold";
export const secondaryButton = "btn-ghost inline-flex items-center justify-center rounded-[5px] px-3.5 py-2.5 text-xs font-semibold";
