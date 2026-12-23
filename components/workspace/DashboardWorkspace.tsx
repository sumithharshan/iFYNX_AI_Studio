"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import WorkspaceShell from "../WorkspaceShell";
import { downloadWorkspaceBackup, useWorkspaceData } from "@/lib/workspace-store";
import type { WorkspaceData } from "@/lib/workspace-types";
import { MetricCard, primaryButton, secondaryButton } from "./WorkspaceElements";

function timeAgo(value: string) {
  const seconds = Math.max(1, Math.round((Date.now() - Date.parse(value)) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}

export default function DashboardWorkspace() {
  const { data, replace } = useWorkspaceData();
  const [importStatus, setImportStatus] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const completed = data.runs.filter((run) => run.status === "completed").length;
  const totalTokens = data.usage.reduce((total, item) => total + item.inputTokens + item.outputTokens, 0);

  async function importBackup(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as WorkspaceData;
      if (parsed.version !== 1 || !Array.isArray(parsed.agents) || !Array.isArray(parsed.workflows)) throw new Error("Invalid iFYNX workspace backup.");
      replace(parsed);
      setImportStatus("Workspace imported successfully.");
    } catch (error) { setImportStatus(error instanceof Error ? error.message : "Import failed."); }
    event.target.value = "";
  }

  const quickLinks = [
    { href: "/agents", title: "Configure agents", detail: "Models, prompts, tools and handoffs", color: "bg-indigo-500" },
    { href: "/knowledge", title: "Add knowledge", detail: "Files, references and reusable context", color: "bg-cyan-500" },
    { href: "/workflows", title: "Build workflow", detail: "Steps, approvals and automation", color: "bg-violet-500" },
    { href: "/prompts", title: "Prompt library", detail: "Reusable instructions for your team", color: "bg-emerald-500" },
  ];

  return (
    <WorkspaceShell eyebrow="Workspace overview" title="Dashboard" description="A live overview of your local AI workspace, operational health, recent runs, and the fastest routes into active work." action={<div className="flex gap-2"><button onClick={() => fileRef.current?.click()} className={secondaryButton}>Import</button><button onClick={() => downloadWorkspaceBackup(data)} className={primaryButton}>Export backup</button><input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={importBackup} /></div>}>
      {importStatus ? <div className="mb-4 rounded-[5px] border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-700">{importStatus}</div> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Enabled agents" value={data.agents.filter((agent) => agent.enabled).length} detail={`${data.agents.length} configured`} /><MetricCard label="Knowledge sources" value={data.documents.length} tone="cyan" detail={`${data.collections.length} collections`} /><MetricCard label="Workflow runs" value={data.runs.length} tone="amber" detail={`${completed} completed`} /><MetricCard label="Estimated tokens" value={totalTokens.toLocaleString()} tone="emerald" detail="Agents and workflows" /></div>
      <section className="mt-5 settings-card rounded-[5px] p-4"><div className="mb-3 flex items-center justify-between"><div><h2 className="text-sm font-semibold text-slate-900">Quick actions</h2><p className="mt-1 text-[10px] text-slate-400">Continue building the workspace.</p></div><Link href="/chat" className={primaryButton}>Open chat</Link></div><div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">{quickLinks.map((link) => <Link key={link.href} href={link.href} className="group rounded-[5px] border border-slate-200 bg-white p-3 transition hover:border-indigo-200 hover:bg-indigo-50/30"><i className={`mb-3 block h-1 w-8 ${link.color}`} /><h3 className="text-xs font-semibold text-slate-800">{link.title}</h3><p className="mt-1 text-[10px] leading-4 text-slate-400">{link.detail}</p></Link>)}</div></section>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
        <section className="settings-card rounded-[5px] p-4"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900">Recent runs</h2><Link href="/runs" className="text-[10px] font-semibold text-indigo-600">View all</Link></div><div className="mt-3 divide-y divide-slate-100">{data.runs.slice(0, 6).map((run) => <Link key={run.id} href="/runs" className="flex items-center gap-3 py-3"><span className={`h-2 w-2 rounded-full ${run.status === "completed" ? "bg-emerald-500" : run.status === "failed" ? "bg-rose-500" : run.status === "approval" ? "bg-amber-500" : "bg-indigo-500"}`} /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-700">{run.workflowName}</span><span className="text-[9px] capitalize text-slate-400">{run.status} · {run.steps.length} steps</span></span><time className="text-[9px] text-slate-400">{timeAgo(run.startedAt)}</time></Link>)}{!data.runs.length ? <p className="py-8 text-center text-xs text-slate-400">No workflow runs yet.</p> : null}</div></section>
        <section className="settings-card rounded-[5px] p-4"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900">System health</h2><span className="flex items-center gap-1.5 text-[9px] font-semibold text-emerald-600"><i className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Operational</span></div><div className="mt-4 space-y-3">{[{ label: "Provider configuration", value: "Settings connected", href: "/settings" }, { label: "Knowledge index", value: `${data.documents.filter((document) => document.status === "ready").length} ready`, href: "/knowledge" }, { label: "Pending approvals", value: String(data.runs.filter((run) => run.status === "approval").length), href: "/runs" }, { label: "Integration status", value: `${data.integrations.filter((item) => item.status === "connected").length} connected`, href: "/integrations" }].map((item) => <Link key={item.label} href={item.href} className="flex items-center justify-between rounded-[5px] border border-slate-100 px-3 py-2.5"><span className="text-[10px] font-medium text-slate-600">{item.label}</span><span className="text-[9px] text-slate-400">{item.value}</span></Link>)}</div></section>
      </div>
      <section className="mt-5 settings-card rounded-[5px] p-4"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900">Recent activity</h2><Link href="/audit" className="text-[10px] font-semibold text-indigo-600">Audit log</Link></div><div className="mt-3 grid gap-2 md:grid-cols-2">{data.audit.slice(0, 6).map((event) => <div key={event.id} className="rounded-[5px] border border-slate-100 px-3 py-2.5"><p className="truncate text-[10px] font-semibold text-slate-700">{event.detail}</p><p className="mt-1 text-[9px] text-slate-400">{event.action} · {timeAgo(event.createdAt)}</p></div>)}</div></section>
    </WorkspaceShell>
  );
}
