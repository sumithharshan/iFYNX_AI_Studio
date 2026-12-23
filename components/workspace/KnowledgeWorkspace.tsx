"use client";

import { useMemo, useRef, useState } from "react";
import WorkspaceShell from "../WorkspaceShell";
import { parseFiles } from "@/lib/file-utils";
import { searchKnowledge } from "@/lib/workspace-runtime";
import { useWorkspaceData } from "@/lib/workspace-store";
import { uid } from "@/lib/storage";
import type { KnowledgeCollection, KnowledgeDocument } from "@/lib/workspace-types";
import { EmptyState, MetricCard, Modal, inputClass, labelClass, primaryButton, secondaryButton } from "./WorkspaceElements";

const colors = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444"];

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function KnowledgeWorkspace() {
  const { data, update } = useWorkspaceData();
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>("");
  const [selectedDocumentId, setSelectedDocumentId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [collectionModal, setCollectionModal] = useState(false);
  const [sourceModal, setSourceModal] = useState<"url" | "note" | null>(null);
  const [collectionDraft, setCollectionDraft] = useState({ name: "", description: "", tags: "", access: "workspace" as "workspace" | "private", color: colors[0] });
  const [sourceDraft, setSourceDraft] = useState({ name: "", content: "", url: "", tags: "" });
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedCollection = data.collections.find((collection) => collection.id === selectedCollectionId) || null;
  const collectionDocuments = data.documents.filter((document) => !selectedCollectionId || document.collectionId === selectedCollectionId);
  const filteredDocuments = useMemo(() => {
    const searched = query.trim() ? searchKnowledge(query, collectionDocuments).map((result) => result.document) : collectionDocuments;
    return searched.filter((document) => sourceFilter === "all" || document.sourceType === sourceFilter);
  }, [collectionDocuments, query, sourceFilter]);
  const selectedDocument = data.documents.find((document) => document.id === selectedDocumentId) || filteredDocuments[0] || null;
  const storageBytes = data.documents.reduce((total, document) => total + document.size, 0);

  function createCollection() {
    if (!collectionDraft.name.trim()) return;
    const createdAt = new Date().toISOString();
    const collection: KnowledgeCollection = { id: uid("collection"), name: collectionDraft.name.trim(), description: collectionDraft.description.trim(), color: collectionDraft.color, access: collectionDraft.access, tags: collectionDraft.tags.split(",").map((tag) => tag.trim()).filter(Boolean), createdAt, updatedAt: createdAt };
    update("collection.created", "knowledge_collection", `Created ${collection.name}`, (workspace) => workspace.collections.unshift(collection), collection.id);
    setSelectedCollectionId(collection.id);
    setCollectionDraft({ name: "", description: "", tags: "", access: "workspace", color: colors[data.collections.length % colors.length] });
    setCollectionModal(false);
  }

  function deleteCollection() {
    if (!selectedCollection || !window.confirm(`Delete ${selectedCollection.name} and its documents?`)) return;
    update("collection.deleted", "knowledge_collection", `Deleted ${selectedCollection.name}`, (workspace) => {
      workspace.collections = workspace.collections.filter((collection) => collection.id !== selectedCollection.id);
      workspace.documents = workspace.documents.filter((document) => document.collectionId !== selectedCollection.id);
      workspace.agents = workspace.agents.map((agent) => ({ ...agent, knowledgeIds: agent.knowledgeIds.filter((id) => id !== selectedCollection.id) }));
    }, selectedCollection.id);
    setSelectedCollectionId("");
    setSelectedDocumentId("");
  }

  async function uploadFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files?.length) return;
    if (!selectedCollectionId) { setCollectionModal(true); event.target.value = ""; return; }
    setUploading(true);
    try {
      const parsed = await parseFiles(files);
      const createdAt = new Date().toISOString();
      const documents: KnowledgeDocument[] = parsed.map((file) => ({ id: uid("doc"), collectionId: selectedCollectionId, name: file.name, sourceType: "file", mimeType: file.type || "application/octet-stream", size: file.size, content: file.text || file.warning || `[${file.type || "File"} source stored without extractable text]`, status: file.warning && !file.text ? "error" : "ready", tags: [], version: 1, createdAt, updatedAt: createdAt }));
      update("documents.uploaded", "knowledge_document", `Uploaded ${documents.length} document${documents.length === 1 ? "" : "s"}`, (workspace) => workspace.documents.unshift(...documents));
      setSelectedDocumentId(documents[0]?.id || "");
    } finally { setUploading(false); event.target.value = ""; }
  }

  function addSource() {
    if (!sourceModal || !selectedCollectionId || !sourceDraft.name.trim()) return;
    const createdAt = new Date().toISOString();
    const isUrl = sourceModal === "url";
    const document: KnowledgeDocument = { id: uid("doc"), collectionId: selectedCollectionId, name: sourceDraft.name.trim(), sourceType: sourceModal, mimeType: isUrl ? "text/uri-list" : "text/plain", size: new Blob([sourceDraft.content || sourceDraft.url]).size, content: isUrl ? `Reference URL: ${sourceDraft.url.trim()}\n${sourceDraft.content.trim()}` : sourceDraft.content.trim(), sourceUrl: isUrl ? sourceDraft.url.trim() : undefined, status: "ready", tags: sourceDraft.tags.split(",").map((tag) => tag.trim()).filter(Boolean), version: 1, createdAt, updatedAt: createdAt };
    update("document.created", "knowledge_document", `Added ${document.name}`, (workspace) => workspace.documents.unshift(document), document.id);
    setSelectedDocumentId(document.id);
    setSourceDraft({ name: "", content: "", url: "", tags: "" });
    setSourceModal(null);
  }

  function archiveDocument(document: KnowledgeDocument) {
    update("document.archived", "knowledge_document", `Archived ${document.name}`, (workspace) => {
      workspace.documents = workspace.documents.map((item) => item.id === document.id ? { ...item, status: item.status === "archived" ? "ready" : "archived", updatedAt: new Date().toISOString() } : item);
    }, document.id);
  }

  function deleteDocument(document: KnowledgeDocument) {
    if (!window.confirm(`Delete ${document.name}?`)) return;
    update("document.deleted", "knowledge_document", `Deleted ${document.name}`, (workspace) => workspace.documents = workspace.documents.filter((item) => item.id !== document.id), document.id);
    setSelectedDocumentId("");
  }

  return (
    <WorkspaceShell eyebrow="Context library" title="Knowledge" description="Organize reusable context, ingest local files and references, search extracted content, and assign governed collections to your agents." action={<div className="flex gap-2"><button onClick={() => setCollectionModal(true)} className={secondaryButton}>+ Collection</button><button onClick={() => fileRef.current?.click()} disabled={!selectedCollectionId || uploading} className={`${primaryButton} disabled:opacity-50`}>{uploading ? "Processing…" : "Upload files"}</button><input ref={fileRef} type="file" multiple className="hidden" onChange={uploadFiles} /></div>}>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Collections" value={data.collections.length} />
        <MetricCard label="Documents" value={data.documents.length} tone="cyan" />
        <MetricCard label="Ready sources" value={data.documents.filter((document) => document.status === "ready").length} tone="emerald" />
        <MetricCard label="Local storage" value={formatBytes(storageBytes)} tone="amber" />
      </div>

      <div className="grid min-h-[600px] gap-4 xl:grid-cols-[220px_minmax(0,1fr)_360px]">
        <aside className="settings-card rounded-[5px] p-3">
          <div className="mb-2 flex items-center justify-between"><p className={labelClass}>Collections</p><button onClick={() => setSelectedCollectionId("")} className="text-[9px] font-semibold text-indigo-600">All</button></div>
          <div className="space-y-1">
            {data.collections.map((collection) => {
              const count = data.documents.filter((document) => document.collectionId === collection.id).length;
              return <button key={collection.id} onClick={() => { setSelectedCollectionId(collection.id); setSelectedDocumentId(""); }} className={`flex w-full items-center gap-2 rounded-[5px] border px-2.5 py-2 text-left ${selectedCollectionId === collection.id ? "border-indigo-200 bg-indigo-50" : "border-transparent hover:bg-slate-50"}`}><i className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: collection.color }} /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-700">{collection.name}</span><span className="text-[9px] text-slate-400">{count} sources · {collection.access}</span></span></button>;
            })}
          </div>
          {selectedCollection ? <div className="mt-4 border-t border-slate-100 pt-3"><p className="text-xs font-semibold text-slate-700">{selectedCollection.name}</p><p className="mt-1 text-[10px] leading-4 text-slate-400">{selectedCollection.description || "No description"}</p><button onClick={deleteCollection} className="mt-3 text-[10px] font-semibold text-rose-600">Delete collection</button></div> : null}
        </aside>

        <section className="settings-card rounded-[5px] p-4">
          <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-3">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search names, tags, and extracted content" className={`${inputClass} min-w-48 flex-1 py-2 text-xs`} />
            <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className={`${inputClass} w-auto py-2 text-xs`}><option value="all">All sources</option><option value="file">Files</option><option value="url">URLs</option><option value="note">Notes</option></select>
            <button onClick={() => setSourceModal("url")} disabled={!selectedCollectionId} className={`${secondaryButton} disabled:opacity-50`}>Add URL</button>
            <button onClick={() => setSourceModal("note")} disabled={!selectedCollectionId} className={`${secondaryButton} disabled:opacity-50`}>Add note</button>
          </div>
          <div className="mt-3 space-y-1.5">
            {filteredDocuments.length ? filteredDocuments.map((document) => (
              <button key={document.id} onClick={() => setSelectedDocumentId(document.id)} className={`flex w-full items-center gap-3 rounded-[5px] border px-3 py-2.5 text-left ${selectedDocument?.id === document.id ? "border-indigo-200 bg-indigo-50/70" : "border-slate-100 hover:border-slate-200 hover:bg-slate-50"}`}>
                <span className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-slate-100 text-[8px] font-bold uppercase text-slate-500">{document.sourceType.slice(0, 3)}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800">{document.name}</span><span className="mt-0.5 block text-[9px] text-slate-400">{document.mimeType} · {formatBytes(document.size)} · v{document.version}</span></span>
                <span className={`rounded-[5px] px-2 py-1 text-[8px] font-semibold uppercase ${document.status === "ready" ? "bg-emerald-50 text-emerald-700" : document.status === "error" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-500"}`}>{document.status}</span>
              </button>
            )) : <EmptyState title={data.collections.length ? "No matching sources" : "Create your first collection"} description={data.collections.length ? "Upload a file, add a URL, or create a note in the selected collection." : "Collections keep related context organized and reusable across agents."} action={<button onClick={() => setCollectionModal(true)} className={primaryButton}>Create collection</button>} />}
          </div>
        </section>

        <aside className="settings-card rounded-[5px] p-4">
          {selectedDocument ? <>
            <div className="flex items-start justify-between gap-3"><div><p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-indigo-600">Source preview</p><h2 className="mt-1 text-sm font-semibold text-slate-900">{selectedDocument.name}</h2></div><span className="text-[9px] text-slate-400">v{selectedDocument.version}</span></div>
            {selectedDocument.sourceUrl ? <a href={selectedDocument.sourceUrl} target="_blank" rel="noreferrer" className="mt-3 block truncate text-[10px] font-medium text-indigo-600">{selectedDocument.sourceUrl}</a> : null}
            <div className="thin-scrollbar-light mt-4 max-h-[390px] overflow-y-auto border border-slate-200 bg-slate-50 p-3 text-[11px] leading-5 text-slate-600 whitespace-pre-wrap">{selectedDocument.content || "No extractable text."}</div>
            <div className="mt-3 flex flex-wrap gap-1.5">{selectedDocument.tags.map((tag) => <span key={tag} className="rounded-[5px] bg-slate-100 px-2 py-1 text-[9px] text-slate-500">#{tag}</span>)}</div>
            <div className="mt-4 flex gap-2"><button onClick={() => archiveDocument(selectedDocument)} className={`${secondaryButton} flex-1`}>{selectedDocument.status === "archived" ? "Restore" : "Archive"}</button><button onClick={() => deleteDocument(selectedDocument)} className="rounded-[5px] border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600">Delete</button></div>
          </> : <EmptyState title="Select a source" description="Preview extracted content, versions, tags, and source details here." />}
        </aside>
      </div>

      <Modal open={collectionModal} onClose={() => setCollectionModal(false)} title="New knowledge collection" description="Group related files and references for reuse across agents.">
        <div className="space-y-4"><label><span className={labelClass}>Name</span><input value={collectionDraft.name} onChange={(e) => setCollectionDraft({ ...collectionDraft, name: e.target.value })} className={inputClass} autoFocus /></label><label><span className={labelClass}>Description</span><textarea rows={3} value={collectionDraft.description} onChange={(e) => setCollectionDraft({ ...collectionDraft, description: e.target.value })} className={inputClass} /></label><label><span className={labelClass}>Tags, comma separated</span><input value={collectionDraft.tags} onChange={(e) => setCollectionDraft({ ...collectionDraft, tags: e.target.value })} className={inputClass} /></label><div className="grid grid-cols-2 gap-4"><label><span className={labelClass}>Access</span><select value={collectionDraft.access} onChange={(e) => setCollectionDraft({ ...collectionDraft, access: e.target.value as "private" | "workspace" })} className={inputClass}><option value="workspace">Workspace</option><option value="private">Private</option></select></label><label><span className={labelClass}>Color</span><div className="flex gap-2">{colors.map((color) => <button key={color} onClick={() => setCollectionDraft({ ...collectionDraft, color })} className={`h-9 w-9 rounded-[5px] border-2 ${collectionDraft.color === color ? "border-slate-900" : "border-transparent"}`} style={{ backgroundColor: color }} aria-label={`Use ${color}`} />)}</div></label></div><button onClick={createCollection} className={`${primaryButton} w-full`}>Create collection</button></div>
      </Modal>

      <Modal open={Boolean(sourceModal)} onClose={() => setSourceModal(null)} title={sourceModal === "url" ? "Add URL reference" : "Add knowledge note"}>
        <div className="space-y-4"><label><span className={labelClass}>Title</span><input value={sourceDraft.name} onChange={(e) => setSourceDraft({ ...sourceDraft, name: e.target.value })} className={inputClass} autoFocus /></label>{sourceModal === "url" ? <label><span className={labelClass}>URL</span><input type="url" value={sourceDraft.url} onChange={(e) => setSourceDraft({ ...sourceDraft, url: e.target.value })} placeholder="https://" className={inputClass} /></label> : null}<label><span className={labelClass}>{sourceModal === "url" ? "Description or copied content" : "Content"}</span><textarea rows={8} value={sourceDraft.content} onChange={(e) => setSourceDraft({ ...sourceDraft, content: e.target.value })} className={inputClass} /></label><label><span className={labelClass}>Tags</span><input value={sourceDraft.tags} onChange={(e) => setSourceDraft({ ...sourceDraft, tags: e.target.value })} className={inputClass} /></label><button onClick={addSource} className={`${primaryButton} w-full`}>Save source</button></div>
      </Modal>
    </WorkspaceShell>
  );
}
