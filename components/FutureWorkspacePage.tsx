import Link from "next/link";
import WorkspaceShell from "./WorkspaceShell";

type FeatureCard = {
  title: string;
  description: string;
  meta: string;
  accent: "indigo" | "cyan" | "emerald" | "amber" | "violet";
};

const accentClasses: Record<FeatureCard["accent"], string> = {
  indigo: "border-indigo-200/70 bg-indigo-50 text-indigo-700",
  cyan: "border-cyan-200/70 bg-cyan-50 text-cyan-700",
  emerald: "border-emerald-200/70 bg-emerald-50 text-emerald-700",
  amber: "border-amber-200/70 bg-amber-50 text-amber-700",
  violet: "border-violet-200/70 bg-violet-50 text-violet-700",
};

export default function FutureWorkspacePage({
  eyebrow,
  title,
  description,
  metric,
  metricLabel,
  cards,
}: {
  eyebrow: string;
  title: string;
  description: string;
  metric: string;
  metricLabel: string;
  cards: FeatureCard[];
}) {
  return (
    <WorkspaceShell
      eyebrow={eyebrow}
      title={title}
      description={description}
      action={<Link href="/chat" className="btn-primary inline-flex rounded-xl px-4 py-2.5 text-xs font-semibold">Open studio chat</Link>}
    >
      <section className="workspace-hero rounded-[26px] p-6 sm:p-8">
        <div className="relative z-10 grid gap-7 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/80 px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-indigo-700">
              <i className="h-1.5 w-1.5 rounded-full bg-indigo-500" /> Future-ready module
            </span>
            <h2 className="mt-5 max-w-3xl text-3xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-[40px] sm:leading-[1.08]">Built into the workspace, ready for the next phase.</h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-500">The interface and navigation are in place now, so future functionality can be added without restructuring the core chat experience.</p>
          </div>
          <div className="rounded-2xl border border-white/80 bg-white/75 px-6 py-5 text-left shadow-[0_18px_50px_-30px_rgba(30,64,175,0.5)] lg:min-w-44">
            <p className="text-3xl font-semibold tracking-[-0.04em] text-slate-950">{metric}</p>
            <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.15em] text-slate-400">{metricLabel}</p>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((card, index) => (
          <article key={card.title} className="workspace-card group rounded-2xl p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl border text-xs font-semibold ${accentClasses[card.accent]}`}>{String(index + 1).padStart(2, "0")}</span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-slate-400">Planned</span>
            </div>
            <h3 className="mt-6 text-lg font-semibold tracking-[-0.02em] text-slate-900">{card.title}</h3>
            <p className="mt-2 min-h-16 text-sm leading-6 text-slate-500">{card.description}</p>
            <div className="mt-5 border-t border-slate-100 pt-4 text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">{card.meta}</div>
          </article>
        ))}
      </div>
    </WorkspaceShell>
  );
}
