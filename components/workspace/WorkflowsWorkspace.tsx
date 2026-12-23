"use client";

import { useEffect, useMemo, useState } from "react";
import WorkspaceShell from "../WorkspaceShell";
import { uid } from "@/lib/storage";
import { useWorkspaceData } from "@/lib/workspace-store";
import { executeWorkflow } from "@/lib/workspace-workflow-runtime";
import type { WorkflowStep, WorkspaceWorkflow } from "@/lib/workspace-types";
import { EmptyState, MetricCard, Modal, inputClass, labelClass, primaryButton, secondaryButton } from "./WorkspaceElements";

function createWorkflow(): WorkspaceWorkflow {
  const createdAt = new Date().toISOString();
  return { id: uid("workflow"), name: "Untitled workflow", description: "", status: "draft", trigger: { type: "manual" }, steps: [], createdAt, updatedAt: createdAt };
}

function createStep(type: WorkflowStep["type"], agentId?: string): WorkflowStep {
  return { id: uid("step"), name: type === "agent" ? "Agent task" : type === "approval" ? "Human approval" : "Condition", type, agentId, instructions: type === "approval" ? "Review the result and approve before continuing." : "", retries: 1, timeoutSeconds: 120, condition: type === "condition" ? "contains:approved" : undefined };
}

export default function WorkflowsWorkspace() {
  const { data, update } = useWorkspaceData();
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<WorkspaceWorkflow | null>(null);
  const [query, setQuery] = useState("");
  const [runModal, setRunModal] = useState(false);
  const [runInput, setRunInput] = useState("Describe the outcome this workflow should produce.");
  const [running, setRunning] = useState(false);
  const [runStatus, setRunStatus] = useState("");
  const [draggedStepId, setDraggedStepId] = useState("");

  useEffect(() => { if (!selectedId && data.workflows[0]) setSelectedId(data.workflows[0].id); }, [data.workflows, selectedId]);
  useEffect(() => { const workflow = data.workflows.find((item) => item.id === selectedId); setDraft(workflow ? structuredClone(workflow) : null); }, [selectedId, data.workflows]);

  const visible = data.workflows.filter((workflow) => `${workflow.name} ${workflow.description}`.toLowerCase().includes(query.toLowerCase()));
  const activeRuns = data.runs.filter((run) => run.status === "running" || run.status === "approval").length;
  const completedRuns = data.runs.filter((run) => run.status === "completed").length;
  const successRate = data.runs.length ? Math.round((completedRuns / data.runs.length) * 100) : 0;
  const runCounts = useMemo(() => new Map(data.workflows.map((workflow) => [workflow.id, data.runs.filter((run) => run.workflowId === workflow.id).length])), [data.workflows, data.runs]);

  function addWorkflow() {
    const workflow = createWorkflow();
    update("workflow.created", "workflow", `Created ${workflow.name}`, (workspace) => workspace.workflows.unshift(workflow), workflow.id);
    setSelectedId(workflow.id);
  }

  function saveWorkflow() {
    if (!draft) return;
    const saved = { ...draft, name: draft.name.trim() || "Untitled workflow", updatedAt: new Date().toISOString() };
    update("workflow.updated", "workflow", `Updated ${saved.name}`, (workspace) => workspace.workflows = workspace.workflows.map((workflow) => workflow.id === saved.id ? saved : workflow), saved.id);
  }

  function duplicateWorkflow() {
    if (!draft) return;
    const createdAt = new Date().toISOString();
    const copy = { ...structuredClone(draft), id: uid("workflow"), name: `${draft.name} copy`, status: "draft" as const, steps: draft.steps.map((step) => ({ ...step, id: uid("step") })), createdAt, updatedAt: createdAt };
    update("workflow.duplicated", "workflow", `Duplicated ${draft.name}`, (workspace) => workspace.workflows.unshift(copy), copy.id);
    setSelectedId(copy.id);
  }

  function deleteWorkflow() {
    if (!draft || !window.confirm(`Delete ${draft.name}? Run history will be retained.`)) return;
    update("workflow.deleted", "workflow", `Deleted ${draft.name}`, (workspace) => workspace.workflows = workspace.workflows.filter((workflow) => workflow.id !== draft.id), draft.id);
    setSelectedId(data.workflows.find((workflow) => workflow.id !== draft.id)?.id || "");
  }

  function addStep(type: WorkflowStep["type"]) {
    if (!draft) return;
    setDraft({ ...draft, steps: [...draft.steps, createStep(type, type === "agent" ? data.agents.find((agent) => agent.enabled)?.id : undefined)] });
  }

  function updateStep(id: string, changes: Partial<WorkflowStep>) {
    if (!draft) return;
    setDraft({ ...draft, steps: draft.steps.map((step) => step.id === id ? { ...step, ...changes } : step) });
  }

  function moveStep(id: string, direction: -1 | 1) {
    if (!draft) return;
    const index = draft.steps.findIndex((step) => step.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= draft.steps.length) return;
    const steps = [...draft.steps];
    [steps[index], steps[target]] = [steps[target], steps[index]];
    setDraft({ ...draft, steps });
  }

  function dropStep(targetId: string) {
    if (!draft || !draggedStepId || draggedStepId === targetId) return;
    const steps = [...draft.steps];
    const from = steps.findIndex((step) => step.id === draggedStepId);
    const to = steps.findIndex((step) => step.id === targetId);
    const [moved] = steps.splice(from, 1);
    steps.splice(to, 0, moved);
    setDraft({ ...draft, steps });
    setDraggedStepId("");
  }

  function exportWorkflow() {
    if (!draft) return;
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `${draft.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.workflow.json`; link.click(); URL.revokeObjectURL(link.href);
  }

  async function runWorkflow() {
    if (!draft || !draft.steps.length || !runInput.trim()) return;
    saveWorkflow();
    setRunning(true);
    setRunStatus("Starting workflow…");
    try {
      const result = await executeWorkflow({ workflow: draft, input: runInput.trim(), agents: data.agents, collections: data.collections, documents: data.documents, onUpdate: (run, usage) => {
        setRunStatus(run.status === "approval" ? "Waiting for approval in Runs" : `${run.steps.filter((step) => step.status === "completed").length}/${run.steps.length} steps complete`);
        update("workflow.run_updated", "workflow_run", `${draft.name}: ${run.status}`, (workspace) => {
          const exists = workspace.runs.some((item) => item.id === run.id);
          workspace.runs = exists ? workspace.runs.map((item) => item.id === run.id ? run : item) : [run, ...workspace.runs];
          if (usage) workspace.usage.unshift(usage);
          workspace.workflows = workspace.workflows.map((workflow) => workflow.id === draft.id ? { ...workflow, lastRunAt: run.startedAt } : workflow);
        }, run.id);
      }});
      setRunStatus(result.status === "completed" ? "Workflow completed successfully." : result.status === "approval" ? "Paused for human approval. Open Runs to continue." : `Workflow ${result.status}.`);
    } catch (error) { setRunStatus(error instanceof Error ? error.message : "Workflow failed."); }
    finally { setRunning(false); }
  }

  return (
    <WorkspaceShell eyebrow="Automation studio" title="Workflows" description="Build repeatable multi-agent processes with manual, scheduled, or webhook trigger settings, reusable steps, conditions, approvals, retries, and persistent execution logs." action={<button onClick={addWorkflow} className={primaryButton}>+ New workflow</button>}>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Workflows" value={data.workflows.length} /><MetricCard label="Published" value={data.workflows.filter((workflow) => workflow.status === "published").length} tone="cyan" /><MetricCard label="Active runs" value={activeRuns} tone="amber" /><MetricCard label="Run success" value={data.runs.length ? `${successRate}%` : "—"} tone="emerald" /></div>
      <div className="grid min-h-[620px] gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="settings-card rounded-[5px] p-3"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search workflows" className={`${inputClass} mb-3 py-2 text-xs`} /><div className="space-y-1">{visible.map((workflow) => <button key={workflow.id} onClick={() => setSelectedId(workflow.id)} className={`w-full rounded-[5px] border px-2.5 py-2.5 text-left ${selectedId === workflow.id ? "border-indigo-200 bg-indigo-50" : "border-transparent hover:bg-slate-50"}`}><span className="block truncate text-xs font-semibold text-slate-800">{workflow.name}</span><span className="mt-1 flex items-center justify-between text-[9px] text-slate-400"><span>{workflow.steps.length} steps</span><span>{runCounts.get(workflow.id) || 0} runs</span></span></button>)}</div></aside>
        {!draft ? <EmptyState title="Create a workflow" description="Combine agents, approval gates, and conditions into a reusable process." action={<button onClick={addWorkflow} className={primaryButton}>New workflow</button>} /> : <section className="settings-card rounded-[5px] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4"><div><p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-indigo-600">Workflow editor</p><h2 className="mt-1 text-lg font-semibold text-slate-950">{draft.name}</h2></div><div className="flex flex-wrap gap-2"><button onClick={duplicateWorkflow} className={secondaryButton}>Duplicate</button><button onClick={exportWorkflow} className={secondaryButton}>Export</button><button onClick={() => setRunModal(true)} disabled={!draft.steps.length} className={`${secondaryButton} disabled:opacity-50`}>Run</button><button onClick={saveWorkflow} className={primaryButton}>Save</button></div></div>
          <div className="mt-5 grid gap-4 lg:grid-cols-2"><label><span className={labelClass}>Name</span><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputClass} /></label><label><span className={labelClass}>Status</span><select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as WorkspaceWorkflow["status"] })} className={inputClass}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label><label className="lg:col-span-2"><span className={labelClass}>Description</span><input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className={inputClass} /></label><label><span className={labelClass}>Trigger</span><select value={draft.trigger.type} onChange={(e) => setDraft({ ...draft, trigger: { ...draft.trigger, type: e.target.value as WorkspaceWorkflow["trigger"]["type"], webhookKey: e.target.value === "webhook" ? draft.trigger.webhookKey || uid("hook") : draft.trigger.webhookKey } })} className={inputClass}><option value="manual">Manual</option><option value="schedule">Schedule</option><option value="webhook">Webhook</option></select></label>{draft.trigger.type === "schedule" ? <label><span className={labelClass}>Schedule</span><select value={draft.trigger.schedule || "daily"} onChange={(e) => setDraft({ ...draft, trigger: { ...draft.trigger, schedule: e.target.value } })} className={inputClass}><option value="hourly">Hourly</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label> : draft.trigger.type === "webhook" ? <label><span className={labelClass}>Webhook key</span><input readOnly value={draft.trigger.webhookKey || ""} className={inputClass} /></label> : <div />}</div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold text-slate-900">Workflow steps</h3><p className="mt-1 text-[10px] text-slate-400">Drag steps to reorder or use the arrow controls.</p></div><div className="flex gap-2"><button onClick={() => addStep("agent")} className={secondaryButton}>+ Agent</button><button onClick={() => addStep("approval")} className={secondaryButton}>+ Approval</button><button onClick={() => addStep("condition")} className={secondaryButton}>+ Condition</button></div></div>
          <div className="mt-3 space-y-2">{draft.steps.length ? draft.steps.map((step, index) => <article key={step.id} draggable onDragStart={() => setDraggedStepId(step.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => dropStep(step.id)} className="rounded-[5px] border border-slate-200 bg-slate-50/70 p-3"><div className="flex items-center gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] bg-slate-900 text-[9px] font-bold text-white">{index + 1}</span><input value={step.name} onChange={(e) => updateStep(step.id, { name: e.target.value })} className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-slate-800 outline-none" /><span className="rounded-[5px] bg-white px-2 py-1 text-[8px] font-semibold uppercase text-slate-500">{step.type}</span><button onClick={() => moveStep(step.id, -1)} className="text-xs text-slate-400">↑</button><button onClick={() => moveStep(step.id, 1)} className="text-xs text-slate-400">↓</button><button onClick={() => setDraft({ ...draft, steps: draft.steps.filter((item) => item.id !== step.id) })} className="text-sm text-rose-500">×</button></div><div className="mt-3 grid gap-3 lg:grid-cols-[180px_1fr_190px]">{step.type === "agent" ? <select value={step.agentId || ""} onChange={(e) => updateStep(step.id, { agentId: e.target.value })} className={`${inputClass} py-2 text-xs`}><option value="">Select agent</option>{data.agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select> : step.type === "condition" ? <input value={step.condition || ""} onChange={(e) => updateStep(step.id, { condition: e.target.value })} placeholder="contains:approved" className={`${inputClass} py-2 text-xs`} /> : <div className="text-[10px] leading-4 text-amber-700">Run pauses here until approved.</div>}<input value={step.instructions} onChange={(e) => updateStep(step.id, { instructions: e.target.value })} placeholder="Instructions for this step" className={`${inputClass} py-2 text-xs`} /><div className="flex gap-2"><label className="flex items-center gap-1 text-[9px] text-slate-500">Retries<input type="number" min="0" max="3" value={step.retries} onChange={(e) => updateStep(step.id, { retries: Number(e.target.value) })} className="w-11 rounded-[5px] border border-slate-200 bg-white px-1.5 py-2" /></label><label className="flex items-center gap-1 text-[9px] text-slate-500">Timeout<input type="number" min="5" max="900" value={step.timeoutSeconds} onChange={(e) => updateStep(step.id, { timeoutSeconds: Number(e.target.value) })} className="w-14 rounded-[5px] border border-slate-200 bg-white px-1.5 py-2" /></label></div></div></article>) : <EmptyState title="No workflow steps" description="Add an agent task, human approval, or condition to build the process." />}</div>
          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4"><button onClick={deleteWorkflow} className="text-xs font-semibold text-rose-600">Delete workflow</button><p className="text-[10px] text-slate-400">{draft.steps.length} steps · {draft.trigger.type} trigger</p></div>
        </section>}
      </div>
      <Modal open={runModal} onClose={() => !running && setRunModal(false)} title={`Run ${draft?.name || "workflow"}`} description="The output of each agent step becomes context for the next step."><textarea rows={7} value={runInput} onChange={(e) => setRunInput(e.target.value)} className={`${inputClass} resize-none leading-5`} /><button onClick={runWorkflow} disabled={running || !runInput.trim()} className={`${primaryButton} mt-3 w-full disabled:opacity-50`}>{running ? "Running…" : "Start workflow"}</button>{runStatus ? <div className="mt-3 rounded-[5px] border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">{runStatus}</div> : null}</Modal>
    </WorkspaceShell>
  );
}
