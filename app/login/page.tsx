import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import AuthForm from "@/components/AuthForm";
import { BRAND } from "@/lib/brand";
import { isSaaSEnabled } from "@/lib/supabase/config";
import { getCurrentUser } from "@/lib/supabase/server";

export const metadata = { title: `Sign in · ${BRAND.productName}` };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  // Local-first mode: there is no account system, so go straight to the app.
  if (!isSaaSEnabled()) redirect("/chat");

  const user = await getCurrentUser();
  if (user) redirect("/chat");

  const { next } = await searchParams;

  return (
    <AppShell>
      <main className="relative z-10 mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-sm font-bold text-white shadow-[0_18px_38px_-18px_rgba(79,70,229,0.8)]">FG</div>
          <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.32em] text-indigo-600">{BRAND.productName}</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-slate-950">Welcome back</h1>
          <p className="mt-2 text-sm text-slate-500">Sign in to continue to your intelligent workspace.</p>
        </div>
        <AuthForm next={next} />
      </main>
    </AppShell>
  );
}
