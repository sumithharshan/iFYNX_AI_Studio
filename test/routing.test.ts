import { expect, it } from "vitest";
import { fallbackProviders, pickProvider } from "../lib/router";
import { DEFAULT_SETTINGS } from "../lib/storage";
import type { AppSettings } from "../lib/types";

type Provider = keyof AppSettings["providers"];

function configured(...available: Provider[]) {
  const settings = structuredClone(DEFAULT_SETTINGS);
  for (const provider of Object.keys(settings.providers) as Provider[]) {
    Object.assign(settings.providers[provider], { enabled: available.includes(provider), serverConfigured: true, apiKey: "" });
  }
  return settings;
}

it("honors an active provider, switching only if it becomes unavailable", () => {
  const settings = configured("gemini", "nvidia");
  settings.activeProvider = "gemini";
  expect(pickProvider(settings, "Fix a bug", [])).toBe("gemini");
  settings.providers.gemini.enabled = false;
  expect(pickProvider(settings, "Fix a bug", [])).toBe("nvidia");
});

it.each([
  ["Fix this TypeScript error", "nvidia"],
  ["Review the PDF", "kimi"],
  ["Write a short greeting", "xai"],
  ["Hello", "nvidia"],
])("routes %s among configured providers", (message, expected) => {
  const settings = configured("gemini", "kimi", "xai", "nvidia");
  expect(pickProvider(settings, message, [])).toBe(expected);
});

it("gives images priority and distinguishes a long document from a short note", () => {
  const settings = configured("nvidia", "gemini", "kimi");
  const file = { id: "f", type: "text/plain", name: "notes.txt", size: 7001 };
  expect(pickProvider(settings, "Fix a bug", [{ ...file, dataUrl: "data:image/png;base64,YQ==" }])).toBe("gemini");
  expect(pickProvider(settings, "Help", [{ ...file, text: "x".repeat(7001) }])).toBe("kimi");
  expect(pickProvider(settings, "Help", [{ ...file, text: "x".repeat(7000) }])).toBe("nvidia");
});

it("keeps the only available provider and handles an unconfigured workspace", () => {
  const settings = configured("openai");
  expect(pickProvider(settings, "Code", [])).toBe("openai");
  settings.providers.openai.serverConfigured = false;
  expect(pickProvider(settings, "Hello", [])).toBe("openai");
  settings.providers.openai.enabled = false;
  expect(pickProvider(settings, "Hello", [])).toBe("nvidia");
});

it("returns only usable alternatives in priority order and resolves custom models", () => {
  const settings = configured("openai", "kimi", "nvidia", "gemini");
  settings.providers.kimi.serverConfigured = false;
  Object.assign(settings.providers.gemini, { model: "custom", customModel: "  local-model  " });
  const alternatives = fallbackProviders(settings, "openai");
  expect(alternatives.map(item => item.provider)).toEqual(["nvidia", "gemini"]);
  expect(alternatives[1]).toMatchObject({ model: "local-model", enabled: true });
});
