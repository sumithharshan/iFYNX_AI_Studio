"use client";

import type { PlanStep } from "@/lib/orchestrator";
import { PROVIDER_LABELS } from "@/lib/model-registry";

type Props = {
  plan: PlanStep[];
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

const agentColors: Record<string, string> = {
  planner: "#8b5cf6",
  research: "#3b82f6",
  code: "#10b981",
  writer: "#f59e0b",
  designer: "#ec4899",
};

export default function PlanPreviewModal({ plan, open, onConfirm, onCancel }: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <div className="settings-card w-full max-w-lg rounded-3xl p-6 shadow-glow sm:p-7">
        <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-700">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500" /> Team plan
        </div>
        <h2 className="mt-4 text-2xl font-semibold tracking-[-0.025em] text-slate-950">Review agent steps</h2>
        <p className="mt-2 text-sm text-slate-500">
          Multiple agents will work in sequence. Approve to start, or cancel to edit your message.
        </p>

        <ol className="mt-5 space-y-3">
          {plan.map((step, index) => (
            <li key={`${step.agent}-${index}`} className="flex gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                style={{ backgroundColor: agentColors[step.agent] || "#64748b" }}
              >
                {index + 1}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold capitalize text-slate-900">{step.agent}</span>
                  <span className="text-[11px] text-slate-500">
                    {PROVIDER_LABELS[step.provider]} · {step.model.split("/").pop()}
                  </span>
                </div>
                {step.goal ? <p className="mt-1 text-xs leading-5 text-slate-500">{step.goal}</p> : null}
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onCancel} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-100">
            Cancel
          </button>
          <button onClick={onConfirm} className="btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold">
            Run plan
          </button>
        </div>
      </div>
    </div>
  );
}
