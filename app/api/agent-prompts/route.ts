import { loadAgentPromptsFromFiles } from "@/lib/agent-prompts-file";

export const runtime = "nodejs";

export async function GET() {
  try {
    const prompts = await loadAgentPromptsFromFiles();
    return Response.json({ ok: true, prompts, files: ["planner.agent.md", "coder.agent.md", "designer.agent.md"] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load agent prompts.";
    return new Response(message, { status: 500 });
  }
}
