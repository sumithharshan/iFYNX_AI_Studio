"use client";

import { useMemo, useState } from "react";
import WorkspaceShell from "../WorkspaceShell";
import { uid } from "@/lib/storage";
import { useWorkspaceData } from "@/lib/workspace-store";
import type { TeamMember, WorkspaceIntegration } from "@/lib/workspace-types";
import { EmptyState, MetricCard, Modal, inputClass, labelClass, primaryButton, secondaryButton } from "./WorkspaceElements";

export function UsageWorkspace() {
  const { data, update } = useWorkspaceData();
  const totalTokens = data.usage.reduce((total, item) => total + item.inputTokens + item.outputTokens, 0);
  const successful = data.usage.filter((item) => item.success).length;
  const averageLatency = data.usage.length ? Math.round(data.usage.reduce((total, item) => total + item.durationMs, 0) / data.usage.length) : 0;
  const providers = useMemo(() => {
    const values = new Map<string, { requests: number; tokens: number; duration: number; success: number }>();
    data.usage.forEach((item) => { const current = values.get(item.provider) || { requests: 0, tokens: 0, duration: 0, success: 0 }; current.requests += 1; current.tokens += item.inputTokens + item.outputTokens; current.duration += item.durationMs; if (item.success) current.success += 1; values.set(item.provider, current); });
    return Array.from(values.entries()).sort((a, b) => b[1].tokens - a[1].tokens);
  }, [data.usage]);
  const maxTokens = Math.max(1, ...providers.map(([, value]) => value.tokens));

  function clearUsage() {
    if (!window.confirm("Clear all local usage records?")) return;
    update("usage.cleared", "usage", "Cleared usage history", (workspace) => workspace.usage = []);
  }

  return <WorkspaceShell eyebrow="Observability" title="Usage" description="Monitor estimated token volume, request performance, provider distribution, success rates, and workload sources across agents and workflows." action={<button onClick={clearUsage} className={secondaryButton}>Clear usage</button>}>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Requests" value={data.usage.length} /><MetricCard label="Estimated tokens" value={totalTokens.toLocaleString()} tone="cyan" /><MetricCard label="Success rate" value={data.usage.length ? `${Math.round((successful / data.usage.length) * 100)}%` : "—"} tone="emerald" /><MetricCard label="Average latency" value={averageLatency ? `${(averageLatency / 1000).toFixed(1)}s` : "—"} tone="amber" /></div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_.8fr]"><section className="settings-card rounded-[5px] p-5"><h2 className="text-sm font-semibold text-slate-900">Provider distribution</h2><div className="mt-4 space-y-4">{providers.map(([provider, value]) => <div key={provider}><div className="mb-1.5 flex justify-between text-[10px]"><span className="font-semibold capitalize text-slate-600">{provider}</span><span className="text-slate-400">{value.tokens.toLocaleString()} tokens · {value.requests} requests</span></div><div className="h-2 overflow-hidden rounded-[3px] bg-slate-100"><div className="h-full rounded-[3px] bg-gradient-to-r from-indigo-500 to-cyan-500" style={{ width: `${Math.max(4, (value.tokens / maxTokens) * 100)}%` }} /></div></div>)}{!providers.length ? <EmptyState title="No usage yet" description="Agent tests and workflow runs will appear here automatically." /> : null}</div></section><section className="settings-card rounded-[5px] p-5"><h2 className="text-sm font-semibold text-slate-900">Workload sources</h2><div className="mt-4 space-y-3">{["agent", "workflow", "chat"].map((source) => { const records = data.usage.filter((item) => item.source === source); const tokens = records.reduce((total, item) => total + item.inputTokens + item.outputTokens, 0); return <div key={source} className="rounded-[5px] border border-slate-200 p-3"><div className="flex justify-between"><span className="text-xs font-semibold capitalize text-slate-700">{source}</span><span className="text-[9px] text-slate-400">{records.length} requests</span></div><p className="mt-2 text-xl font-semibold text-slate-950">{tokens.toLocaleString()}</p><p className="text-[9px] uppercase tracking-wider text-slate-400">Estimated tokens</p></div>; })}</div></section></div>
    <section className="mt-5 settings-card rounded-[5px] p-5"><h2 className="text-sm font-semibold text-slate-900">Recent requests</h2><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[680px] text-left"><thead><tr className="border-b border-slate-200 text-[9px] uppercase tracking-wider text-slate-400"><th className="pb-2">Source</th><th>Provider / model</th><th>Tokens</th><th>Latency</th><th>Status</th><th>Time</th></tr></thead><tbody>{data.usage.slice(0, 50).map((item) => <tr key={item.id} className="border-b border-slate-100 text-[10px] text-slate-600"><td className="py-3 capitalize">{item.source}</td><td>{item.provider} · {item.model || "default"}</td><td>{(item.inputTokens + item.outputTokens).toLocaleString()}</td><td>{item.durationMs ? `${(item.durationMs / 1000).toFixed(1)}s` : "—"}</td><td><span className={item.success ? "text-emerald-600" : "text-rose-600"}>{item.success ? "Success" : "Failed"}</span></td><td>{new Date(item.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div></section>
  </WorkspaceShell>;
}

export function IntegrationsWorkspace() {
  const { data, update } = useWorkspaceData();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [testingId, setTestingId] = useState("");
  const [source, setSource] = useState(data.integrations);
  if (data.integrations !== source) {
    setSource(data.integrations);
    setDrafts({});
  }

  function save(item: WorkspaceIntegration, changes: Partial<WorkspaceIntegration> = {}) {
    const next = { ...item, endpoint: drafts[item.id] ?? item.endpoint, ...changes };
    update("integration.updated", "integration", `Updated ${item.name}`, (workspace) => workspace.integrations = workspace.integrations.map((entry) => entry.id === item.id ? next : entry), item.id);
  }

  async function test(item: WorkspaceIntegration) {
    const endpoint = (drafts[item.id] ?? item.endpoint).trim();
    setTestingId(item.id);
    let status: WorkspaceIntegration["status"] = "error";
    try {
      const url = new URL(endpoint);
      if (item.type === "webhook" || item.type === "custom") {
        const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event: "ifynx.connection_test", sentAt: new Date().toISOString() }) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
      }
      status = "connected";
    } catch { status = "error"; }
    save(item, { status, lastTestedAt: new Date().toISOString(), enabled: status === "connected" ? true : item.enabled });
    setTestingId("");
  }

  return <WorkspaceShell eyebrow="Connected workspace" title="Integrations" description="Configure external endpoints and service connections used by future workflow triggers, notifications, source synchronization, and publishing actions.">
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Integrations" value={data.integrations.length} /><MetricCard label="Connected" value={data.integrations.filter((item) => item.status === "connected").length} tone="emerald" /><MetricCard label="Enabled" value={data.integrations.filter((item) => item.enabled).length} tone="cyan" /><MetricCard label="Errors" value={data.integrations.filter((item) => item.status === "error").length} tone="amber" /></div>
    <div className="grid gap-4 md:grid-cols-2">{data.integrations.map((item) => <article key={item.id} className="settings-card rounded-[5px] p-5"><div className="flex items-start justify-between gap-3"><div><div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-[5px] bg-slate-900 text-[9px] font-bold uppercase text-white">{item.type.slice(0, 2)}</span><div><h2 className="text-sm font-semibold text-slate-900">{item.name}</h2><p className="text-[9px] capitalize text-slate-400">{item.type} integration</p></div></div></div><span className={`rounded-[5px] px-2 py-1 text-[8px] font-semibold uppercase ${item.status === "connected" ? "bg-emerald-50 text-emerald-700" : item.status === "error" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-500"}`}>{item.status}</span></div><label className="mt-5 block"><span className={labelClass}>{item.type === "webhook" ? "Destination URL" : "Service/API endpoint"}</span><input value={drafts[item.id] ?? item.endpoint} onChange={(e) => setDrafts({ ...drafts, [item.id]: e.target.value })} placeholder="https://" className={inputClass} /></label><p className="mt-2 text-[9px] leading-4 text-slate-400">{item.type === "webhook" ? "Connection tests send a small JSON POST payload." : "Enter a valid service endpoint. OAuth credentials can be added when the server connector is enabled."}</p><div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4"><label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={item.enabled} onChange={(e) => save(item, { enabled: e.target.checked })} />Enabled</label><div className="flex gap-2"><button onClick={() => save(item)} className={secondaryButton}>Save</button><button onClick={() => test(item)} disabled={!(drafts[item.id] ?? item.endpoint) || testingId === item.id} className={`${primaryButton} disabled:opacity-50`}>{testingId === item.id ? "Testing…" : "Test"}</button></div></div>{item.lastTestedAt ? <p className="mt-2 text-right text-[8px] text-slate-400">Last tested {new Date(item.lastTestedAt).toLocaleString()}</p> : null}</article>)}</div>
  </WorkspaceShell>;
}

export function TeamWorkspace() {
  const { data, update } = useWorkspaceData();
  const [modal, setModal] = useState(false);
  const [draft, setDraft] = useState({ name: "", email: "", role: "editor" as TeamMember["role"] });
  function invite() {
    if (!draft.name.trim() || !draft.email.includes("@")) return;
    const member: TeamMember = { id: uid("member"), name: draft.name.trim(), email: draft.email.trim(), role: draft.role, status: "invited", createdAt: new Date().toISOString() };
    update("member.invited", "team_member", `Invited ${member.email}`, (workspace) => workspace.members.push(member), member.id);
    setDraft({ name: "", email: "", role: "editor" }); setModal(false);
  }
  function updateMember(member: TeamMember, changes: Partial<TeamMember>) { update("member.updated", "team_member", `Updated ${member.email}`, (workspace) => workspace.members = workspace.members.map((item) => item.id === member.id ? { ...item, ...changes } : item), member.id); }
  function remove(member: TeamMember) { if (member.role === "owner" || !window.confirm(`Remove ${member.name}?`)) return; update("member.removed", "team_member", `Removed ${member.email}`, (workspace) => workspace.members = workspace.members.filter((item) => item.id !== member.id), member.id); }
  return <WorkspaceShell eyebrow="Workspace administration" title="Team" description="Manage local workspace membership, roles, invitation state, and access levels prepared for a shared Supabase-backed deployment." action={<button onClick={() => setModal(true)} className={primaryButton}>Invite member</button>}>
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Members" value={data.members.length} /><MetricCard label="Active" value={data.members.filter((item) => item.status === "active").length} tone="emerald" /><MetricCard label="Invited" value={data.members.filter((item) => item.status === "invited").length} tone="amber" /><MetricCard label="Administrators" value={data.members.filter((item) => item.role === "owner" || item.role === "admin").length} tone="cyan" /></div>
    <section className="settings-card rounded-[5px] p-5"><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left"><thead><tr className="border-b border-slate-200 text-[9px] uppercase tracking-wider text-slate-400"><th className="pb-3">Member</th><th>Role</th><th>Status</th><th>Added</th><th className="text-right">Actions</th></tr></thead><tbody>{data.members.map((member) => <tr key={member.id} className="border-b border-slate-100"><td className="py-3"><div className="flex items-center gap-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-slate-900 text-[9px] font-bold text-white">{member.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span><div><p className="text-xs font-semibold text-slate-700">{member.name}</p><p className="text-[9px] text-slate-400">{member.email}</p></div></div></td><td><select value={member.role} disabled={member.role === "owner"} onChange={(e) => updateMember(member, { role: e.target.value as TeamMember["role"] })} className="rounded-[5px] border border-slate-200 bg-white px-2 py-1.5 text-[10px]"><option value="owner">Owner</option><option value="admin">Admin</option><option value="editor">Editor</option><option value="viewer">Viewer</option></select></td><td><select value={member.status} disabled={member.role === "owner"} onChange={(e) => updateMember(member, { status: e.target.value as TeamMember["status"] })} className="rounded-[5px] border border-slate-200 bg-white px-2 py-1.5 text-[10px]"><option value="active">Active</option><option value="invited">Invited</option><option value="disabled">Disabled</option></select></td><td className="text-[10px] text-slate-400">{new Date(member.createdAt).toLocaleDateString()}</td><td className="text-right"><button disabled={member.role === "owner"} onClick={() => remove(member)} className="text-[10px] font-semibold text-rose-600 disabled:text-slate-300">Remove</button></td></tr>)}</tbody></table></div></section>
    <Modal open={modal} onClose={() => setModal(false)} title="Invite team member"><div className="space-y-4"><label><span className={labelClass}>Name</span><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputClass} autoFocus /></label><label><span className={labelClass}>Email</span><input type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} className={inputClass} /></label><label><span className={labelClass}>Role</span><select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as TeamMember["role"] })} className={inputClass}><option value="admin">Admin</option><option value="editor">Editor</option><option value="viewer">Viewer</option></select></label><button onClick={invite} className={`${primaryButton} w-full`}>Create invitation</button></div></Modal>
  </WorkspaceShell>;
}

export function AuditWorkspace() {
  const { data } = useWorkspaceData();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const types = useMemo(() => Array.from(new Set(data.audit.map((event) => event.entityType))).sort(), [data.audit]);
  const events = data.audit.filter((event) => (type === "all" || event.entityType === type) && `${event.action} ${event.detail} ${event.actor}`.toLowerCase().includes(query.toLowerCase()));
  function exportAudit() { const blob = new Blob([JSON.stringify(events, null, 2)], { type: "application/json" }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "ifynx-audit-log.json"; link.click(); URL.revokeObjectURL(link.href); }
  return <WorkspaceShell eyebrow="Governance" title="Audit log" description="Review a local immutable-style activity trail covering configuration, agents, knowledge, workflows, runs, prompts, integrations, and team changes." action={<button onClick={exportAudit} className={secondaryButton}>Export log</button>}>
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Events" value={data.audit.length} /><MetricCard label="Entity types" value={types.length} tone="cyan" /><MetricCard label="Today" value={data.audit.filter((event) => event.createdAt.slice(0, 10) === new Date().toISOString().slice(0, 10)).length} tone="emerald" /><MetricCard label="Actors" value={new Set(data.audit.map((event) => event.actor)).size} tone="amber" /></div>
    <section className="settings-card rounded-[5px] p-4"><div className="flex flex-wrap gap-2 border-b border-slate-100 pb-4"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search audit events" className={`${inputClass} min-w-52 flex-1 py-2 text-xs`} /><select value={type} onChange={(e) => setType(e.target.value)} className={`${inputClass} w-auto py-2 text-xs`}><option value="all">All entity types</option>{types.map((item) => <option key={item}>{item}</option>)}</select></div><div className="mt-2 divide-y divide-slate-100">{events.slice(0, 250).map((event) => <article key={event.id} className="grid gap-2 py-3 sm:grid-cols-[150px_140px_1fr_auto] sm:items-center"><time className="text-[9px] text-slate-400">{new Date(event.createdAt).toLocaleString()}</time><span className="truncate text-[9px] font-semibold text-indigo-600">{event.action}</span><div><p className="text-[10px] font-medium text-slate-700">{event.detail}</p><p className="mt-0.5 text-[8px] text-slate-400">{event.entityType}{event.entityId ? ` · ${event.entityId}` : ""}</p></div><span className="text-[9px] text-slate-400">{event.actor}</span></article>)}{!events.length ? <EmptyState title="No matching activity" description="Try a different search term or entity filter." /> : null}</div></section>
  </WorkspaceShell>;
}
