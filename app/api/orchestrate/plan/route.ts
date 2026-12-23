import { POST as chatPost } from "../../chat/route";
import { checkStudioAccess } from "../../../../lib/studio-access";
import { ProviderChatRequest } from "@/lib/types";
import { parsePlannerResponse, plannerRequestPayload } from "@/lib/orchestrator";
import type { AppSettings, UploadedContextFile, ChatRequestMessage } from "@/lib/types";

export const runtime = "nodejs";

type PlanBody = {
  settings: AppSettings;
  content: string;
  files?: UploadedContextFile[];
  messages: ChatRequestMessage[];
};

export async function POST(request: Request) {
  const denied = await checkStudioAccess(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as PlanBody;
    const payload: ProviderChatRequest = plannerRequestPayload(
      body.settings,
      body.content,
      body.files || [],
      body.messages
    );

    // Keep planning in this process so a second local server cannot receive the brief.
    const response = await chatPost(new Request(new URL("/api/chat", request.url), {
      method: "POST",
      headers: { "Content-Type": "application/json", host: request.headers.get("host") ?? new URL(request.url).host },
      signal: request.signal,
      body: JSON.stringify(payload),
    }));

    if (!response.ok) {
      return new Response(await response.text(), { status: response.status });
    }

    const data = await response.json();
    const raw = data.content || "";
    const steps = parsePlannerResponse(raw);

    if (!steps) {
      return Response.json({
        ok: false,
        error: "Planner did not return a valid JSON plan.",
      });
    }

    return Response.json({ ok: true, steps, provider: response.headers.get("x-ai-provider"), model: response.headers.get("x-ai-model") });
  } catch {
    return new Response("Planning failed.", { status: 500 });
  }
}
