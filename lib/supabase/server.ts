import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_ANON_KEY, SUPABASE_URL, serviceRoleKey } from "./config";

/**
 * Server Supabase client bound to the request cookies (Next 15: `cookies()` is
 * async). Use in Server Components, Route Handlers, and Server Actions to read
 * the authenticated user and run RLS-protected queries as that user.
 *
 * Returns `null` when SaaS mode is disabled.
 */
export async function getSupabaseServerClient() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // `setAll` is called from a Server Component where mutating cookies is
          // not allowed. Session refresh is handled in middleware, so this is safe
          // to ignore.
        }
      },
    },
  });
}

/**
 * Privileged service-role client (server only). BYPASSES RLS — use only for
 * trusted server logic (e.g. writing usage_events). Never expose to the client.
 *
 * Returns `null` when the service-role key is not configured.
 */
export function getSupabaseAdminClient() {
  const key = serviceRoleKey();
  if (!SUPABASE_URL || !key) return null;

  return createServerClient(SUPABASE_URL, key, {
    cookies: {
      getAll() {
        return [];
      },
      setAll() {
        // No cookie persistence for the admin client.
      },
    },
  });
}

/** Convenience: the current authenticated user (or null). Verifies via Auth server. */
export async function getCurrentUser() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
