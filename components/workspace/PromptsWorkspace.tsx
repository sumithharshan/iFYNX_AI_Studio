"use client";

import { useMemo, useState } from "react";
import WorkspaceShell from "../WorkspaceShell";
import { uid } from "@/lib/storage";
import { useWorkspaceData } from "@/lib/workspace-store";
import type { PromptTemplate } from "@/lib/workspace-types";
import { EmptyState, MetricCard, Modal, inputClass, labelClass, primaryButton, secondaryButton } from "./WorkspaceElements";

function blankPrompt(): PromptTemplate {
  const createdAt = new Date().toISOString();
  return { id: uid("prompt"), title: "", category: "General", content: "", tags: [], favorite: false, usageCount: 0, createdAt, updatedAt: createdAt };
}

export default function PromptsWorkspace() {
  const { data, update } = useWorkspaceData();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [draft, setDraft] = useState<PromptTemplate | null>(null);
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState("");
  const categories = useMemo(() => Array.from(new Set(data.prompts.map((prompt) => prompt.category))).sort(), [data.prompts]);
  const visible = data.prompts.filter((prompt) => {
    const matches = `${prompt.title} ${prompt.content} ${prompt.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase());
    return matches && (category === "all" || prompt.category === category) && (!favoritesOnly || prompt.favorite);
  });

  function openPrompt(prompt?: PromptTemplate) {
    const next = prompt ? structuredClone(prompt) : blankPrompt();
    setDraft(next); setTags(next.tags.join(", ")); setStatus("");
  }

  function savePrompt() {
    if (!draft?.title.trim() || !draft.content.trim()) { setStatus("Title and prompt content are required."); return; }
    const saved = { ...draft, title: draft.title.trim(), tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean), updatedAt: new Date().toISOString() };
    update(data.prompts.some((prompt) => prompt.id === saved.id) ? "prompt.updated" : "prompt.created", "prompt", `Saved ${saved.title}`, (workspace) => {
      const exists = workspace.prompts.some((prompt) => prompt.id === saved.id);
      workspace.prompts = exists ? workspace.prompts.map((prompt) => prompt.id === saved.id ? saved : prompt) : [saved, ...workspace.prompts];
    }, saved.id);
    setDraft(null);
  }

  function duplicatePrompt(prompt: PromptTemplate) {
    const createdAt = new Date().toISOString();
    const copy = { ...structuredClone(prompt), id: uid("prompt"), title: `${prompt.title} copy`, usageCount: 0, createdAt, updatedAt: createdAt };
    update("prompt.duplicated", "prompt", `Duplicated ${prompt.title}`, (workspace) => workspace.prompts.unshift(copy), copy.id);
  }

  async function applyPrompt(prompt: PromptTemplate) {
    await navigator.clipboard.writeText(prompt.content);
    update("prompt.copied", "prompt", `Copied ${prompt.title}`, (workspace) => workspace.prompts = workspace.prompts.map((item) => item.id === prompt.id ? { ...item, usageCount: item.usageCount + 1 } : item), prompt.id);
    setStatus(`“${prompt.title}” copied to clipboard.`);
    window.setTimeout(() => setStatus(""), 2500);
  }

  function removePrompt(prompt: PromptTemplate) {
    if (!window.confirm(`Delete ${prompt.title}?`)) return;
    update("prompt.deleted", "prompt", `Deleted ${prompt.title}`, (workspace) => workspace.prompts = workspace.prompts.filter((item) => item.id !== prompt.id), prompt.id);
  }

  function toggleFavorite(prompt: PromptTemplate) {
    update("prompt.favorite", "prompt", `${prompt.favorite ? "Unfavorited" : "Favorited"} ${prompt.title}`, (workspace) => workspace.prompts = workspace.prompts.map((item) => item.id === prompt.id ? { ...item, favorite: !item.favorite } : item), prompt.id);
  }

  return <WorkspaceShell eyebrow="Reusable intelligence" title="Prompt library" description="Create, categorize, search, favorite, duplicate, and reuse high-quality instructions across chat, agents, and workflow design." action={<button onClick={() => openPrompt()} className={primaryButton}>+ New prompt</button>}>
    {status ? <div className="mb-4 rounded-[5px] border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-700">{status}</div> : null}
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard label="Templates" value={data.prompts.length} /><MetricCard label="Categories" value={categories.length} tone="cyan" /><MetricCard label="Favorites" value={data.prompts.filter((prompt) => prompt.favorite).length} tone="amber" /><MetricCard label="Total uses" value={data.prompts.reduce((total, prompt) => total + prompt.usageCount, 0)} tone="emerald" /></div>
    <section className="settings-card rounded-[5px] p-4"><div className="flex flex-wrap gap-2 border-b border-slate-100 pb-4"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search prompts" className={`${inputClass} min-w-52 flex-1 py-2 text-xs`} /><select value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputClass} w-auto py-2 text-xs`}><option value="all">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select><label className="flex items-center gap-2 rounded-[5px] border border-slate-200 px-3 text-xs text-slate-600"><input type="checkbox" checked={favoritesOnly} onChange={(e) => setFavoritesOnly(e.target.checked)} />Favorites</label></div>
      {visible.length ? <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{visible.map((prompt) => <article key={prompt.id} className="workspace-card flex min-h-52 flex-col rounded-[5px] p-4"><div className="flex items-start justify-between gap-3"><span className="rounded-[5px] bg-indigo-50 px-2 py-1 text-[8px] font-semibold uppercase text-indigo-600">{prompt.category}</span><button onClick={() => toggleFavorite(prompt)} className={`text-base ${prompt.favorite ? "text-amber-500" : "text-slate-300"}`} aria-label="Toggle favorite">★</button></div><h2 className="mt-3 text-sm font-semibold text-slate-900">{prompt.title}</h2><p className="mt-2 line-clamp-4 flex-1 text-[11px] leading-5 text-slate-500">{prompt.content}</p><div className="mt-3 flex flex-wrap gap-1">{prompt.tags.slice(0, 4).map((tag) => <span key={tag} className="rounded-[5px] bg-slate-100 px-1.5 py-1 text-[8px] text-slate-500">#{tag}</span>)}</div><div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3"><span className="text-[9px] text-slate-400">Used {prompt.usageCount} times</span><div className="flex gap-1"><button onClick={() => openPrompt(prompt)} className="rounded-[5px] px-2 py-1.5 text-[9px] font-semibold text-slate-500 hover:bg-slate-100">Edit</button><button onClick={() => duplicatePrompt(prompt)} className="rounded-[5px] px-2 py-1.5 text-[9px] font-semibold text-slate-500 hover:bg-slate-100">Copy</button><button onClick={() => applyPrompt(prompt)} className="rounded-[5px] bg-slate-900 px-2.5 py-1.5 text-[9px] font-semibold text-white">Use</button></div></div></article>)}</div> : <div className="mt-4"><EmptyState title="No prompts found" description="Adjust the filters or create a reusable prompt template." action={<button onClick={() => openPrompt()} className={primaryButton}>Create prompt</button>} /></div>}
    </section>
    <Modal open={Boolean(draft)} onClose={() => setDraft(null)} title={draft && data.prompts.some((prompt) => prompt.id === draft.id) ? "Edit prompt" : "New prompt"} wide>
      {draft ? <div className="space-y-4"><div className="grid gap-4 sm:grid-cols-2"><label><span className={labelClass}>Title</span><input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={inputClass} autoFocus /></label><label><span className={labelClass}>Category</span><input value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} className={inputClass} list="prompt-categories" /><datalist id="prompt-categories">{categories.map((item) => <option key={item}>{item}</option>)}</datalist></label></div><label><span className={labelClass}>Prompt content</span><textarea rows={12} value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} className={`${inputClass} resize-y leading-6`} /></label><label><span className={labelClass}>Tags, comma separated</span><input value={tags} onChange={(e) => setTags(e.target.value)} className={inputClass} /></label>{status ? <p className="text-xs text-rose-600">{status}</p> : null}<div className="flex items-center justify-between"><button onClick={() => { removePrompt(draft); setDraft(null); }} className="text-xs font-semibold text-rose-600">Delete</button><div className="flex gap-2"><button onClick={() => setDraft(null)} className={secondaryButton}>Cancel</button><button onClick={savePrompt} className={primaryButton}>Save prompt</button></div></div></div> : null}
    </Modal>
  </WorkspaceShell>;
}
