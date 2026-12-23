"use client";

import { ChatSession } from "@/lib/types";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

type NavIcon = "dashboard" | "chat" | "agents" | "workflows" | "knowledge" | "prompts" | "runs" | "usage" | "integrations" | "team" | "audit" | "settings";

const NAV_GROUPS: Array<{ label: string; items: Array<{ href: string; label: string; icon: NavIcon }> }> = [
  { label: "Workspace", items: [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" }, { href: "/chat", label: "Studio chat", icon: "chat" }] },
  { label: "Build", items: [{ href: "/agents", label: "Agents", icon: "agents" }, { href: "/workflows", label: "Workflows", icon: "workflows" }, { href: "/knowledge", label: "Knowledge", icon: "knowledge" }, { href: "/prompts", label: "Prompts", icon: "prompts" }] },
  { label: "Operate", items: [{ href: "/runs", label: "Runs", icon: "runs" }, { href: "/usage", label: "Usage", icon: "usage" }, { href: "/integrations", label: "Integrations", icon: "integrations" }] },
  { label: "Admin", items: [{ href: "/team", label: "Team", icon: "team" }, { href: "/audit", label: "Audit log", icon: "audit" }] },
];

function NavGlyph({ icon }: { icon: NavIcon }) {
  const paths: Record<NavIcon, ReactNode> = {
    dashboard: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    chat: <><path d="M5 6.75h14v9.5H9l-4 3v-12.5Z" /><path d="M8.5 10h7M8.5 13h4.5" /></>,
    agents: <><circle cx="8" cy="9" r="2.5" /><circle cx="16" cy="9" r="2.5" /><path d="M3.75 18c.35-2.5 1.8-4 4.25-4s3.9 1.5 4.25 4M11.75 18c.35-2.5 1.8-4 4.25-4s3.9 1.5 4.25 4" /></>,
    workflows: <><rect x="3.5" y="4" width="6" height="5" rx="1.5" /><rect x="14.5" y="15" width="6" height="5" rx="1.5" /><path d="M9.5 6.5h4a3 3 0 0 1 3 3V15M14.5 17.5h-4a3 3 0 0 1-3-3V9" /></>,
    knowledge: <><path d="M5 4.5h10.5A3.5 3.5 0 0 1 19 8v11.5H8.5A3.5 3.5 0 0 1 5 16V4.5Z" /><path d="M8.5 16H19M8.5 8h6M8.5 11h6" /></>,
    prompts: <><path d="M5 4h14v16H5z" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    runs: <><path d="M5 6h14M5 12h10M5 18h7" /><path d="m17 15 3 3-3 3" /></>,
    usage: <><path d="M5 20V10m5 10V4m5 16v-7m5 7V7" /></>,
    integrations: <><path d="M9 8 7 6a3 3 0 0 0-4 4l3 3a3 3 0 0 0 4 0l2-2M15 16l2 2a3 3 0 0 0 4-4l-3-3a3 3 0 0 0-4 0l-2 2" /><path d="m9 15 6-6" /></>,
    team: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2" /><path d="M3.5 20c.4-4 2.2-6 5.5-6s5.1 2 5.5 6M15 15c3 0 4.7 1.7 5 5" /></>,
    audit: <><path d="M12 3 5 6v5c0 4.6 2.8 8 7 10 4.2-2 7-5.4 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-5" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19 13.5v-3l-2-.75a6 6 0 0 0-.75-1.75l.9-1.95-2.2-2.2-1.95.9A6 6 0 0 0 10.5 4L9.75 2h-3L6 4a6 6 0 0 0-1.75.75l-1.95-.9-2.2 2.2L1 8a6 6 0 0 0-.75 2.5l-2 .75v3l2 .75A6 6 0 0 0 1 17l-.9 1.95 2.2 2.2 1.95-.9A6 6 0 0 0 6 21l.75 2h3l.75-2a6 6 0 0 0 2.5-.75l1.95.9 2.2-2.2-.9-1.95A6 6 0 0 0 17 15l2-.75Z" transform="translate(2.25 -0.5) scale(.8)" /></>,
  };

  return <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{paths[icon]}</svg>;
}

export default function Sidebar({
  chats = [],
  activeId = "",
  onNew,
  onSelect,
  onDelete,
  mobileOpen,
  onClose,
}: {
  chats?: ChatSession[];
  activeId?: string;
  onNew?: () => void;
  onSelect?: (id: string) => void;
  onDelete?: (id: string) => void;
  mobileOpen?: boolean;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isChatWorkspace = pathname === "/chat";

  function handleSelect(id: string) {
    onSelect?.(id);
    onClose?.();
  }

  function handleNew() {
    if (onNew) onNew();
    else router.push("/chat");
    onClose?.();
  }

  const content = (
    <>
      <div className="mb-4 flex items-center gap-2.5 px-1 pt-0.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-[5px] border border-white/15 bg-gradient-to-br from-indigo-400 via-indigo-500 to-blue-600 text-[11px] font-bold text-white shadow-[0_12px_28px_-12px_rgba(99,102,241,0.95)]">
          iX
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-[0.08em] text-white">iFYNX AI STUDIO</p>
          <p className="mt-0.5 text-[10px] font-medium text-slate-400">Multi-model workspace</p>
        </div>
      </div>

      <button onClick={handleNew} className="mb-3 flex w-full items-center justify-center gap-2 rounded-[5px] border border-white/10 bg-white px-3 py-2.5 text-[12px] font-semibold text-slate-900 shadow-[0_16px_34px_-18px_rgba(96,165,250,0.75)] transition hover:-translate-y-0.5 hover:bg-blue-50">
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden>
          <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
        New conversation
      </button>

      <nav aria-label="Workspace" className="sidebar-scrollbar mb-3 max-h-[47vh] space-y-2 overflow-y-auto pr-1">
        {NAV_GROUPS.map((group) => <div key={group.label}>
          <p className="mb-0.5 px-2 text-[7px] font-semibold uppercase tracking-[0.2em] text-slate-600">{group.label}</p>
          <div className="space-y-0.5">{group.items.map((item) => {
            const active = pathname === item.href;
            return <Link key={item.href} href={item.href} onClick={onClose} className={`group flex items-center gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[11px] font-medium transition ${active ? "bg-white/[0.11] text-white shadow-[inset_2px_0_0_#818cf8]" : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"}`}><span className={active ? "text-indigo-300" : "text-slate-500 group-hover:text-slate-300"}><NavGlyph icon={item.icon} /></span><span className="flex-1">{item.label}</span></Link>;
          })}</div>
        </div>)}
      </nav>

      <div className="h-px bg-white/[0.07]" />

      <div className="mt-3 flex min-h-0 flex-1 flex-col">
        {isChatWorkspace ? (
          <>
            <div className="mb-1.5 flex items-center justify-between px-1">
              <p className="text-[8px] font-semibold uppercase tracking-[0.2em] text-slate-500">Recent conversations</p>
              <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[9px] text-slate-400">{chats.length}</span>
            </div>

            <div className="sidebar-scrollbar min-h-0 flex-1 space-y-1 overflow-y-auto pr-1.5">
              {chats.map((chat) => (
                <div
                  key={chat.id}
                  className={`group relative rounded-[5px] border px-2.5 py-2 transition ${chat.id === activeId ? "border-indigo-400/35 bg-indigo-400/12 shadow-[inset_2px_0_0_#818cf8]" : "border-white/[0.06] bg-white/[0.025] hover:border-white/10 hover:bg-white/[0.055]"}`}
                >
                  <button onClick={() => handleSelect(chat.id)} title={chat.title} aria-label={`Open ${chat.title} chat history`} className="w-full pr-6 text-left">
                    <div className={`truncate text-[11px] font-medium leading-4 ${chat.id === activeId ? "text-white" : "text-slate-300"}`}>{chat.title}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-[8px] text-slate-500">
                      <span className={`h-1 w-1 rounded-full ${chat.id === activeId ? "bg-indigo-400" : "bg-slate-600"}`} />
                      {chat.messages.length} messages
                    </div>
                  </button>
                  {onDelete ? (
                    <button onClick={() => onDelete(chat.id)} aria-label={`Delete ${chat.title}`} title="Delete conversation" className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[5px] text-slate-600 opacity-0 transition hover:bg-white/[0.07] hover:text-rose-300 group-hover:opacity-100 focus:opacity-100">
                      <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" aria-hidden><path d="M5 7h14M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5m4-5v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="rounded-[5px] border border-white/[0.08] bg-white/[0.035] p-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-200">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.75)]" />
              Shared workspace
            </div>
            <p className="mt-2 text-[9px] leading-4 text-slate-500">Agents, knowledge, workflows, runs, and governance use one local data store.</p>
          </div>
        )}
      </div>

      <div className="mt-3 border-t border-white/[0.07] pt-3">
        <Link href="/settings" onClick={onClose} className={`flex items-center gap-2.5 rounded-[5px] px-2.5 py-2 text-[12px] font-medium transition ${pathname === "/settings" ? "bg-white/[0.11] text-white" : "text-slate-400 hover:bg-white/[0.06] hover:text-white"}`}>
          <span className={pathname === "/settings" ? "text-indigo-300" : "text-slate-500"}><NavGlyph icon="settings" /></span>
          Settings
        </Link>
        <div className="mt-2 flex items-center justify-between px-2.5 text-[8px] text-slate-600">
          <span>Local workspace</span>
          <span className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Ready</span>
        </div>
      </div>
    </>
  );

  return (
    <>
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      <aside
        className={`sidebar-surface fixed inset-y-0 left-0 z-50 flex w-[min(16rem,88vw)] shrink-0 flex-col p-3 transition-transform duration-300 lg:static lg:z-10 lg:h-screen lg:w-[256px] lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {content}
      </aside>
    </>
  );
}
