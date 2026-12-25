import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ProviderChatRequest } from "../lib/types";

const resolveKey = vi.hoisted(() => vi.fn());
vi.mock("../lib/server-api-keys", async original => ({
  ...await original<typeof import("../lib/server-api-keys")>(),
  getResolvedApiKey: resolveKey,
}));
vi.mock("../lib/supabase/config", () => ({ isSaaSEnabled: () => false }));

const upstream = vi.fn();
let post: typeof import("../app/api/chat/route").POST;
beforeEach(async () => {
  // The route selects its engine once at module initialization.
  vi.resetModules();
  vi.stubEnv("AI_ENGINE", "native");
  vi.stubEnv("NVIDIA_BASE_URL", "");
  vi.stubGlobal("fetch", upstream);
  resolveKey.mockResolvedValue("fixture");
  post = (await import("../app/api/chat/route")).POST;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function send(overrides: Partial<ProviderChatRequest>) {
  const body: ProviderChatRequest = {
    provider: "openai", model: "test-model", stream: false, maxTokens: 128,
    systemPrompt: "Summarize", temperature: 0.2,
    messages: [{ role: "user", content: "Release notes" }],
    ...overrides,
  };
  return post(new Request("http://localhost/api/chat", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
}

const payload = () => JSON.parse(upstream.mock.calls[0][1].body);
const throttled = () => Response.json({ error: { message: "quota exhausted" } }, { status: 429 });

it.each([
  ["openai", "api.openai.com"], ["deepseek", "api.deepseek.com"],
  ["xai", "api.x.ai"], ["nvidia", "integrate.api.nvidia.com"],
] as const)("uses the %s endpoint and includes the system message first", async (provider, host) => {
  upstream.mockResolvedValue(Response.json({ choices: [{ message: { content: "Summary" } }] }));
  const response = await send({ provider });
  expect(await response.json()).toEqual({ content: "Summary" });
  expect(upstream).toHaveBeenCalledWith("https://" + host + "/v1/chat/completions", expect.objectContaining({
    method: "POST", headers: expect.objectContaining({ Authorization: "Bearer fixture" }),
  }));
  expect(payload()).toEqual({
    model: "test-model", max_tokens: 128, temperature: 0.2, stream: false,
    messages: [{ role: "system", content: "Summarize" }, { role: "user", content: "Release notes" }],
  });
});

it.each([
  ["kimi-k3", "xhigh", { reasoning_effort: "max" }],
  ["kimi-k3", "medium", { reasoning_effort: "high" }],
  ["kimi-k3", "minimal", { reasoning_effort: "low" }],
  ["kimi-k2.6", "off", { thinking: { type: "disabled" } }],
  ["kimi-k2.6", "high", { thinking: { type: "enabled" } }],
] as const)("maps %s effort %s without sending temperature", async (model, reasoningEffort, expected) => {
  upstream.mockResolvedValue(Response.json({ choices: [] }));
  const result = await send({ provider: "kimi", model, reasoningEffort });
  expect(await result.json()).toEqual({ content: "" });
  expect(payload()).toMatchObject(expected);
  expect(payload()).not.toHaveProperty("temperature");
});

const mixed: ProviderChatRequest["messages"] = [
  { role: "assistant", content: "Which one?" },
  { role: "user", content: [
    { type: "text", text: "This diagram" },
    { type: "image_url", image_url: { url: "data:image/jpeg;base64,QUJD" } },
  ] },
];

it("preserves assistant turns and image types in Claude message blocks", async () => {
  upstream.mockResolvedValue(Response.json({ content: [{ text: "A" }, {}, { text: "B" }] }));
  const response = await send({ provider: "anthropic", messages: mixed });
  expect(await response.json()).toEqual({ content: "AB" });
  expect(payload()).toMatchObject({
    system: "Summarize", messages: [
      { role: "assistant", content: [{ type: "text", text: "Which one?" }] },
      { role: "user", content: [
        { type: "text", text: "This diagram\n[Image attached]" },
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QUJD" } },
      ] },
    ],
  });
});

it("maps Gemini roles, inline images and generation limits", async () => {
  upstream.mockResolvedValue(Response.json({ candidates: [{ content: { parts: [{ text: "A" }, {}, { text: "B" }] } }] }));
  const response = await send({ provider: "gemini", messages: mixed, model: "model/name" });
  expect(await response.json()).toEqual({ content: "AB" });
  expect(upstream.mock.calls[0][0]).toContain("model%2Fname:generateContent");
  expect(payload()).toMatchObject({
    system_instruction: { parts: [{ text: "Summarize" }] },
    generationConfig: { maxOutputTokens: 128, temperature: 0.2 },
    contents: [
      { role: "model", parts: [{ text: "Which one?" }] },
      { role: "user", parts: [
        { text: "This diagram\n[Image attached]" },
        { inline_data: { mime_type: "image/jpeg", data: "QUJD" } },
      ] },
    ],
  });
});

it.each([
  ["openai", (text: string) => ({ choices: [{ delta: { content: text } }] })],
  ["anthropic", (text: string) => ({ delta: { text } })],
  ["gemini", (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] })],
] as const)("decodes %s streams across UTF-8 boundaries and flushes a final unterminated event", async (provider, delta) => {
  const wire = "data: malformed\n\ndata: " + JSON.stringify(delta("مرحبا")) +
    "\n\ndata: {}\n\ndata: [DONE]\n\ndata: " + JSON.stringify(delta("!"));
  const bytes = new TextEncoder().encode(wire);
  const split = bytes.findIndex(byte => byte > 127) + 1;
  upstream.mockResolvedValue(new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, split));
      controller.enqueue(bytes.slice(split));
      controller.close();
    },
  })));
  const response = await send({ stream: true, provider });
  expect(response.headers.get("cache-control")).toBe("no-cache");
  expect(await response.text()).toBe("مرحبا!");
});

it("reports a missing upstream stream", async () => {
  upstream.mockResolvedValue(new Response(null));
  const result = await send({ stream: true });
  expect(result.status).toBe(500);
  expect(await result.text()).toContain("No stream");
});

it("skips unusable alternatives and identifies the provider that actually replied", async () => {
  resolveKey.mockImplementation(async provider => provider === "kimi" ? "" : "fixture");
  upstream.mockResolvedValueOnce(throttled()).mockResolvedValueOnce(throttled())
    .mockResolvedValueOnce(Response.json({ candidates: [{ content: { parts: [{ text: "Recovered" }] } }] }));
  const result = await send({ fallbackEnabled: true, fallbackProviders: [
    { provider: "openai", model: "repeat", enabled: true },
    { provider: "xai", model: "disabled", enabled: false },
    { provider: "nvidia", model: "", enabled: true },
    { provider: "kimi", model: "unconfigured", enabled: true },
    { provider: "anthropic", model: "busy", enabled: true },
    { provider: "gemini", model: "backup", enabled: true },
  ] });
  expect(upstream).toHaveBeenCalledTimes(3);
  expect(result.headers.get("x-ai-provider")).toBe("gemini");
  expect(result.headers.get("x-ai-model")).toBe("backup");
  expect(await result.json()).toEqual({ content: "Recovered" });
});

it("reports the original rate limit if the secondary provider also fails", async () => {
  upstream.mockResolvedValueOnce(throttled()).mockResolvedValueOnce(new Response(null, { status: 503 }));
  const result = await send({ fallbackEnabled: true, fallbackProviders: [
    { provider: "gemini", model: "backup", enabled: true },
  ] });
  expect(result.status).toBe(429);
  expect(await result.text()).toContain("rate limit");
});

it("rejects a missing key or model locally and keeps transport errors private", async () => {
  resolveKey.mockResolvedValueOnce("");
  expect((await send({})).status).toBe(400);
  expect((await send({ model: "" })).status).toBe(400);
  expect(upstream).not.toHaveBeenCalled();
  upstream.mockRejectedValue(new Error("private transport details"));
  const failed = await send({});
  expect(failed.status).toBe(500);
  expect(await failed.text()).toBe("Chat request failed.");
});
