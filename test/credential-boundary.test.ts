import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "../app/api/keys/route";
import { providerReady } from "../lib/agent-routing";
import { parseProviderError } from "../lib/provider-errors";
import { parseGeminiImageError } from "../lib/image-generation";
import { readKeyStatus, withKeyStatus } from "../lib/settings-keys";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "../lib/storage";
import { checkStudioAccess } from "../lib/studio-access";

const disk = vi.hoisted(() => ({
  readFile: vi.fn(), writeFile: vi.fn(), rename: vi.fn(), unlink: vi.fn(),
}));
vi.mock("fs/promises", () => disk);
vi.mock("../lib/supabase/config", () => ({ isSaaSEnabled: () => false }));

const base = "http://127.0.0.1:3000";
const url = base + "/api/keys";
function update(keys: Record<string, string>, origin = base) {
  return POST(new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin },
    body: JSON.stringify({ keys }),
  }));
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("STUDIO_LOOPBACK", "");
  vi.stubEnv("GEMINI_API_KEY", "fixture-from-environment");
  disk.readFile.mockResolvedValue("# Keep this note\nOPENAI_API_KEY=fixture-from-file\n");
  disk.unlink.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("credential boundary", () => {
  it("returns only flags and never caches file or environment values", async () => {
    const response = await GET(new Request(url));
    expect(response.headers.get("cache-control")).toContain("no-store");
    const data = await response.json();
    expect(Object.keys(data).sort()).toEqual(["status", "writable"]);
    expect(data.status).toMatchObject({ openai: true, gemini: true });
    expect(Object.values(data.status).every((value) => typeof value === "boolean")).toBe(true);
    vi.stubGlobal("fetch", async () => Response.json(data));
    const settings = withKeyStatus(DEFAULT_SETTINGS, await readKeyStatus());
    expect(providerReady(settings, "gemini")).toBe(true);
    expect(settings.providers.gemini.apiKey).toBe("");
  });

  it("keeps unrelated entries when saving a single provider", async () => {
    const res = await update({ kimi: "fixture-new" });
    expect(res.status).toBe(200);
    const content = disk.writeFile.mock.calls[0][1];
    expect(content).toContain("# Keep this note\nOPENAI_API_KEY=fixture-from-file");
    expect(content).toContain("MOONSHOT_API_KEY=fixture-new");
    expect(content).not.toContain("fixture-from-environment");
    expect(disk.rename).toHaveBeenCalledOnce();
    expect(await res.text()).not.toContain("fixture");
  });

  it("preserves the original file when a read fails", async () => {
    disk.readFile.mockRejectedValueOnce(new Error("fixture failure"));
    const response = await update({ kimi: "fixture-new" });
    expect(response.status).toBe(500);
    expect(disk.writeFile).not.toHaveBeenCalled();
    expect(await response.text()).not.toContain("fixture");
  });

  it("rejects empty, unknown and multiline key updates", async () => {
    for (const keys of [{}, { kimi: "" }, { other: "value" }, { kimi: "value\nanother" }]) {
      expect((await update(keys as Record<string, string>)).status).toBe(400);
    }
    expect(disk.writeFile).not.toHaveBeenCalled();
  });

  it("rejects requests from another site and prevents hosted file writes", async () => {
    expect((await update({ kimi: "value" }, "https://example.org")).status).toBe(403);
    vi.stubEnv("NODE_ENV", "production");
    expect((await checkStudioAccess(new Request("https://example.org/api/chat")))?.status).toBe(403);
    vi.stubEnv("STUDIO_LOOPBACK", "1");
    expect((await update({ kimi: "value" })).status).toBe(403);
    expect(disk.writeFile).not.toHaveBeenCalled();
  });

  it("removes old cached keys and keeps preferences without storing new keys", () => {
    const settings = structuredClone(DEFAULT_SETTINGS);
    settings.providers.openai.apiKey = "fixture-old";
    settings.providers.openai.model = "chosen-model";
    let saved = JSON.stringify(settings);
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", {
      getItem: () => saved,
      setItem: (_key: string, value: string) => { saved = value; },
    });
    const clean = loadSettings();
    expect(clean.providers.openai.apiKey).toBe("");
    expect(clean.providers.openai.model).toBe("chosen-model");
    expect(saved).not.toContain("fixture-old");
    saveSettings(settings);
    expect(saved).not.toContain("fixture-old");
  });

  it("does not echo arbitrary provider errors", () => {
    for (const raw of ["fixture-secret", JSON.stringify({ error: { message: "fixture-secret" } })]) {
      expect(parseProviderError(raw, "openai")).not.toContain("fixture-secret");
      expect(parseGeminiImageError(raw, 500)).not.toContain("fixture-secret");
    }
  });
});
