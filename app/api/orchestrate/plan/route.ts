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
  try {
    const body = (await request.json()) as PlanBody;
    const origin = new URL(request.url).origin;
    const payload: ProviderChatRequest = plannerRequestPayload(
      body.settings,
      body.content,
      body.files || [],
      body.messages
    );

    const response = await fetch(`${origin}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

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
        raw,
      });
    }

    return Response.json({ ok: true, steps, provider: response.headers.get("x-ai-provider"), model: response.headers.get("x-ai-model") });
  } catch (error) {
    return new Response(error instanceof Error ? error.message : "Planning failed.", { status: 500 });
  }
}
