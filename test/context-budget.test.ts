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

  it("keeps the most recent contiguous messages that fit exactly", () => {
    const messages = [
      { role: "user" as const, content: "a" },
      { role: "assistant" as const, content: "abcdefgh" },
      { role: "user" as const, content: "test" },
    ];
    expect(trimMessagesForContext(messages, 3)).toEqual({
      messages: messages.slice(1), trimmed: 1, tokens: 3,
    });
  });

  it("includes the image placeholder in the estimate without counting the URL", () => {
    const parts = [
      { type: "text" as const, text: "read" },
      { type: "image_url" as const, image_url: { url: "https://example.org/photo.png" } },
    ];
    const messages = [{ role: "user" as const, content: parts }];
    expect(trimMessagesForContext(messages, 1)).toEqual({ messages, trimmed: 0, tokens: 3 });
  });

  it("handles a fresh conversation without dropping messages", () => {
    expect(trimMessagesForContext([])).toEqual({ messages: [], trimmed: 0, tokens: 0 });
  });
});
