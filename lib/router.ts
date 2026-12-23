import { AppSettings, ProviderId, UploadedContextFile } from "./types";
import { selectedModel } from "./storage";
import { providerReady, readyProviders } from "./agent-routing";

type Provider = Exclude<ProviderId, "auto">;

const PROVIDER_ORDER: Provider[] = ["nvidia", "kimi", "openai", "anthropic", "deepseek", "gemini", "xai"];

function firstReady(settings: AppSettings, order: Provider[]): Provider | null {
  for (const provider of order) {
    if (providerReady(settings, provider)) return provider;
  }
  return null;
}

export function pickProvider(settings: AppSettings, message: string, files: UploadedContextFile[]): Provider {
  const ready = readyProviders(settings);

  if (settings.activeProvider !== "auto") {
    if (providerReady(settings, settings.activeProvider)) return settings.activeProvider;
    if (ready.length) return ready[0];
  }

  if (ready.length === 1) return ready[0];

  const text = message.toLowerCase();
  const hasImage = files.some((file) => file.dataUrl?.startsWith("data:image"));
  const hasLongFile = files.some((file) => (file.text?.length || 0) > 7000);

  if (hasImage) {
    const pick = firstReady(settings, ["gemini", "kimi", "openai", "anthropic", "nvidia", "xai"]);
    if (pick) return pick;
  }

  if (/code|bug|typescript|next|react|api|component|github|git|terminal|function/.test(text)) {
    const pick = firstReady(settings, ["nvidia", "kimi", "deepseek", "openai", "anthropic", "xai", "gemini"]);
    if (pick) return pick;
  }

  if (hasLongFile || /document|pdf|analyze|review|compare|summarize/.test(text)) {
    const pick = firstReady(settings, ["kimi", "nvidia", "anthropic", "gemini", "openai", "xai"]);
    if (pick) return pick;
  }

  if (/latest|quick|fast|short/.test(text)) {
    const pick = firstReady(settings, ["xai", "nvidia", "kimi", "openai", "gemini", "anthropic"]);
    if (pick) return pick;
  }

  const defaultPick = firstReady(settings, PROVIDER_ORDER);
  if (defaultPick) return defaultPick;

  for (const provider of PROVIDER_ORDER) {
    if (settings.providers[provider]?.enabled) return provider;
  }
  return "nvidia";
}

export function fallbackProviders(settings: AppSettings, primary: Provider) {
  const order = PROVIDER_ORDER.filter((item) => item !== primary);
  return order
    .filter((provider) => providerReady(settings, provider))
    .map((provider) => ({
      provider,
      model: selectedModel(settings, provider),
      apiKey: settings.providers[provider].apiKey,
      enabled: true,
    }));
}
