"use client";

import React, { useState } from "react";
import { AgentType } from "@/lib/types";
import { CollabEvent } from "./AgentCollaboration";

type Props = {
  events: CollabEvent[];
};

const agentColors: Partial<Record<Exclude<AgentType, "auto">, string>> = {
  planner: "#8b5cf6",
  research: "#3b82f6",
  code: "#10b981",
  writer: "#f59e0b",
  designer: "#ec4899",
};

export default function OrchestrationFlow({ events }: Props) {
  const [expanded, setExpanded] = useState(true);

  if (events.length === 0) return null;

  // Build execution timeline
  const agents = Array.from(new Set(events.map((e) => e.agent)));
  const activeAgent = events[events.length - 1]?.agent;

  return (
    <div className="w-full max-w-6xl mx-auto mb-4">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between p-3 rounded-lg border border-white/6 bg-white/[0.02] hover:bg-white/[0.04] transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="text-sm font-semibold text-slate-100">Agent Orchestration</div>
          <div className="flex gap-1">
            {agents.map((agent) => {
              const color = agentColors[agent as Exclude<AgentType, "auto">] || "#94a3b8";
              const isActive = agent === activeAgent;
              return (
                <div
                  key={agent}
                  className={`h-2 w-6 rounded-full transition-all ${isActive ? "opacity-100" : "opacity-50"}`}
                  style={{ backgroundColor: color }}
                />
              );
            })}
          </div>
        </div>
        <div className="text-xs text-slate-400">{expanded ? "▼" : "▶"}</div>
      </button>

      {expanded && (
        <div className="mt-2 rounded-lg border border-white/6 bg-white/[0.02] p-4">
          {/* Agent flow graph */}
          <div className="mb-4">
            <div className="flex items-center justify-between">
              {agents.map((agent, idx) => {
                const color = agentColors[agent as Exclude<AgentType, "auto">] || "#94a3b8";
                const isActive = agent === activeAgent;
                return (
                  <React.Fragment key={agent}>
                    <div
                      className={`flex flex-col items-center gap-2 transition-all ${isActive ? "scale-110" : "scale-90 opacity-60"}`}
                    >
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-sm"
                        style={{ backgroundColor: color, boxShadow: isActive ? `0 0 12px ${color}` : "none" }}
                      >
                        {String(agent).charAt(0).toUpperCase()}
                      </div>
                      <div className="text-xs text-slate-200 font-medium capitalize">{agent}</div>
                    </div>
                    {idx < agents.length - 1 && (
                      <div className="flex-1 h-1 mx-2 bg-gradient-to-r from-white/20 to-white/5 rounded" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Timeline of events */}
          <div className="space-y-2 max-h-60 overflow-y-auto thin-scrollbar">
            {events.map((e, idx) => {
              const color = agentColors[e.agent as Exclude<AgentType, "auto">] || "#94a3b8";
              const preview = e.content.slice(0, 100).replace(/\n+/g, " ");
              return (
                <div key={e.id} className="flex gap-3 items-start">
                  <div className="flex flex-col items-center gap-1">
                    <div
                      className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold"
                      style={{ backgroundColor: color }}
                    >
                      {String(e.agent).charAt(0).toUpperCase()}
                    </div>
                    {idx < events.length - 1 && <div className="w-0.5 h-6 bg-white/10" />}
                  </div>
                  <div className="flex-1 text-xs">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-slate-100 capitalize">{e.agent}</span>
                      <span className={`text-xs ${e.status === "streaming" ? "text-amber-400 animate-pulse" : "text-slate-500"}`}>
                        {e.status}
                      </span>
                      {e.provider && <span className="text-slate-500">•</span>}
                      {e.provider && <span className="text-slate-400">{e.provider}</span>}
                      {e.model && <span className="text-slate-500">•</span>}
                      {e.model && <span className="text-slate-400">{e.model.split("/").pop()}</span>}
                    </div>
                    <div className="text-slate-300 text-xs line-clamp-2">{preview || "(working...)"}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
