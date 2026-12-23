import { checkStudioAccess } from "../../../lib/studio-access";
import { ProviderChatRequest } from "@/lib/types";
import { POST as chatPost } from "../chat/route";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const denied = await checkStudioAccess(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const payload: ProviderChatRequest = {
      provider: body.provider,
      model: body.model,
      apiKey: body.apiKey,
      messages: [{ role: "user", content: "Reply with OK only." }],
      systemPrompt: "You are a connection test assistant. Reply with OK only.",
      temperature: 0,
      maxTokens: 20,
      stream: false,
    };
    // Invoke the chat route directly instead of making a loopback HTTP request.
    // On Windows, `localhost` can resolve to a different listener than 127.0.0.1
    // when another dev server owns the same port on IPv6 (for example Nuxt),
    // which previously sent this test to the wrong project's /api/chat route.
    const chatRequest = new Request(new URL("/api/chat", request.url), {
      method: "POST",
      headers: { "Content-Type": "application/json", host: request.headers.get("host") ?? new URL(request.url).host },
      body: JSON.stringify(payload),
      signal: request.signal,
    });
    const response = await chatPost(chatRequest);
    if (!response.ok) return new Response(await response.text(), { status: response.status });
    return Response.json({ ok: true });
  } catch {
    return new Response("Connection test failed.", { status: 500 });
  }
}
