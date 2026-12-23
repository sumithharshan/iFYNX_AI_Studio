import { describe, expect, it } from "vitest";
import { estimateTokens, searchKnowledge } from "../lib/workspace-runtime";
import type { KnowledgeDocument } from "../lib/workspace-types";

const base: Omit<KnowledgeDocument, "id" | "name" | "content" | "tags"> = {
  collectionId: "collection_1",
  sourceType: "note",
  mimeType: "text/plain",
  size: 100,
  status: "ready",
  version: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("workspace runtime", () => {
  it("estimates non-zero tokens", () => {
    expect(estimateTokens("")).toBe(1);
    expect(estimateTokens("12345678")).toBe(2);
  });

  it("ranks matching knowledge and ignores archived documents", () => {
    const documents: KnowledgeDocument[] = [
      { ...base, id: "one", name: "Release guide", content: "Deployment validation and rollback procedure", tags: ["release"] },
      { ...base, id: "two", name: "Brand guide", content: "Typography and visual identity", tags: ["design"] },
      { ...base, id: "three", name: "Old release", content: "Deployment notes", tags: [], status: "archived" },
    ];
    const results = searchKnowledge("deployment rollback", documents);
    expect(results.map((result) => result.document.id)).toEqual(["one"]);
    expect(results[0].score).toBe(1);
  });
});
