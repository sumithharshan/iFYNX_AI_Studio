import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

type Cookie = { name: string; value: string; options?: { httpOnly: boolean } };
type CookieAdapter = { getAll(): Cookie[]; setAll(values: Cookie[]): void };

const auth = {
  getUser: vi.fn(), verifyOtp: vi.fn(), exchangeCodeForSession: vi.fn(), signOut: vi.fn(),
};
const server = vi.fn((_url: string, _key: string, options: { cookies: CookieAdapter }) => ({
  auth, cookies: options.cookies,
}));
const browser = vi.fn(() => ({ auth }));
const store = { getAll: vi.fn(), set: vi.fn() };
vi.mock("@supabase/ssr", () => ({ createServerClient: server, createBrowserClient: browser }));
vi.mock("next/headers", () => ({ cookies: async () => store }));

const origin = "https://studio.example";
const request = (path: string) => new NextRequest(origin + path);
const signedIn = { data: { user: { id: "member" } } };
const refreshed = { name: "session", value: "updated", options: { httpOnly: true } };

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://auth.example");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fixture");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  auth.getUser.mockResolvedValue({ data: { user: null } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("keeps local mode independent of session and account services", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", " ");
  const { middleware } = await import("../middleware");
  const { getSupabaseBrowserClient } = await import("../lib/supabase/client");
  const { getCurrentUser, getSupabaseAdminClient } = await import("../lib/supabase/server");
  const { GET } = await import("../app/auth/callback/route");
  expect((await middleware(request("/chat"))).status).toBe(200);
  expect(getSupabaseBrowserClient()).toBeNull();
  expect(await getCurrentUser()).toBeNull();
  expect(getSupabaseAdminClient()).toBeNull();
  expect((await GET(request("/auth/callback?code=local"))).headers.get("location")).toBe(origin + "/chat");
  expect(server).not.toHaveBeenCalled();
  expect(browser).not.toHaveBeenCalled();
});

it("reuses the browser client without sharing cookies with the admin client", async () => {
  const { getSupabaseBrowserClient } = await import("../lib/supabase/client");
  const { getSupabaseAdminClient } = await import("../lib/supabase/server");
  const { hasServiceRole } = await import("../lib/supabase/config");
  expect(getSupabaseBrowserClient()).toBe(getSupabaseBrowserClient());
  expect(browser).toHaveBeenCalledTimes(1);
  expect(hasServiceRole()).toBe(false);
  expect(getSupabaseAdminClient()).toBeNull();
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", " test-admin ");
  expect(hasServiceRole()).toBe(true);
  getSupabaseAdminClient();
  const [, key, { cookies }] = server.mock.calls[0];
  expect(key).toBe("test-admin");
  expect(cookies.getAll()).toEqual([]);
  cookies.setAll([refreshed]);
  expect(store.set).not.toHaveBeenCalled();
});

it("bridges request cookies and handles read-only server component stores", async () => {
  const { getCurrentUser } = await import("../lib/supabase/server");
  auth.getUser.mockResolvedValueOnce(signedIn);
  expect(await getCurrentUser()).toEqual(signedIn.data.user);
  const { cookies } = server.mock.calls[0][2];
  store.getAll.mockReturnValueOnce([{ name: "session", value: "old" }]);
  expect(cookies.getAll()).toEqual([{ name: "session", value: "old" }]);
  cookies.setAll([refreshed]);
  expect(store.set).toHaveBeenCalledWith("session", "updated", refreshed.options);
  store.set.mockImplementationOnce(() => { throw new Error("Read-only"); });
  expect(() => cookies.setAll([refreshed])).not.toThrow();
});

it.each(["/settings", "/settings/models", "/chat/history"])("returns guests to %s after login", async path => {
  const { middleware } = await import("../middleware");
  const response = await middleware(request(path));
  const url = new URL(response.headers.get("location")!);
  expect(url.pathname).toBe("/login");
  expect(url.searchParams.get("next")).toBe(path);
});

it("passes similar public paths through and clears login parameters for members", async () => {
  const { middleware } = await import("../middleware");
  expect((await middleware(request("/chatty"))).status).toBe(200);
  auth.getUser.mockResolvedValueOnce(signedIn);
  const response = await middleware(request("/login?next=/settings"));
  expect(response.headers.get("location")).toBe(origin + "/chat");
});

it("propagates a refresh to the current request and outgoing session cookie", async () => {
  const { middleware } = await import("../middleware");
  const req = request("/chat");
  req.cookies.set("session", "old");
  auth.getUser.mockImplementationOnce(async () => {
    const { cookies } = server.mock.calls[0][2];
    expect(cookies.getAll()).toEqual([{ name: "session", value: "old" }]);
    cookies.setAll([refreshed]);
    return signedIn;
  });
  const response = await middleware(req);
  expect(req.cookies.get("session")?.value).toBe("updated");
  expect(response.cookies.get("session")).toMatchObject({ value: "updated", httpOnly: true });
});

it("exchanges the callback code and redirects to the requested local page", async () => {
  const { GET } = await import("../app/auth/callback/route");
  auth.exchangeCodeForSession.mockResolvedValueOnce({ error: null });
  const response = await GET(request("/auth/callback?code=sample&next=/settings"));
  expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("sample");
  expect(response.headers.get("location")).toBe(origin + "/settings");
});

it("verifies email links and falls back to chat for non-local destinations", async () => {
  const { GET } = await import("../app/auth/callback/route");
  auth.verifyOtp.mockResolvedValueOnce({ error: null });
  const response = await GET(request("/auth/callback?token_hash=sample&type=invite&next=https://other.example"));
  expect(auth.verifyOtp).toHaveBeenCalledWith({ type: "invite", token_hash: "sample" });
  expect(response.headers.get("location")).toBe(origin + "/chat");
});

it.each(["", "?code=expired", "?token_hash=expired&type=email"])("handles incomplete or expired callbacks %s", async query => {
  const { GET } = await import("../app/auth/callback/route");
  auth.exchangeCodeForSession.mockResolvedValue({ error: "expired" });
  auth.verifyOtp.mockResolvedValue({ error: "expired" });
  const response = await GET(request("/auth/callback" + query));
  expect(response.headers.get("location")).toBe(origin + "/login?error=auth_callback_failed");
});

it("redirects sign-out POSTs with a 303 to prevent replay", async () => {
  const { POST } = await import("../app/auth/signout/route");
  const response = await POST(new NextRequest(origin + "/auth/signout", { method: "POST" }));
  expect(auth.signOut).toHaveBeenCalledOnce();
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe(origin + "/login");
});

it("distinguishes a guest, a service outage and a verified user for hosted API access", async () => {
  const { checkStudioAccess } = await import("../lib/studio-access");
  const req = request("/api/agent-prompts");
  expect((await checkStudioAccess(req))?.status).toBe(401);
  auth.getUser.mockRejectedValueOnce(new Error("offline"));
  expect((await checkStudioAccess(req))?.status).toBe(503);
  auth.getUser.mockResolvedValueOnce(signedIn);
  expect(await checkStudioAccess(req)).toBeNull();
});
