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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="panel-surface w-full max-w-lg rounded-3xl border border-white/10 p-6 shadow-glow">
        <p className="text-xs font-medium uppercase tracking-[0.28em] text-blue-300">Team plan</p>
        <h2 className="mt-2 text-xl font-semibold text-white">Review agent steps</h2>
        <p className="mt-2 text-sm text-slate-400">
          Multiple agents will work in sequence. Approve to start, or cancel to edit your message.
        </p>

        <ol className="mt-5 space-y-3">
          {plan.map((step, index) => (
            <li key={`${step.agent}-${index}`} className="flex gap-3 rounded-2xl border border-white/8 bg-slate-950/60 p-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                style={{ backgroundColor: agentColors[step.agent] || "#64748b" }}
              >
                {index + 1}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold capitalize text-white">{step.agent}</span>
                  <span className="text-[11px] text-slate-500">
                    {PROVIDER_LABELS[step.provider]} · {step.model.split("/").pop()}
                  </span>
                </div>
                {step.goal ? <p className="mt-1 text-xs leading-5 text-slate-400">{step.goal}</p> : null}
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onCancel} className="rounded-2xl border border-white/10 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/5">
            Cancel
          </button>
          <button onClick={onConfirm} className="btn-primary rounded-2xl px-5 py-2.5 text-sm font-semibold">
            Run plan
          </button>
        </div>
      </div>
    </div>
  );
}
