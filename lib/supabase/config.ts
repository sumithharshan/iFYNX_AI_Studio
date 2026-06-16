/**
 * Central place to read Supabase configuration and decide whether the app runs
 * in "SaaS mode".
 *
 * Design rule: the product is local-first by default. SaaS features (auth, cloud
 * sync, encrypted BYOK in DB) only switch on when the public Supabase env vars
 * are present. When they are absent, every SaaS helper degrades to a safe no-op
 * so the existing single-user experience is never broken.
 */

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";

/** True when public Supabase credentials are configured (client + server safe). */
export function isSaaSEnabled(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

/** Service-role key (server only). Never import this into client components. */
export function serviceRoleKey(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
}

/** True when the server can perform privileged DB writes (usage events, etc.). */
export function hasServiceRole(): boolean {
  return isSaaSEnabled() && Boolean(serviceRoleKey());
}
