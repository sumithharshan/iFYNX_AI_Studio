"use client";

import React from "react";
import { AgentType } from "@/lib/types";

export type CollabEvent = {
  id: string;
  agent: Exclude<AgentType, "auto"> | "user";
  role: "assistant" | "user" | "system";
  content: string;
  provider?: string;
  model?: string;
  status: "pending" | "streaming" | "done" | "error";
  createdAt: string;
};

type Props = {
  events: CollabEvent[];
};

export default function AgentCollaboration({ events }: Props) {
  const agents = Array.from(new Set(events.map((e) => e.agent)));

  // Build edges: sequence of agent handoffs
  const edges: Array<{ from: string; to: string; label?: string; status: string }> = [];
  for (let i = 1; i < events.length; i++) {
    const prev = events[i - 1];
    const cur = events[i];
    if (prev.agent !== cur.agent) {
      edges.push({ from: prev.agent as string, to: cur.agent as string, label: `(handoff)`, status: cur.status });
    }
  }

  return (
    <div className="w-full max-w-6xl mx-auto mb-4">
      <div className="flex items-center justify-between mb-3 gap-4">
        <div className="flex items-center gap-3">
          {agents.map((agent) => (
            <div key={agent} className="flex items-center gap-2">
              <div className="h-9 w-9 flex items-center justify-center rounded-full bg-white/6 text-sm font-semibold text-white">{String(agent).charAt(0).toUpperCase()}</div>
              <div className="text-xs text-slate-200">{agent}</div>
            </div>
          ))}
        </div>
        <div className="text-xs text-slate-400">Real-time agent collaboration</div>
      </div>

      <div className="rounded-lg border border-white/6 bg-white/[0.02] p-3">
        <div className="relative">
          <svg className="w-full h-12" viewBox={`0 0 ${Math.max(600, agents.length * 140)} 60`} preserveAspectRatio="xMidYMid meet">
            {agents.map((agent, idx) => {
              const x = 60 + idx * 140;
              return (
                <g key={agent}>
                  <circle cx={x} cy={30} r={18} fill="#0ea5a4" />
                  <text x={x} y={35} textAnchor="middle" fontSize="12" fill="#001" fontWeight={700}>{String(agent).charAt(0).toUpperCase()}</text>
                </g>
              );
            })}
            {edges.map((edge, i) => {
              const fromIdx = agents.indexOf(edge.from as any);
              const toIdx = agents.indexOf(edge.to as any);
              if (fromIdx < 0 || toIdx < 0) return null;
              const x1 = 60 + fromIdx * 140 + 18;
              const x2 = 60 + toIdx * 140 - 18;
              const y = 30;
              return (
                <g key={i}>
                  <line x1={x1} y1={y} x2={x2} y2={y} stroke="#94a3b8" strokeWidth={1.5} markerEnd="url(#arrow)" />
                  <text x={(x1 + x2) / 2} y={y - 8} textAnchor="middle" fontSize="11" fill="#94a3b8">{edge.label}</text>
                </g>
              );
            })}
            <defs>
              <marker id="arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6" fill="#94a3b8" />
              </marker>
            </defs>
          </svg>
        </div>

        <div className="mt-3 grid gap-2">
          {events.map((e) => (
            <div key={e.id} className="flex items-start gap-3">
              <div className="h-8 w-8 flex items-center justify-center rounded-full bg-white/5 text-xs font-semibold text-slate-100">{String(e.agent).charAt(0).toUpperCase()}</div>
              <div className="flex-1 text-sm">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-medium text-slate-100">{e.agent} <span className="text-xs text-slate-400 ml-2">{e.provider ? `${e.provider}` : ""}{e.model ? ` • ${e.model}` : ""}</span></div>
                  <div className={`text-xs ${e.status === "streaming" ? "text-amber-300" : "text-slate-400"}`}>{e.status}</div>
                </div>
                <div className="mt-1 text-xs text-slate-300 line-clamp-3">{e.content || (e.status === "pending" ? "(waiting...)" : "")}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
