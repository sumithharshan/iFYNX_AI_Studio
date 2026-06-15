import { ProviderId } from "./types";

type Provider = Exclude<ProviderId, "auto">;

const STORAGE_KEY = "unified-ai-studio-model-availability-v1";

export type ModelAvailability = Partial<Record<Provider, string[]>>;

export function loadModelAvailability(): ModelAvailability {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as ModelAvailability;
  } catch {
    return {};
  }
}

export function saveModelAvailability(data: ModelAvailability) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function isModelAvailable(provider: Provider, modelId: string, availability = loadModelAvailability()): boolean | null {
  const list = availability[provider];
  if (!list?.length) return null;
  return list.includes(modelId);
}
