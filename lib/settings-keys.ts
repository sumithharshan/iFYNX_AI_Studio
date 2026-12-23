import type { AppSettings, ProviderId } from "./types";

type KeyStatus = {
  status: Partial<Record<Exclude<ProviderId, "auto">, boolean>>;
  writable: boolean;
};

export async function readKeyStatus(): Promise<KeyStatus> {
  const response = await fetch("/api/keys", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not check provider configuration.");
  return response.json();
}

export function withKeyStatus(settings: AppSettings, data: KeyStatus): AppSettings {
  // Refresh connection flags without overwriting a replacement key the user is still typing.
  const providers = { ...settings.providers };
  for (const id of Object.keys(providers) as (keyof typeof providers)[]) {
    providers[id] = { ...providers[id], serverConfigured: data.status[id] === true };
  }
  return { ...settings, providers };
}

export async function hydrateSettingsWithServerKeys(settings: AppSettings): Promise<AppSettings> {
  return withKeyStatus(settings, await readKeyStatus().catch(() => ({ status: {}, writable: false })));
}
