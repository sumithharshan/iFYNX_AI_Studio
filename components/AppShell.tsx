import type { ReactNode } from "react";

export default function AppShell({ children }: { children: ReactNode }) {
  return <div className="app-canvas relative min-h-screen text-slate-900 selection:bg-indigo-100 selection:text-indigo-950">{children}</div>;
}
