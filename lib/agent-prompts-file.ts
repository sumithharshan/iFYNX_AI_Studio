import { readFile } from "fs/promises";
import path from "path";
import type { OrchestrationAgent } from "./agent-registry";

const AGENT_FILE_MAP: Record<string, OrchestrationAgent> = {
  planner: "planner",
  coder: "code",
  designer: "designer",
};

export function parseAgentMarkdown(content: string): string {
  return content.replace(/^---[\s\S]*?---\s*/, "").trim();
}

export async function loadAgentPromptsFromFiles(): Promise<Partial<Record<OrchestrationAgent, string>>> {
  const appDir = path.join(process.cwd(), "app");
  const prompts: Partial<Record<OrchestrationAgent, string>> = {};

  for (const [filePrefix, agent] of Object.entries(AGENT_FILE_MAP)) {
    try {
      const content = await readFile(path.join(appDir, `${filePrefix}.agent.md`), "utf-8");
      const parsed = parseAgentMarkdown(content);
      if (parsed) prompts[agent] = parsed;
    } catch {
      // file missing — skip
    }
  }

  return prompts;
}
