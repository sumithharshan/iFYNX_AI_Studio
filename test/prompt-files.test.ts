import { basename } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { GET } from "../app/api/agent-prompts/route";
import { parseAgentMarkdown } from "../lib/agent-prompts-file";

const readFile = vi.hoisted(() => vi.fn());
vi.mock("fs/promises", () => ({ readFile }));
vi.mock("../lib/supabase/config", () => ({ isSaaSEnabled: () => false }));

afterEach(() => { vi.resetAllMocks(); });

it("removes only leading front matter and retains dividers in the prompt", () => {
  const text = "Plan first\n---\nThen review";
  expect(parseAgentMarkdown("---\nname: planner\n---\n" + text)).toBe(text);
  expect(parseAgentMarkdown("  " + text + "  ")).toBe(text);
});

it("maps coder to code and skips missing or empty prompt files", async () => {
  readFile.mockImplementation(async (file: string) => {
    switch (basename(file)) {
      case "coder.agent.md": return "---\nname: coder\n---\nWrite tests";
      case "planner.agent.md": return "  ";
      default: throw new Error("Missing file");
    }
  });
  const response = await GET(new Request("http://localhost/api/agent-prompts"));
  expect(await response.json()).toEqual({
    ok: true, prompts: { code: "Write tests" },
    files: ["planner.agent.md", "coder.agent.md", "designer.agent.md"],
  });
});

it("checks access before attempting to read any files", async () => {
  const response = await GET(new Request("https://studio.example/api/agent-prompts"));
  expect(response.status).toBe(403);
  expect(readFile).not.toHaveBeenCalled();
});
