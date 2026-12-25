import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as chat } from "../app/api/chat/route";
import { POST as plan } from "../app/api/orchestrate/plan/route";
import { POST as models } from "../app/api/models/route";
import { POST as generate } from "../app/api/generate-image/route";
import { DEFAULT_SETTINGS } from "../lib/storage";
import type { ProviderChatRequest } from "../lib/types";

const sdk = vi.hoisted(() => ({ complete: vi.fn(), stream: vi.fn() }));
const key = vi.hoisted(() => vi.fn());
vi.mock("@earendil-works/pi-ai", () => sdk);
vi.mock("../lib/server-api-keys", async importOriginal => ({
  ...await importOriginal<typeof import("../lib/server-api-keys")>(),
  getResolvedApiKey: key,
}));
vi.mock("../lib/supabase/config", () => ({ isSaaSEnabled: () => false }));

function post(payload: unknown, origin = "http://localhost") {
  return new Request("http://localhost/api", {
    method: "POST", headers: { "content-type": "application/json", origin },
    body: JSON.stringify(payload),
  });
}

const prompt: ProviderChatRequest = {
  provider: "openai", model: "gpt-4.1", stream: false,
  messages: [{ role: "user", content: "Check the draft" }],
  systemPrompt: "Review copy", maxTokens: 200, temperature: 0.3,
};
const answer = (text: string) => ({
  stopReason: "stop", content: [{ type: "thinking", thinking: "internal" }, { type: "text", text }],
});

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  key.mockResolvedValue("fixture-only");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each([chat, plan, models, generate])("rejects foreign origins before looking up credentials", async route => {
  const response = await route(post(prompt, "https://example.org"));
  expect(response.status).toBe(403);
  expect(key).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("rejects malformed chat requests and missing configuration without calling the SDK", async () => {
  expect((await chat(post({ ...prompt, messages: null }))).status).toBe(400);
  expect((await chat(post({ ...prompt, model: "" }))).status).toBe(400);
  key.mockResolvedValueOnce("");
  expect((await chat(post(prompt))).status).toBe(400);
  expect(sdk.complete).not.toHaveBeenCalled();
});

it.each(["openai", "gemini", "anthropic", "nvidia", "deepseek", "kimi", "xai"])(
  "converts history and respects the image capabilities of %s", async provider => {
    const image = { type: "image_url", image_url: { url: "data:image/png;base64,YQ==" } };
    sdk.complete.mockResolvedValueOnce(answer("Reviewed"));
    const response = await chat(post({
      ...prompt, provider, model: provider === "kimi" ? "kimi-k3" : "example", reasoningEffort: "off",
      messages: [
        { role: "assistant", content: [{ type: "text", text: "Earlier" }, image] },
        { role: "user", content: [{ type: "text", text: "Describe" }, image] },
      ],
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ content: "Reviewed" });
    const [model, context, options] = sdk.complete.mock.calls[0];
    expect(context.systemPrompt).toBe(prompt.systemPrompt);
    expect(context.messages[0].content).toEqual([{ type: "text", text: "Earlier" }]);
    expect(context.messages[1].content[0]).toEqual({ type: "text", text: "Describe" });
    if (provider === "deepseek" || provider === "xai") {
      expect(context.messages[1].content).toHaveLength(1);
    } else {
      expect(context.messages[1].content[1]).toMatchObject({ type: "image", mimeType: "image/png", data: "YQ==" });
    }
    if (provider === "kimi") expect(options.temperature).toBeUndefined();
    if (provider === "nvidia") expect(model.compat.supportsDeveloperRole).toBe(false);
  },
);

it("skips disabled and unconfigured fallbacks, then identifies the provider that answered", async () => {
  sdk.complete.mockResolvedValueOnce({ stopReason: "error", errorMessage: "rate limit" })
    .mockResolvedValueOnce(answer("Recovered"));
  key.mockImplementation(async provider => provider === "gemini" ? "" : "fixture-only");
  const response = await chat(post({
    ...prompt, fallbackEnabled: true, fallbackProviders: [
      { provider: "openai", model: "same", enabled: true },
      { provider: "nvidia", model: "unused", enabled: false },
      { provider: "gemini", model: "missing", enabled: true },
      { provider: "anthropic", model: "alternate", enabled: true },
    ],
  }));
  expect(response.headers.get("x-ai-provider")).toBe("anthropic");
  expect(response.headers.get("x-ai-model")).toBe("alternate");
  expect(await response.json()).toEqual({ content: "Recovered" });
  expect(sdk.complete).toHaveBeenCalledTimes(2);
});

it("propagates the status code without leaking upstream details", async () => {
  sdk.complete.mockImplementationOnce(async (_model, _context, options) => {
    options.onResponse({ status: 429 });
    return { stopReason: "error", errorMessage: "429 quota fixture-only" };
  });
  const response = await chat(post(prompt));
  expect(response.status).toBe(429);
  expect(await response.text()).not.toContain("fixture-only");
});

function stream(events: unknown[]) {
  return {
    async *[Symbol.asyncIterator]() { yield* events; },
    result: async () => answer("Final response"),
  };
}

it("streams only visible text in order and supports final-only responses", async () => {
  sdk.stream.mockReturnValueOnce(stream([
    { type: "start" }, { type: "text_delta", delta: "Good " },
    { type: "thinking_delta", delta: "internal" }, { type: "text_delta", delta: "morning" },
  ])).mockReturnValueOnce(stream([]));
  const request = () => chat(post({ ...prompt, stream: true }));
  expect(await (await request()).text()).toBe("Good morning");
  expect(await (await request()).text()).toBe("Final response");
});

it("reports errors before a stream starts", async () => {
  sdk.stream.mockReturnValueOnce(stream([{ type: "error", error: { errorMessage: "quota" } }]));
  const response = await chat(post({ ...prompt, stream: true }));
  expect(response.status).toBe(502);
  expect(await response.text()).toMatch(/quota/);
});

it("handles valid and invalid planner responses through the chat route", async () => {
  const steps = [{ agent: "designer", goal: "Design form" }, { agent: "code", goal: "Build form" }];
  const request = () => plan(post({ settings: DEFAULT_SETTINGS, content: "Build a form", messages: prompt.messages }));
  sdk.complete.mockResolvedValueOnce(answer(JSON.stringify({ steps }))).mockResolvedValueOnce(answer("invalid"));
  expect(await (await request()).json()).toMatchObject({ ok: true, steps });
  expect(await (await request()).json()).toMatchObject({ ok: false });
});

it("distinguishes registry models from additional provider models", async () => {
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ data: [{ id: "gpt-4.1" }, { id: "custom-model" }] }));
  const result = await models(post({ provider: "openai" }));
  expect(await result.json()).toMatchObject({ verified: true, registryAvailable: ["gpt-4.1"], extraModels: ["custom-model"] });
  expect((await models(post({ provider: "unknown" }))).status).toBe(400);
});

it("rejects blank and disabled image requests without calling a provider", async () => {
  expect((await generate(post({ prompt: "  " }))).status).toBe(400);
  expect((await generate(post({ prompt: "Sky", imageGeneration: { enabled: false } }))).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});

it("separates Gemini captions from image parts and handles upstream failures", async () => {
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ candidates: [{ content: { parts: [
    { text: "A blue sky" }, { inlineData: { mimeType: "image/png", data: "YQ==" } },
  ] } }] })).mockResolvedValueOnce(new Response("quota", { status: 429 }));
  const request = () => generate(post({ prompt: "Sky", referenceDataUrl: "data:image/png;base64,YQ==" }));
  expect(await (await request()).json()).toMatchObject({
    text: "A blue sky", images: [{ mimeType: "image/png", dataUrl: "data:image/png;base64,YQ==" }],
  });
  expect((await request()).status).toBe(502);
});
