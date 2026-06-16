import { AppSettings, ProviderId } from "./types";
import { saveSettings } from "./storage";

type Provider = Exclude<ProviderId, "auto">;

const PROVIDERS: Provider[] = ["openai", "anthropic", "gemini", "xai", "nvidia", "deepseek"];

export async function hydrateSettingsWithServerKeys(
  settings: AppSettings,
  options?: { persist?: boolean }
): Promise<AppSettings> {
  const persist = options?.persist !== false;
  try {
    const response = await fetch("/api/keys", { cache: "no-store" });
    if (!response.ok) return settings;
    const data = (await response.json()) as { keys?: Partial<Record<Provider, string>> };
    const keys = data.keys || {};
    let changed = false;
    const providers = { ...settings.providers };

    for (const provider of PROVIDERS) {
      const serverKey = keys[provider]?.trim();
      if (!serverKey) continue;
      if (providers[provider].apiKey?.trim() !== serverKey) {
        providers[provider] = { ...providers[provider], apiKey: serverKey };
        changed = true;
      }
    }

    if (!changed) return settings;
    const merged = { ...settings, providers };
    if (persist) saveSettings(merged);
    return merged;
  } catch {
    return settings;
  }
}
