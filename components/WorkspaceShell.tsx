"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import AppShell from "./AppShell";
import Sidebar from "./Sidebar";

export default function WorkspaceShell({
  eyebrow,
  title,
  description,
  action,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <AppShell>
      <div className="relative z-10 flex h-screen overflow-hidden">
        <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
        <section className="flex min-w-0 flex-1 flex-col">
          <header className="topbar-surface flex min-h-[72px] items-center gap-4 px-4 sm:px-6 lg:px-8">
            <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open navigation" className="btn-ghost rounded-xl p-2.5 lg:hidden">
              <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-semibold uppercase tracking-[0.24em] text-indigo-600">{eyebrow}</p>
              <h1 className="mt-1 truncate text-lg font-semibold tracking-[-0.02em] text-slate-950 sm:text-xl">{title}</h1>
            </div>
            {action ? <div className="shrink-0">{action}</div> : null}
          </header>

          <main className="thin-scrollbar-light flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
              <p className="mb-7 max-w-3xl text-sm leading-6 text-slate-500">{description}</p>
              {children}
            </div>
          </main>
        </section>
      </div>
    </AppShell>
  );
}
