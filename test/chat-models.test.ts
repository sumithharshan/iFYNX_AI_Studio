import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, mergeSettings } from "../lib/storage";
import { chatModelOptions, isChatModelUsable, normalizeChatModelChoice } from "../lib/chat-models";

describe("chatModelOptions", () => {
  it("always includes Auto Router", () => {
    const options = chatModelOptions(DEFAULT_SETTINGS);
    expect(options[0]).toMatchObject({ id: "auto", label: "Auto Router" });
  });

  it("lists only enabled providers from settings", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      providers: {
        ...DEFAULT_SETTINGS.providers,
        openai: { ...DEFAULT_SETTINGS.providers.openai, enabled: true, apiKey: "sk-test" },
        anthropic: { ...DEFAULT_SETTINGS.providers.anthropic, enabled: false, apiKey: "sk-ant" },
        gemini: { ...DEFAULT_SETTINGS.providers.gemini, enabled: true, apiKey: "" },
      },
    };
    const ids = chatModelOptions(settings).map((item) => item.id);
    expect(ids).toContain("openai");
    expect(ids).not.toContain("anthropic");
    expect(ids).toContain("gemini");
  });

  it("marks enabled providers without keys as disabled", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      providers: {
        ...DEFAULT_SETTINGS.providers,
        gemini: { ...DEFAULT_SETTINGS.providers.gemini, enabled: true, apiKey: "" },
      },
    };
    const gemini = chatModelOptions(settings).find((item) => item.id === "gemini");
    expect(gemini?.disabled).toBe(true);
    expect(isChatModelUsable(settings, "gemini")).toBe(false);
  });

  it("normalizes invalid selection back to auto", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      providers: {
        ...DEFAULT_SETTINGS.providers,
        nvidia: { ...DEFAULT_SETTINGS.providers.nvidia, enabled: false },
      },
    };
    expect(normalizeChatModelChoice(settings, "nvidia")).toBe("auto");
  });

  it("migrates the rejected legacy NVIDIA default", () => {
    const settings = mergeSettings({
      providers: {
        nvidia: {
          ...DEFAULT_SETTINGS.providers.nvidia,
          model: "nvidia/llama-3.1-nemotron-70b-instruct",
        },
      } as typeof DEFAULT_SETTINGS.providers,
    });

    expect(settings.providers.nvidia.model).toBe("meta/llama-3.1-8b-instruct");
  });
});
