"use client";

import { modelsForProvider } from "./model-registry";
import { loadSettings, selectedModel } from "./storage";
import type { ProviderId } from "./types";
import type { KnowledgeCollection, KnowledgeDocument, WorkspaceAgent } from "./workspace-types";

export function estimateTokens(text: string) {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function resolveAgentProvider(agent: WorkspaceAgent) {
  const settings = loadSettings();
  let provider: Exclude<ProviderId, "auto">;
  if (agent.provider !== "auto") provider = agent.provider;
  else if (settings.activeProvider !== "auto" && settings.providers[settings.activeProvider].enabled) provider = settings.activeProvider;
  else provider = (Object.entries(settings.providers).find(([, config]) => config.enabled)?.[0] || "openai") as Exclude<ProviderId, "auto">;
  const model = agent.model || selectedModel(settings, provider) || modelsForProvider(provider)[0]?.id || "";
  return { settings, provider, model };
}

export function knowledgeContext(agent: WorkspaceAgent, collections: KnowledgeCollection[], documents: KnowledgeDocument[]) {
  const names = new Set(agent.knowledgeIds);
  const selectedCollections = collections.filter((collection) => names.has(collection.id));
  const selectedDocuments = documents.filter((document) => names.has(document.collectionId) && document.status === "ready");
  if (!selectedDocuments.length) return "";
  return [
    "WORKSPACE KNOWLEDGE:",
    `Collections: ${selectedCollections.map((collection) => collection.name).join(", ")}`,
    ...selectedDocuments.map((document) => `\nSOURCE: ${document.name}\n${document.content.slice(0, 8000)}`),
  ].join("\n").slice(0, 24000);
}

export async function executeWorkspaceAgent(agent: WorkspaceAgent, prompt: string, context = "", signal?: AbortSignal) {
  const { settings, provider, model } = resolveAgentProvider(agent);
  const started = performance.now();
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider,
      model,
      apiKey: settings.providers[provider].apiKey,
      messages: [{ role: "user", content: prompt }],
      systemPrompt: [agent.systemPrompt, context].filter(Boolean).join("\n\n"),
      temperature: agent.temperature,
      maxTokens: settings.maxTokens,
      stream: false,
      reasoningEffort: agent.reasoningEffort,
      fallbackEnabled: settings.fallbackEnabled,
    }),
    signal,
  });
  const durationMs = Math.round(performance.now() - started);
  if (!response.ok) throw new Error(await response.text() || "Agent request failed.");
  const body = await response.json() as { content?: string };
  const content = body.content || "No response received.";
  return {
    content,
    provider: response.headers.get("x-ai-provider") || provider,
    model: response.headers.get("x-ai-model") || model,
    durationMs,
    inputTokens: estimateTokens(prompt + context),
    outputTokens: estimateTokens(content),
  };
}

function terms(value: string) {
  return Array.from(new Set(value.toLowerCase().match(/[a-z0-9]{2,}/g) || []));
}

export function searchKnowledge(query: string, documents: KnowledgeDocument[]) {
  const queryTerms = terms(query);
  if (!queryTerms.length) return documents.map((document) => ({ document, score: 0 }));
  return documents
    .filter((document) => document.status === "ready")
    .map((document) => {
      const haystack = `${document.name} ${document.tags.join(" ")} ${document.content}`.toLowerCase();
      const score = queryTerms.reduce((total, term) => total + (haystack.includes(term) ? 1 : 0), 0) / queryTerms.length;
      return { document, score };
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score);
}
