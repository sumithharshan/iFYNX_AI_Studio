import { AppSettings, ProviderId } from "./types";
import { MODELS, PROVIDER_LABELS } from "./model-registry";
import { selectedModel } from "./storage";
import { providerReady } from "./agent-routing";

type Provider = Exclude<ProviderId, "auto">;

const PROVIDERS: Provider[] = ["openai", "anthropic", "gemini", "xai", "nvidia", "deepseek", "kimi"];

/** One selectable entry in the chat model dropdown. */
export type ChatModelOption = {
  id: ProviderId;
  label: string;
  detail: string;
  provider?: Provider;
  model?: string;
  /** Enabled in Settings but missing an API key — shown disabled in the picker. */
  disabled?: boolean;
};

function modelLabel(provider: Provider, modelId: string): string {
  const registry = MODELS.find((item) => item.provider === provider && item.id === modelId);
  return registry?.label || modelId;
}

/**
 * Build chat model options from Settings: Auto Router plus each provider that is
 * enabled in Settings. Providers without a key are listed but marked disabled.
 */
export function chatModelOptions(settings: AppSettings): ChatModelOption[] {
  const options: ChatModelOption[] = [
    { id: "auto", label: "Auto Router", detail: "Pick best enabled provider per message" },
  ];

  for (const provider of PROVIDERS) {
    const config = settings.providers[provider];
    if (!config.enabled) continue;

    const modelId = selectedModel(settings, provider);
    const ready = providerReady(settings, provider);
    const label = PROVIDER_LABELS[provider];
    const modelName = modelId ? modelLabel(provider, modelId) : "No model selected";

    options.push({
      id: provider,
      label: `${label} · ${modelName}`,
      detail: ready ? `${label} — ${modelId}` : `${label} — add API key in Settings`,
      provider,
      model: modelId,
      disabled: !ready,
    });
  }

  return options;
}

/** True when the choice can be used for a chat request right now. */
export function isChatModelUsable(settings: AppSettings, choice: ProviderId): boolean {
  if (choice === "auto") return true;
  return providerReady(settings, choice);
}

/**
 * If the stored choice is no longer valid (disabled or key removed), fall back to
 * Auto Router so the chat UI never points at an unusable provider.
 */
export function normalizeChatModelChoice(settings: AppSettings, choice: ProviderId): ProviderId {
  if (choice === "auto") return "auto";
  const config = settings.providers[choice];
  if (!config?.enabled || !isChatModelUsable(settings, choice)) return "auto";
  return choice;
}
