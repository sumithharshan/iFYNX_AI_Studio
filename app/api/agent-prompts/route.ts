import { checkStudioAccess } from "../../../lib/studio-access";
import { loadAgentPromptsFromFiles } from "@/lib/agent-prompts-file";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const denied = await checkStudioAccess(request);
  if (denied) return denied;
  try {
    const prompts = await loadAgentPromptsFromFiles();
    return Response.json({ ok: true, prompts, files: ["planner.agent.md", "coder.agent.md", "designer.agent.md"] });
  } catch {
    return new Response("Could not load agent prompts.", { status: 500 });
  }
}
