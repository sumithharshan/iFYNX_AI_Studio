import { describe, it, expect } from "vitest";
import { trimMessagesForContext, estimateMessagesTokens } from "../lib/context-budget";

describe("context-budget", () => {
  it("keeps the latest user message when trimming", () => {
    const messages = [
      { role: "user" as const, content: "a".repeat(4000) },
      { role: "assistant" as const, content: "b".repeat(4000) },
      { role: "user" as const, content: "latest question" },
    ];
    const { messages: trimmed, trimmed: dropped } = trimMessagesForContext(messages, 500);
    expect(trimmed[trimmed.length - 1].content).toBe("latest question");
    expect(dropped).toBeGreaterThan(0);
    expect(estimateMessagesTokens(trimmed)).toBeLessThanOrEqual(500);
  });
});
