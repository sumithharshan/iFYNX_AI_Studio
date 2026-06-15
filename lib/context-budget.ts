import type { ChatRequestMessage } from "./types";

export const DEFAULT_CONTEXT_TOKEN_BUDGET = 12000;

function contentText(content: ChatRequestMessage["content"]): string {
  if (typeof content === "string") return content;
  return content.map((part) => (part.type === "text" ? part.text : "[image]")).join("\n");
}

export function estimateTokens(content: ChatRequestMessage["content"] | string): number {
  const text = typeof content === "string" ? content : contentText(content);
  return Math.ceil(text.length / 4);
}

export function estimateMessagesTokens(messages: ChatRequestMessage[]): number {
  return messages.reduce((sum, message) => sum + estimateTokens(message.content), 0);
}

export function trimMessagesForContext(
  messages: ChatRequestMessage[],
  budget = DEFAULT_CONTEXT_TOKEN_BUDGET
): { messages: ChatRequestMessage[]; trimmed: number; tokens: number } {
  const tokens = estimateMessagesTokens(messages);
  if (tokens <= budget || messages.length <= 1) {
    return { messages, trimmed: 0, tokens };
  }

  const last = messages[messages.length - 1];
  const prior = messages.slice(0, -1);
  const kept: ChatRequestMessage[] = [];
  let used = estimateTokens(last.content);

  for (let i = prior.length - 1; i >= 0; i -= 1) {
    const message = prior[i];
    const cost = estimateTokens(message.content);
    if (used + cost > budget) break;
    kept.unshift(message);
    used += cost;
  }

  return {
    messages: [...kept, last],
    trimmed: prior.length - kept.length,
    tokens: used,
  };
}
