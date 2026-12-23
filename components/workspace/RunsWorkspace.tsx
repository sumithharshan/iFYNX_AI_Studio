"use client";

import { useEffect, useState } from "react";
import WorkspaceShell from "../WorkspaceShell";
import { useWorkspaceData } from "@/lib/workspace-store";
import { executeWorkflow } from "@/lib/workspace-workflow-runtime";
import type { WorkflowRun } from "@/lib/workspace-types";
import { EmptyState, MetricCard, primaryButton, secondaryButton } from "./WorkspaceElements";

function duration(run: WorkflowRun) {
  if (!run.durationMs) return "—";
  return run.durationMs < 1000 ? `${run.durationMs}ms` : `${(run.durationMs / 1000).toFixed(1)}s`;
}

export default function RunsWorkspace() {
  const { data, update } = useWorkspaceData();
  const [selectedId, setSelectedId] = useState("");
  const [filter, setFilter] = useState("all");
  const [resuming, setResuming] = useState(false);
  useEffect(() => { if (!selectedId && data.runs[0]) setSelectedId(data.runs[0].id); }, [data.runs, selectedId]);
  const runs = data.runs.filter((run) => filter === "all" || run.status === filter);
  const selected = data.runs.find((run) => run.id === selectedId) || runs[0] || null;

  function persistRun(run: WorkflowRun, usage?: Parameters<Parameters<typeof executeWorkflow>[0]["onUpdate"]>[1]) {
    update("run.updated", "workflow_run", `${run.workflowName}: ${run.status}`, (workspace) => {
      workspace.runs = workspace.runs.map((item) => item.id === run.id ? run : item);
      if (usage) workspace.usage.unshift(usage);
    }, run.id);
  }

  async function approveRun() {
    if (!selected) return;
    const workflow = data.workflows.find((item) => item.id === selected.workflowId);
    if (!workflow) return;
    setResuming(true);
    try { await executeWorkflow({ workflow, input: selected.input, agents: data.agents, collections: data.collections, documents: data.documents, existingRun: selected, approveCurrent: true, onUpdate: persistRun }); }
    finally { setResuming(false); }
  }

  async function retryRun() {
    if (!selected) return;
    const workflow = data.workflows.find((item) => item.id === selected.workflowId);
    if (!workflow) return;
    setResuming(true);
    try { await executeWorkflow({ workflow, input: selected.input, agents: data.agents, collections: data.collections, documents: data.documents, onUpdate: (run, usage) => {
      update("run.retried", "workflow_run", `Retried ${run.workflowName}`, (workspace) => { const exists = workspace.runs.some((item) => item.id === run.id); workspace.runs = exists ? workspace.runs.map((item) => item.id === run.id ? run : item) : [run, ...workspace.runs]; if (usage) workspace.usage.unshift(usage); }, run.id); setSelectedId(run.id);
    }}); } finally { setResuming(false); }
  }

  function removeRun() {
    if (!selected || !window.confirm("Delete this run record?")) return;
    update("run.deleted", "workflow_run", `Deleted run for ${selected.workflowName}`, (workspace) => workspace.runs = workspace.runs.filter((run) => run.id !== selected.id), selected.id);
    setSelectedId("");
  }

  function exportRun() {
    if (!selected) return;
    const blob = new Blob([JSON.stringify(selected, null, 2)], { type: "application/json" }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `${selected.workflowName.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-run.json`; link.click(); URL.revokeObjectURL(link.href);
  }

  return <WorkspaceShell eyebrow="Operations" title="Runs" description="Inspect workflow execution, provider handoffs, outputs, failures, token estimates, and approval checkpoints from one operational timeline.">
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Total runs" value={data.runs.length} /><MetricCard label="Completed" value={data.runs.filter((run) => run.status === "completed").length} tone="emerald" /><MetricCard label="Approvals" value={data.runs.filter((run) => run.status === "approval").length} tone="amber" /><MetricCard label="Failed" value={data.runs.filter((run) => run.status === "failed").length} tone="cyan" /></div>
    <div className="grid min-h-[600px] gap-4 xl:grid-cols-[300px_minmax(0,1fr)]"><aside className="settings-card rounded-[5px] p-3"><select value={filter} onChange={(e) => setFilter(e.target.value)} className="mb-3 w-full rounded-[5px] border border-slate-200 bg-white px-3 py-2 text-xs"><option value="all">All statuses</option><option value="running">Running</option><option value="approval">Approval</option><option value="completed">Completed</option><option value="failed">Failed</option></select><div className="space-y-1">{runs.map((run) => <button key={run.id} onClick={() => setSelectedId(run.id)} className={`w-full rounded-[5px] border px-3 py-2.5 text-left ${selected?.id === run.id ? "border-indigo-200 bg-indigo-50" : "border-transparent hover:bg-slate-50"}`}><div className="flex items-center gap-2"><i className={`h-1.5 w-1.5 rounded-full ${run.status === "completed" ? "bg-emerald-500" : run.status === "failed" ? "bg-rose-500" : run.status === "approval" ? "bg-amber-500" : "bg-indigo-500"}`} /><span className="truncate text-xs font-semibold text-slate-800">{run.workflowName}</span></div><p className="mt-1 text-[9px] capitalize text-slate-400">{run.status} · {new Date(run.startedAt).toLocaleString()}</p></button>)}{!runs.length ? <p className="py-8 text-center text-xs text-slate-400">No runs match this filter.</p> : null}</div></aside>
    {!selected ? <EmptyState title="No run selected" description="Execute a workflow to create detailed operational logs." /> : <section className="settings-card rounded-[5px] p-5"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4"><div><p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-indigo-600">Run details</p><h2 className="mt-1 text-lg font-semibold text-slate-950">{selected.workflowName}</h2><p className="mt-1 text-[10px] capitalize text-slate-400">{selected.status} · {duration(selected)} · ~{selected.tokenEstimate.toLocaleString()} tokens</p></div><div className="flex gap-2">{selected.status === "approval" ? <button onClick={approveRun} disabled={resuming} className={primaryButton}>{resuming ? "Continuing…" : "Approve & continue"}</button> : null}{selected.status === "failed" || selected.status === "completed" ? <button onClick={retryRun} disabled={resuming} className={secondaryButton}>Retry</button> : null}<button onClick={exportRun} className={secondaryButton}>Export</button></div></div><div className="mt-4 rounded-[5px] border border-slate-200 bg-slate-50 p-3"><p className="text-[9px] font-semibold uppercase text-slate-400">Input</p><p className="mt-2 text-xs leading-5 text-slate-600 whitespace-pre-wrap">{selected.input}</p></div><div className="mt-4 space-y-2">{selected.steps.map((step, index) => <article key={step.id} className="rounded-[5px] border border-slate-200 p-3"><div className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-slate-900 text-[8px] font-bold text-white">{index + 1}</span><span className="flex-1 text-xs font-semibold text-slate-800">{step.name}</span><span className={`rounded-[5px] px-2 py-1 text-[8px] font-semibold uppercase ${step.status === "completed" ? "bg-emerald-50 text-emerald-700" : step.status === "failed" ? "bg-rose-50 text-rose-700" : step.status === "approval" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500"}`}>{step.status}</span></div>{step.provider ? <p className="mt-2 text-[9px] text-slate-400">{step.provider} · {step.model}</p> : null}{step.output ? <div className="mt-2 max-h-48 overflow-y-auto border-l-2 border-slate-200 pl-3 text-[11px] leading-5 text-slate-600 whitespace-pre-wrap">{step.output}</div> : null}</article>)}</div>{selected.output ? <div className="mt-4 rounded-[5px] border border-indigo-100 bg-indigo-50/50 p-4"><p className="text-[9px] font-semibold uppercase text-indigo-600">Final output</p><p className="mt-2 text-xs leading-5 text-slate-700 whitespace-pre-wrap">{selected.output}</p></div> : null}<div className="mt-5 border-t border-slate-100 pt-4"><button onClick={removeRun} className="text-xs font-semibold text-rose-600">Delete run record</button></div></section>}</div>
  </WorkspaceShell>;
}
