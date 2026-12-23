import { isSaaSEnabled } from "./supabase/config";

export function localStudioRequest(request: Request): boolean {
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return /^(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/i.test(host)
    && (process.env.NODE_ENV !== "production" || process.env.STUDIO_LOOPBACK === "1");
}

export async function checkStudioAccess(request: Request): Promise<Response | null> {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  if (request.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && origin !== `${url.protocol}//${host}`)) {
    return new Response("Use the studio from its own origin.", { status: 403 });
  }
  if (request.method === "POST" && !/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return new Response("Expected a JSON request.", { status: 415 });
  }
  if (!isSaaSEnabled()) {
    return localStudioRequest(request) ? null : new Response("Hosted API access requires authentication.", { status: 403 });
  }
  try {
    const { getCurrentUser } = await import("./supabase/server");
    const user = await getCurrentUser();
    if (!user) return new Response("Sign in to continue.", { status: 401 });
    return null;
  } catch {
    return new Response("Unable to verify the current session.", { status: 503 });
  }
}
