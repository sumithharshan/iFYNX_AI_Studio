import { AppSettings, ProviderId, UploadedContextFile } from "./types";
import { selectedModel } from "./storage";
import { OrchestrationAgent, ROLE_MODEL_BY_PROVIDER, ROLE_PROVIDER_ORDER, NVIDIA_ROLE_MODELS } from "./agent-registry";

type Provider = Exclude<ProviderId, "auto">;

export function providerReady(settings: AppSettings, provider: Provider): boolean {
  const item = settings.providers[provider];
  return Boolean(item?.enabled && (item.serverConfigured || item.apiKey?.trim()));
}

export function readyProviders(settings: AppSettings): Provider[] {
  return (Object.keys(settings.providers) as Provider[]).filter((provider) => providerReady(settings, provider));
}

export function pickProviderForAgent(
  settings: AppSettings,
  agent: OrchestrationAgent,
  files: UploadedContextFile[] = []
): Provider {
  const ready = readyProviders(settings);

  if (settings.activeProvider !== "auto") {
    if (providerReady(settings, settings.activeProvider)) return settings.activeProvider;
    if (ready.length) return ready.includes(settings.activeProvider) ? settings.activeProvider : ready[0];
  }

  if (!ready.length) {
    for (const provider of ROLE_PROVIDER_ORDER[agent]) {
      if (settings.providers[provider]?.enabled) return provider;
    }
    return "nvidia";
  }

  if (ready.length === 1) return ready[0];

  const hasImage = files.some((file) => file.dataUrl?.startsWith("data:image"));
  const order = ROLE_PROVIDER_ORDER[agent];

  if (agent === "designer" && hasImage) {
    if (ready.includes("gemini")) return "gemini";
    if (ready.includes("kimi")) return "kimi";
  }

  for (const provider of order) {
    if (ready.includes(provider)) return provider;
  }

  return ready[0];
}

export function modelForAgentRole(settings: AppSettings, provider: Provider, agent: OrchestrationAgent): string {
  const configured = selectedModel(settings, provider);
  if (configured) return configured;
  return ROLE_MODEL_BY_PROVIDER[provider]?.[agent] || NVIDIA_ROLE_MODELS.research;
}

export function fallbackProvidersForAgent(settings: AppSettings, primary: Provider, agent: OrchestrationAgent) {
  const order = ROLE_PROVIDER_ORDER[agent].filter((item) => item !== primary);
  return order
    .filter((provider) => providerReady(settings, provider))
    .map((provider) => ({
      provider,
      model: modelForAgentRole(settings, provider, agent),
      apiKey: settings.providers[provider].apiKey,
      enabled: true,
    }));
}
