import { describe, expect, it } from "vitest";
import { chatModelOptions } from "../lib/chat-models";
import { modelsForProvider, supportsVision } from "../lib/model-registry";
import { pickProvider } from "../lib/router";
import { parseApiKeysFile, serializeApiKeysFile } from "../lib/server-api-keys";
import { DEFAULT_SETTINGS } from "../lib/storage";

function kimiOnlySettings() {
  return {
    ...DEFAULT_SETTINGS,
    providers: Object.fromEntries(
      Object.entries(DEFAULT_SETTINGS.providers).map(([provider, settings]) => [
        provider,
        {
          ...settings,
          enabled: provider === "kimi",
          apiKey: provider === "kimi" ? "moonshot-test-key" : "",
        },
      ])
    ) as typeof DEFAULT_SETTINGS.providers,
  };
}

describe("Kimi provider integration", () => {
  it("registers current Moonshot models and vision support", () => {
    const ids = modelsForProvider("kimi").map((model) => model.id);
    expect(ids).toContain("kimi-k3");
    expect(ids).toContain("kimi-k2.7-code");
    expect(ids).toContain("kimi-k2.6");
    expect(supportsVision("kimi", "kimi-k3")).toBe(true);
  });

  it("exposes a configured Kimi model in the chat picker", () => {
    const kimi = chatModelOptions(kimiOnlySettings()).find((option) => option.id === "kimi");
    expect(kimi).toMatchObject({ disabled: false, model: "kimi-k3" });
    expect(kimi?.label).toContain("Kimi K3");
  });

  it("routes to Kimi when it is the ready provider", () => {
    expect(pickProvider(kimiOnlySettings(), "Analyze this long document", [])).toBe("kimi");
  });

  it("reads and writes MOONSHOT_API_KEY in the local key format", () => {
    expect(parseApiKeysFile("MOONSHOT_API_KEY=moonshot-secret").kimi).toBe("moonshot-secret");
    expect(serializeApiKeysFile({ kimi: "moonshot-secret" })).toContain("MOONSHOT_API_KEY=moonshot-secret");
  });
});
