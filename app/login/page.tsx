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
          <p className="text-xs font-medium uppercase tracking-[0.32em] text-blue-300">{BRAND.productName}</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white">Welcome back</h1>
          <p className="mt-2 text-sm text-slate-400">Sign in or create an account to continue.</p>
        </div>
        <AuthForm next={next} />
      </main>
    </AppShell>
  );
}
