"use client";

import React, { useState } from "react";
import { AgentType } from "@/lib/types";
import { CollabEvent } from "./AgentCollaboration";

type Props = {
  events: CollabEvent[];
};

const agentColors: Partial<Record<Exclude<AgentType, "auto">, string>> = {
  planner: "#7c3aed",
  research: "#2563eb",
  code: "#059669",
  writer: "#d97706",
  designer: "#db2777",
};

function hexToRgba(hex: string, alpha: number) {
  const int = parseInt(hex.slice(1), 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export default function OrchestrationFlow({ events }: Props) {
  const [expanded, setExpanded] = useState(true);

  if (events.length === 0) return null;

  // Build execution timeline
  const agents = Array.from(new Set(events.map((e) => e.agent)));
  const activeAgent = events[events.length - 1]?.agent;

  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-[0_18px_44px_-32px_rgba(15,23,42,0.4)]">
        {/* Header / creative toggle control */}
        <button
          onClick={() => setExpanded(!expanded)}
          className="group flex w-full items-center justify-between gap-3 bg-white/80 px-4 py-3 transition-colors hover:bg-slate-50"
        >
          <div className="flex items-center gap-3">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm text-white shadow-sm"
              style={{ background: "linear-gradient(135deg, #2563eb, #7c3aed)" }}
            >
              ⚡
            </span>
            <div className="text-left">
              <div className="text-sm font-semibold text-slate-800">Agent Orchestration</div>
              <div className="text-[11px] text-slate-400">
                {agents.length} agent{agents.length > 1 ? "s" : ""} · {events.length} step{events.length > 1 ? "s" : ""}
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 pl-2 ml-1 border-l border-slate-200">
              {agents.map((agent) => {
                const color = agentColors[agent as Exclude<AgentType, "auto">] || "#94a3b8";
                const isActive = agent === activeAgent;
                return (
                  <span
                    key={agent}
                    title={String(agent)}
                    className={`h-1.5 rounded-full transition-all ${isActive ? "w-5 opacity-100" : "w-1.5 opacity-40"}`}
                    style={{ backgroundColor: color }}
                  />
                );
              })}
            </div>
          </div>

          {/* Unique circular chevron toggle */}
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition-all duration-200 group-hover:border-blue-300 group-hover:text-blue-600 group-hover:shadow-[0_0_0_4px_rgba(37,99,235,0.08)] ${
              expanded ? "rotate-180" : "rotate-0"
            }`}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>

        {expanded && (
          <div className="border-t border-slate-100 p-4">
            {/* Agent flow graph */}
            <div className="mb-4 rounded-2xl border border-slate-100 bg-slate-50/80 px-3 py-4">
              <div className="flex items-center justify-between">
                {agents.map((agent, idx) => {
                  const color = agentColors[agent as Exclude<AgentType, "auto">] || "#94a3b8";
                  const isActive = agent === activeAgent;
                  return (
                    <React.Fragment key={agent}>
                      <div className={`flex flex-col items-center gap-1.5 transition-all ${isActive ? "scale-105" : "scale-95 opacity-60"}`}>
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-xs"
                          style={{
                            backgroundColor: color,
                            boxShadow: isActive ? `0 0 0 4px ${hexToRgba(color, 0.15)}` : "none",
                          }}
                        >
                          {String(agent).charAt(0).toUpperCase()}
                        </div>
                        <div className="text-[11px] text-slate-600 font-medium capitalize">{agent}</div>
                      </div>
                      {idx < agents.length - 1 && (
                        <div className="flex-1 h-px mx-2 bg-slate-200 relative top-[-14px]" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>

            {/* Timeline of events */}
            <div className="space-y-1.5 max-h-60 overflow-y-auto thin-scrollbar-light">
              {events.map((e, idx) => {
                const color = agentColors[e.agent as Exclude<AgentType, "auto">] || "#94a3b8";
                const preview = e.content.slice(0, 100).replace(/\n+/g, " ");
                return (
                  <div
                    key={e.id}
                    className="flex items-start gap-3 rounded-xl border-l-2 bg-slate-50/60 px-3 py-2.5 transition-colors hover:bg-slate-50"
                    style={{ borderLeftColor: color }}
                  >
                    <div className="flex flex-col items-center gap-1 pt-0.5">
                      <div
                        className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-bold"
                        style={{ backgroundColor: color }}
                      >
                        {String(e.agent).charAt(0).toUpperCase()}
                      </div>
                      {idx < events.length - 1 && <div className="w-px h-5 bg-slate-200" />}
                    </div>
                    <div className="flex-1 min-w-0 text-xs">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-semibold text-slate-800 capitalize">{e.agent}</span>
                        <span
                          className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                            e.status === "streaming"
                              ? "bg-amber-50 text-amber-600 animate-pulse"
                              : e.status === "error"
                                ? "bg-rose-50 text-rose-600"
                                : e.status === "done"
                                  ? "bg-emerald-50 text-emerald-600"
                                  : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {e.status}
                        </span>
                        {e.provider && <span className="text-slate-300">•</span>}
                        {e.provider && <span className="text-slate-400">{e.provider}</span>}
                        {e.model && <span className="text-slate-300">•</span>}
                        {e.model && <span className="text-slate-400">{e.model.split("/").pop()}</span>}
                      </div>
                      <div className="text-slate-500 text-xs line-clamp-2">{preview || "(working…)"}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
