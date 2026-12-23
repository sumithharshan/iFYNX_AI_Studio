import { checkStudioAccess } from "../../../lib/studio-access";
import { ProviderChatRequest } from "@/lib/types";
import { isProvider, getResolvedApiKey } from "@/lib/server-api-keys";
import { parseProviderError } from "@/lib/provider-errors";
import { callProviderViaPiAI } from "@/lib/pi-ai-adapter";

export const runtime = "nodejs";

// Engine selector: "pi" (default) routes through @earendil-works/pi-ai; "native"
// keeps the legacy hand-rolled fetch path below. Set AI_ENGINE=native to revert
// instantly without code changes.
const USE_PI_AI = (process.env.AI_ENGINE || "pi").toLowerCase() !== "native";

type Provider = ProviderChatRequest["provider"];
type Result = { ok: true; response: Response; provider: Provider; model: string } | { ok: false; error: string; status: number };

async function resolveKey(provider: Provider, passed?: string) {
  return getResolvedApiKey(provider, passed);
}

function textFromContent(content: ProviderChatRequest["messages"][number]["content"]) {
  if (typeof content === "string") return content;
  return content.map((part) => part.type === "text" ? part.text : "[Image attached]").join("\n");
}

function imageParts(content: ProviderChatRequest["messages"][number]["content"]) {
  if (typeof content === "string") return [];
  return content.filter((part) => part.type === "image_url") as Array<{ type: "image_url"; image_url: { url: string } }>;
}

function dataUrlToBase64(dataUrl: string) {
  const match = dataUrl.match(/^data:(.*?);base64,(.*)$/);
  return { mediaType: match?.[1] || "image/png", base64: match?.[2] || dataUrl };
}

function errorResponse(message: string, status = 500) {
  return new Response(message, { status });
}

function parseOpenAISSE(raw: string) {
  const lines = raw.split("\n").filter((line) => line.startsWith("data: "));
  let output = "";
  for (const line of lines) {
    const data = line.replace(/^data: /, "").trim();
    if (!data || data === "[DONE]") continue;
    try { output += JSON.parse(data).choices?.[0]?.delta?.content || ""; } catch {}
  }
  return output;
}

function parseClaudeSSE(raw: string) {
  const lines = raw.split("\n").filter((line) => line.startsWith("data: "));
  let output = "";
  for (const line of lines) {
    const data = line.replace(/^data: /, "").trim();
    if (!data) continue;
    try {
      const json = JSON.parse(data);
      output += json.delta?.text || "";
    } catch {}
  }
  return output;
}

function parseGeminiSSE(raw: string) {
  const lines = raw.split("\n").filter((line) => line.startsWith("data: "));
  let output = "";
  for (const line of lines) {
    const data = line.replace(/^data: /, "").trim();
    if (!data) continue;
    try {
      const json = JSON.parse(data);
      output += json.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "";
    } catch {}
  }
  return output;
}

function textStreamFromSSE(upstream: Response, parser: (raw: string) => string) {
  if (!upstream.body) return errorResponse("No stream received from provider.", 500);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.body.getReader();
  const readable = new ReadableStream({
    async start(controller) {
      let carry = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          carry += decoder.decode(value, { stream: true });
          const parts = carry.split("\n\n");
          carry = parts.pop() || "";
          for (const part of parts) {
            const text = parser(part);
            if (text) controller.enqueue(encoder.encode(text));
          }
        }
        const finalText = parser(carry);
        if (finalText) controller.enqueue(encoder.encode(finalText));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(readable, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" } });
}

async function callOpenAICompatible(req: ProviderChatRequest, baseUrl: string, key: string, parser = parseOpenAISSE) {
  const body: Record<string, unknown> = {
    model: req.model,
    messages: [{ role: "system", content: req.systemPrompt }, ...req.messages],
    max_tokens: req.maxTokens,
    stream: req.stream,
  };

  if (req.provider === "kimi") {
    // Moonshot fixes temperature for current Kimi models, so omit it. K3 uses
    // reasoning_effort; K2.6 uses the separate thinking switch.
    if (req.model === "kimi-k3") {
      body.reasoning_effort = req.reasoningEffort === "xhigh"
        ? "max"
        : req.reasoningEffort === "medium" || req.reasoningEffort === "high"
          ? "high"
          : "low";
    } else if (req.model === "kimi-k2.6") {
      body.thinking = { type: req.reasoningEffort === "off" ? "disabled" : "enabled" };
    }
  } else {
    body.temperature = req.temperature;
  }

  const upstream = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  if (!upstream.ok) {
    const raw = await upstream.text();
    return { ok: false as const, error: parseProviderError(raw, req.provider), status: upstream.status };
  }
  if (req.stream) return { ok: true as const, response: textStreamFromSSE(upstream, parser), provider: req.provider, model: req.model };
  const data = await upstream.json();
  return { ok: true as const, response: Response.json({ content: data.choices?.[0]?.message?.content || "" }), provider: req.provider, model: req.model };
}

async function callAnthropic(req: ProviderChatRequest, key: string) {
  const messages = req.messages.map((message) => {
    const blocks: Array<{ type: 'text'; text: string } | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }> = [];
    const text = textFromContent(message.content);
    if (text) blocks.push({ type: "text", text });
    for (const image of imageParts(message.content)) {
      const { mediaType, base64 } = dataUrlToBase64(image.image_url.url);
      blocks.push({ type: "image", source: { type: "base64", media_type: mediaType, data: base64 } });
    }
    return { role: message.role === "assistant" ? "assistant" : "user", content: blocks };
  });

  const upstream = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: req.model, max_tokens: req.maxTokens, temperature: req.temperature, system: req.systemPrompt, messages, stream: req.stream }),
  });
  if (!upstream.ok) {
    const raw = await upstream.text();
    return { ok: false as const, error: parseProviderError(raw, req.provider), status: upstream.status };
  }
  if (req.stream) return { ok: true as const, response: textStreamFromSSE(upstream, parseClaudeSSE), provider: req.provider, model: req.model };
  const data = await upstream.json();
  return { ok: true as const, response: Response.json({ content: data.content?.map((p: { text?: string }) => p.text || "").join("") || "" }), provider: req.provider, model: req.model };
}

async function callGemini(req: ProviderChatRequest, key: string) {
  const contents = req.messages.map((message) => {
    const parts: Array<{ text: string } | { inline_data: { mime_type: string; data: string } }> = [];
    const text = textFromContent(message.content);
    if (text) parts.push({ text });
    for (const image of imageParts(message.content)) {
      const { mediaType, base64 } = dataUrlToBase64(image.image_url.url);
      parts.push({ inline_data: { mime_type: mediaType, data: base64 } });
    }
    return { role: message.role === "assistant" ? "model" : "user", parts };
  });
  const endpoint = req.stream
    ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.model)}:streamGenerateContent?alt=sse`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.model)}:generateContent`;
  const upstream = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: req.systemPrompt }] },
      contents,
      generationConfig: { temperature: req.temperature, maxOutputTokens: req.maxTokens },
    }),
  });
  if (!upstream.ok) {
    const raw = await upstream.text();
    return { ok: false as const, error: parseProviderError(raw, req.provider), status: upstream.status };
  }
  if (req.stream) return { ok: true as const, response: textStreamFromSSE(upstream, parseGeminiSSE), provider: req.provider, model: req.model };
  const data = await upstream.json();
  const content = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "";
  return { ok: true as const, response: Response.json({ content }), provider: req.provider, model: req.model };
}

async function callProvider(req: ProviderChatRequest, signal?: AbortSignal): Promise<Result> {
  const key = await resolveKey(req.provider, req.apiKey);
  if (!key) return { ok: false, error: `Missing ${req.provider} API key. Add it in Settings, api-keys.local.md, or .env.local.`, status: 400 };
  if (!req.model) return { ok: false, error: `Missing model for ${req.provider}.`, status: 400 };

  // Preferred path: unified pi-ai engine (always with the explicitly resolved key).
  if (USE_PI_AI) return callProviderViaPiAI({ ...req, apiKey: key }, signal);

  // Legacy native path (AI_ENGINE=native).
  if (req.provider === "openai") return callOpenAICompatible(req, "https://api.openai.com/v1", key);
  if (req.provider === "xai") return callOpenAICompatible(req, "https://api.x.ai/v1", key);
  if (req.provider === "nvidia") return callOpenAICompatible(req, process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1", key);
  if (req.provider === "deepseek") return callOpenAICompatible(req, "https://api.deepseek.com/v1", key);
  if (req.provider === "kimi") return callOpenAICompatible(req, "https://api.moonshot.ai/v1", key);
  if (req.provider === "anthropic") return callAnthropic(req, key);
  return callGemini(req, key);
}

async function attemptWithFallback(body: ProviderChatRequest, signal?: AbortSignal) {
  const primary = await callProvider(body, signal);
  if (primary.ok || !body.fallbackEnabled) return primary;

  // Fall back only to providers listed by the client; resolve keys from file/env when the browser key is empty.
  const fallbacks = (body.fallbackProviders || []).filter(
    (item) => item.enabled && item.model && item.provider !== body.provider
  );
  for (const item of fallbacks) {
    const apiKey = await resolveKey(item.provider, item.apiKey);
    if (!apiKey) continue;
    const result = await callProvider({ ...body, provider: item.provider, model: item.model, apiKey, stream: body.stream }, signal);
    if (result.ok) return result;
  }
  return primary;
}

function withProviderHeaders(response: Response, provider: Provider, model: string) {
  const headers = new Headers(response.headers);
  headers.set("x-ai-provider", provider);
  headers.set("x-ai-model", model);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function POST(request: Request) {
  const denied = await checkStudioAccess(request);
  if (denied) return denied;
  try {
    const body = await request.json() as ProviderChatRequest;
    if (!isProvider(body?.provider) || typeof body.model !== "string" || !Array.isArray(body.messages)) {
      return errorResponse("Invalid chat request.", 400);
    }
    // Pass the request signal so client aborts cancel the upstream call promptly.
    const result = await attemptWithFallback(body, request.signal);
    if (!result.ok) return errorResponse(result.error || "Provider request failed.", result.status);
    return withProviderHeaders(result.response, result.provider, result.model);
  } catch {
    return new Response("Chat request failed.", { status: 500 });
  }
}
