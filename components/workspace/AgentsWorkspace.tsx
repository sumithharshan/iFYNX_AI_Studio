"use client";

import { useMemo, useState } from "react";
import WorkspaceShell from "../WorkspaceShell";
import { PROVIDER_LABELS, modelsForProvider } from "@/lib/model-registry";
import { uid } from "@/lib/storage";
import type { ProviderId, ReasoningEffort } from "@/lib/types";
import { executeWorkspaceAgent, knowledgeContext } from "@/lib/workspace-runtime";
import { useWorkspaceData } from "@/lib/workspace-store";
import type { AgentRole, WorkspaceAgent, WorkspaceTool } from "@/lib/workspace-types";
import { EmptyState, MetricCard, inputClass, labelClass, primaryButton, secondaryButton } from "./WorkspaceElements";

const roles: AgentRole[] = ["planner", "research", "code", "writer", "designer", "custom"];
const providers: ProviderId[] = ["auto", "openai", "anthropic", "gemini", "xai", "nvidia", "deepseek", "kimi"];
const tools: Array<{ id: WorkspaceTool; label: string }> = [{ id: "web", label: "Web search" }, { id: "files", label: "File analysis" }, { id: "code", label: "Code tools" }, { id: "images", label: "Image tools" }];

function createAgent(): WorkspaceAgent {
  const createdAt = new Date().toISOString();
  return { id: uid("agent"), name: "New agent", role: "custom", description: "", systemPrompt: "You are a focused AI specialist.", provider: "auto", model: "", reasoningEffort: "medium", temperature: 0.5, enabled: true, icon: "AI", tools: [], knowledgeIds: [], handoffIds: [], createdAt, updatedAt: createdAt };
}

export default function AgentsWorkspace() {
  const { data, ready, update } = useWorkspaceData();
  const [selection, setSelectedId] = useState("");
  const selectedId = selection || data.agents[0]?.id;
  const [query, setQuery] = useState("");
  const [testPrompt, setTestPrompt] = useState("Summarize your role and how you would help with a complex project.");
  const [testResult, setTestResult] = useState<{ revision: string; text: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const selected = data.agents.find((item) => item.id === selectedId);
  // Usage writes clone every agent. Reset the editor only on selection or saved changes.
  const revision = selected ? JSON.stringify([selected.id, selected.updatedAt]) : "";
  const [draft, setDraft] = useState<WorkspaceAgent | null>(() => selected ? structuredClone(selected) : null);
  const [sourceRevision, setSourceRevision] = useState(revision);
  if (sourceRevision !== revision) {
    setSourceRevision(revision);
    setDraft(selected ? structuredClone(selected) : null);
    setTestResult(null);
  }

  const visibleAgents = data.agents.filter((agent) => `${agent.name} ${agent.role}`.toLowerCase().includes(query.toLowerCase()));
  const usage = useMemo(() => data.usage.filter((item) => item.source === "agent"), [data.usage]);
  const successful = usage.filter((item) => item.success).length;

  function addAgent() {
    const agent = createAgent();
    update("agent.created", "agent", `Created ${agent.name}`, (workspace) => workspace.agents.unshift(agent), agent.id);
    setSelectedId(agent.id);
  }

  function saveAgent() {
    if (!draft) return;
    const saved = { ...draft, name: draft.name.trim() || "Untitled agent", updatedAt: new Date().toISOString() };
    update("agent.updated", "agent", `Updated ${saved.name}`, (workspace) => {
      workspace.agents = workspace.agents.map((agent) => agent.id === saved.id ? saved : agent);
    }, saved.id);
  }

  function duplicateAgent() {
    if (!draft) return;
    const createdAt = new Date().toISOString();
    const copy = { ...structuredClone(draft), id: uid("agent"), name: `${draft.name} copy`, createdAt, updatedAt: createdAt };
    update("agent.duplicated", "agent", `Duplicated ${draft.name}`, (workspace) => workspace.agents.unshift(copy), copy.id);
    setSelectedId(copy.id);
  }

  function deleteAgent() {
    if (!draft || !window.confirm(`Delete ${draft.name}? Existing workflow steps will remain but need another agent.`)) return;
    update("agent.deleted", "agent", `Deleted ${draft.name}`, (workspace) => {
      workspace.agents = workspace.agents.filter((agent) => agent.id !== draft.id);
    }, draft.id);
    setSelectedId(data.agents.find((agent) => agent.id !== draft.id)?.id || "");
  }

  function toggleArray<T extends string>(items: T[], value: T) {
    return items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
  }

  async function runTest() {
    if (!draft || !testPrompt.trim()) return;
    setTesting(true);
    setTestResult(null);
    const startedAt = new Date().toISOString();
    try {
      const context = knowledgeContext(draft, data.collections, data.documents);
      const result = await executeWorkspaceAgent(draft, testPrompt.trim(), context);
      setTestResult({ revision, text: result.content });
      update("agent.tested", "agent", `Tested ${draft.name}`, (workspace) => workspace.usage.unshift({ id: uid("usage"), source: "agent", sourceId: draft.id, provider: result.provider, model: result.model, inputTokens: result.inputTokens, outputTokens: result.outputTokens, durationMs: result.durationMs, success: true, createdAt: startedAt }), draft.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Agent test failed.";
      setTestResult({ revision, text: `Error: ${message}` });
      update("agent.test_failed", "agent", `Test failed for ${draft.name}`, (workspace) => workspace.usage.unshift({ id: uid("usage"), source: "agent", sourceId: draft.id, provider: draft.provider, model: draft.model, inputTokens: 0, outputTokens: 0, durationMs: 0, success: false, createdAt: startedAt }), draft.id);
    } finally { setTesting(false); }
  }

  function exportAgent() {
    if (!draft) return;
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${draft.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.agent.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <WorkspaceShell eyebrow="Team intelligence" title="Agents" description="Configure specialist agents, connect knowledge, control tools and handoffs, then test them against your active provider settings." action={<button onClick={addAgent} className={primaryButton}>+ New agent</button>}>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Agents" value={data.agents.length} detail={`${data.agents.filter((agent) => agent.enabled).length} enabled`} />
        <MetricCard label="Configured tools" value={new Set(data.agents.flatMap((agent) => agent.tools)).size} tone="cyan" />
        <MetricCard label="Test runs" value={usage.length} tone="amber" />
        <MetricCard label="Success rate" value={usage.length ? `${Math.round((successful / usage.length) * 100)}%` : "—"} tone="emerald" />
      </div>

      <div className="grid min-h-[620px] gap-4 xl:grid-cols-[240px_minmax(0,1fr)_330px]">
        <aside className="settings-card rounded-[5px] p-3">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search agents" className={`${inputClass} mb-3 py-2 text-xs`} />
          <div className="space-y-1">
            {visibleAgents.map((agent) => (
              <button key={agent.id} onClick={() => setSelectedId(agent.id)} className={`flex w-full items-center gap-2.5 rounded-[5px] border px-2.5 py-2 text-left transition ${selectedId === agent.id ? "border-indigo-200 bg-indigo-50" : "border-transparent hover:border-slate-200 hover:bg-slate-50"}`}>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[5px] text-[9px] font-bold ${agent.enabled ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-400"}`}>{agent.icon || "AI"}</span>
                <span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-800">{agent.name}</span><span className="block truncate text-[9px] capitalize text-slate-400">{agent.role} · {agent.provider}</span></span>
              </button>
            ))}
          </div>
        </aside>

        {!ready || !draft ? <EmptyState title="Select an agent" description="Choose an agent from the roster or create a new specialist." /> : (
          <section className="settings-card rounded-[5px] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div><p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-indigo-600">Agent profile</p><h2 className="mt-1 text-lg font-semibold text-slate-950">{draft.name}</h2></div>
              <div className="flex gap-2"><button onClick={duplicateAgent} className={secondaryButton}>Duplicate</button><button onClick={exportAgent} className={secondaryButton}>Export</button><button onClick={saveAgent} className={primaryButton}>Save agent</button></div>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>Name</span><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputClass} /></label>
              <label><span className={labelClass}>Role</span><select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as AgentRole })} className={inputClass}>{roles.map((role) => <option key={role}>{role}</option>)}</select></label>
              <label className="sm:col-span-2"><span className={labelClass}>Description</span><input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className={inputClass} /></label>
              <label><span className={labelClass}>Provider</span><select value={draft.provider} onChange={(e) => setDraft({ ...draft, provider: e.target.value as ProviderId, model: "" })} className={inputClass}>{providers.map((provider) => <option key={provider} value={provider}>{provider === "auto" ? "Auto router" : PROVIDER_LABELS[provider]}</option>)}</select></label>
              <label><span className={labelClass}>Model</span><select value={draft.model} disabled={draft.provider === "auto"} onChange={(e) => setDraft({ ...draft, model: e.target.value })} className={`${inputClass} disabled:bg-slate-50 disabled:text-slate-400`}><option value="">{draft.provider === "auto" ? "Selected automatically" : "Provider default"}</option>{draft.provider === "auto" ? null : modelsForProvider(draft.provider).map((model) => <option key={`${model.provider}-${model.id}`} value={model.id}>{model.label}</option>)}</select></label>
              <label><span className={labelClass}>Reasoning</span><select value={draft.reasoningEffort} onChange={(e) => setDraft({ ...draft, reasoningEffort: e.target.value as ReasoningEffort })} className={inputClass}>{["off", "minimal", "low", "medium", "high", "xhigh"].map((item) => <option key={item}>{item}</option>)}</select></label>
              <label><span className={labelClass}>Temperature · {draft.temperature.toFixed(1)}</span><input type="range" min="0" max="1" step="0.1" value={draft.temperature} onChange={(e) => setDraft({ ...draft, temperature: Number(e.target.value) })} className="w-full" /></label>
              <label className="sm:col-span-2"><span className={labelClass}>System prompt</span><textarea rows={8} value={draft.systemPrompt} onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })} className={`${inputClass} resize-y leading-6`} /></label>
            </div>
            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <div><span className={labelClass}>Tool permissions</span><div className="grid grid-cols-2 gap-2">{tools.map((tool) => <label key={tool.id} className="flex items-center gap-2 rounded-[5px] border border-slate-200 px-3 py-2 text-xs text-slate-600"><input type="checkbox" checked={draft.tools.includes(tool.id)} onChange={() => setDraft({ ...draft, tools: toggleArray(draft.tools, tool.id) })} />{tool.label}</label>)}</div></div>
              <div><span className={labelClass}>Knowledge collections</span><div className="max-h-28 space-y-1 overflow-y-auto">{data.collections.length ? data.collections.map((collection) => <label key={collection.id} className="flex items-center gap-2 py-1 text-xs text-slate-600"><input type="checkbox" checked={draft.knowledgeIds.includes(collection.id)} onChange={() => setDraft({ ...draft, knowledgeIds: toggleArray(draft.knowledgeIds, collection.id) })} />{collection.name}</label>) : <p className="text-xs text-slate-400">Create collections in Knowledge first.</p>}</div></div>
              <div className="lg:col-span-2"><span className={labelClass}>Allowed handoffs</span><div className="flex flex-wrap gap-2">{data.agents.filter((agent) => agent.id !== draft.id).map((agent) => <label key={agent.id} className="flex items-center gap-2 rounded-[5px] border border-slate-200 px-3 py-2 text-xs text-slate-600"><input type="checkbox" checked={draft.handoffIds.includes(agent.id)} onChange={() => setDraft({ ...draft, handoffIds: toggleArray(draft.handoffIds, agent.id) })} />{agent.name}</label>)}</div></div>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4"><label className="flex items-center gap-2 text-xs font-medium text-slate-600"><input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} />Agent enabled</label><button onClick={deleteAgent} className="text-xs font-semibold text-rose-600 hover:text-rose-700">Delete agent</button></div>
          </section>
        )}

        <aside className="settings-card rounded-[5px] p-4">
          <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-indigo-600">Test console</p>
          <h2 className="mt-1 text-sm font-semibold text-slate-900">Run this agent</h2>
          <textarea rows={7} value={testPrompt} onChange={(e) => setTestPrompt(e.target.value)} className={`${inputClass} mt-4 resize-none text-xs leading-5`} />
          <button onClick={runTest} disabled={!draft || testing} className={`${primaryButton} mt-3 w-full disabled:opacity-50`}>{testing ? "Running…" : "Run test"}</button>
          <div className="mt-4 min-h-44 border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-600 whitespace-pre-wrap">{testResult?.revision === revision ? testResult.text : "The response, provider, and usage record will appear here."}</div>
        </aside>
      </div>
    </WorkspaceShell>
  );
}
