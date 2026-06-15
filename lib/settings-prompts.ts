import { AppSettings } from "./types";
import { DEFAULT_AGENT_PROMPTS } from "./agent-registry";
import { saveSettings } from "./storage";

type AgentKey = keyof AppSettings["systemPrompts"];

export async function hydrateSettingsWithAgentPrompts(
  settings: AppSettings,
  options?: { persist?: boolean; force?: boolean }
): Promise<AppSettings> {
  const persist = options?.persist !== false;
  const force = options?.force === true;

  try {
    const response = await fetch("/api/agent-prompts", { cache: "no-store" });
    if (!response.ok) return settings;
    const data = (await response.json()) as { prompts?: Partial<Record<AgentKey, string>> };
    const prompts = data.prompts || {};
    let changed = false;
    const systemPrompts = { ...settings.systemPrompts };

    for (const [agent, filePrompt] of Object.entries(prompts) as [AgentKey, string][]) {
      if (!filePrompt?.trim()) continue;
      const current = systemPrompts[agent];
      const isDefault = current === DEFAULT_AGENT_PROMPTS[agent as keyof typeof DEFAULT_AGENT_PROMPTS];
      if (force || isDefault || !current?.trim()) {
        if (current !== filePrompt) {
          systemPrompts[agent] = filePrompt;
          changed = true;
        }
      }
    }

    if (!changed) return settings;
    const merged = { ...settings, systemPrompts };
    if (persist) saveSettings(merged);
    return merged;
  } catch {
    return settings;
  }
}
