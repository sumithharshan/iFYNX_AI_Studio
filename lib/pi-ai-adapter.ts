import {
  stream as piStream,
  complete as piComplete,
  type Api,
  type AssistantMessage,
  type Context,
  type ImageContent,
  type Message,
  type Model,
  type ProviderStreamOptions,
  type TextContent,
  type Usage,
} from "@earendil-works/pi-ai";
import { ProviderChatRequest } from "./types";
import { parseProviderError } from "./provider-errors";
import { modelById } from "./model-registry";

/**
 * Adapter that maps this app's `ProviderChatRequest` onto the `@earendil-works/pi-ai`
 * unified LLM API and returns a `Response` shaped exactly like the legacy native
 * provider code in `app/api/chat/route.ts`. This keeps the client/route contract
 * unchanged (plain-text stream for streaming, `{ content }` JSON otherwise) so the
 * UI, orchestration, fallback chain, and response headers all keep working.
 */

type Provider = ProviderChatRequest["provider"];

/** Mirrors the `Result` union used by the route so fallback logic stays identical. */
export type AdapterResult =
  | { ok: true; response: Response; provider: Provider; model: string }
  | { ok: false; error: string; status: number };

/** pi-ai `api` implementation used per provider (drives request formatting + dispatch). */
const PROVIDER_API: Record<Provider, Api> = {
  openai: "openai-completions",
  xai: "openai-completions",
  nvidia: "openai-completions",
  deepseek: "openai-completions",
  kimi: "openai-completions",
  anthropic: "anthropic-messages",
  gemini: "google-generative-ai",
};

/** pi-ai provider label (only `gemini` differs from our internal id). */
const PROVIDER_LABEL: Record<Provider, string> = {
  openai: "openai",
  xai: "xai",
  nvidia: "nvidia",
  deepseek: "deepseek",
  kimi: "moonshotai",
  anthropic: "anthropic",
  gemini: "google",
};

/** Default upstream base URLs (NVIDIA is overridable via env to match the native path). */
function baseUrlFor(provider: Provider): string {
  switch (provider) {
    case "openai":
      return "https://api.openai.com/v1";
    case "xai":
      return "https://api.x.ai/v1";
    case "nvidia":
      return process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1";
    case "deepseek":
      return "https://api.deepseek.com/v1";
    case "kimi":
      return "https://api.moonshot.ai/v1";
    case "anthropic":
      return "https://api.anthropic.com";
    case "gemini":
      return "https://generativelanguage.googleapis.com/v1beta";
  }
}

/** Providers/models we treat as vision-capable when forwarding image content. */
const VISION_PROVIDERS: ReadonlySet<Provider> = new Set(["openai", "anthropic", "gemini", "nvidia", "kimi"]);

/** Zero-filled usage block for replayed history messages (no cost accounting needed). */
const ZERO_USAGE: Usage = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

/**
 * Custom `Model` objects are built per request and cached. We deliberately avoid
 * pi-ai's `getModel` catalog because this app allows arbitrary model ids (e.g.
 * account-specific NVIDIA NIM models) that are not in the catalog and would throw.
 * Building the model ourselves keeps routing deterministic and identical to today.
 */
const modelCache = new Map<string, Model<Api>>();

function buildModel(provider: Provider, modelId: string): Model<Api> {
  const baseUrl = baseUrlFor(provider);
  const cacheKey = `${provider}::${modelId}::${baseUrl}`;
  const cached = modelCache.get(cacheKey);
  if (cached) return cached;

  const input: ("text" | "image")[] = VISION_PROVIDERS.has(provider) ? ["text", "image"] : ["text"];

  // Only mark a model as reasoning-capable when our registry says so. Custom/unknown
  // model ids (e.g. account-specific NVIDIA NIM models) default to false, which keeps
  // payloads simple and avoids 400s on servers that don't support reasoning fields.
  const isReasoningModel = Boolean(modelById(provider, modelId)?.capabilities.includes("reasoning"));

  const model: Model<Api> = {
    id: modelId,
    name: modelId,
    api: PROVIDER_API[provider],
    provider: PROVIDER_LABEL[provider],
    baseUrl,
    reasoning: isReasoningModel,
    input,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128000,
    // Upper bound for the model; the per-request cap is sent via options.maxTokens.
    maxTokens: 32768,
  };

  // NVIDIA NIM is not a URL pi-ai auto-detects, so pin OpenAI-compat quirks that
  // otherwise cause 400s on Nemotron/other NIM models.
  if (provider === "nvidia") {
    (model as Model<"openai-completions">).compat = {
      supportsDeveloperRole: false,
      supportsReasoningEffort: false,
    };
  }

  // Kimi uses Moonshot's OpenAI-compatible endpoint, but its current models have
  // stricter parameter rules than OpenAI. K3 supports low/high/max reasoning,
  // while K2.6/K2.7 use Moonshot's `thinking` field and reject reasoning_effort.
  if (provider === "kimi") {
    const kimiModel = model as Model<"openai-completions">;
    kimiModel.compat = {
      supportsStore: false,
      supportsDeveloperRole: false,
      supportsStrictMode: false,
      maxTokensField: "max_tokens",
      ...(modelId === "kimi-k3"
        ? { supportsReasoningEffort: true }
        : { supportsReasoningEffort: false, thinkingFormat: "deepseek" as const }),
    };
    if (modelId === "kimi-k3") {
      kimiModel.thinkingLevelMap = {
        off: null,
        minimal: "low",
        low: "low",
        medium: "high",
        high: "high",
        xhigh: "max",
      };
    }
  }

  modelCache.set(cacheKey, model);
  return model;
}

/** Convert a data URL into the base64 + mime pair pi-ai expects for image content. */
function dataUrlToImage(dataUrl: string): ImageContent | null {
  const match = dataUrl.match(/^data:(.*?);base64,(.*)$/);
  if (!match) return null;
  return { type: "image", data: match[2], mimeType: match[1] || "image/png" };
}

/** Flatten our string|parts message content into plain text (used for assistant history). */
function textFromContent(content: ProviderChatRequest["messages"][number]["content"]): string {
  if (typeof content === "string") return content;
  return content
    .map((part) => (part.type === "text" ? part.text : ""))
    .filter(Boolean)
    .join("\n");
}

/** Build a user message, forwarding any data-URL images as image content blocks. */
function toUserMessage(content: ProviderChatRequest["messages"][number]["content"], allowImages: boolean): Message {
  if (typeof content === "string") {
    return { role: "user", content, timestamp: Date.now() };
  }
  const blocks: (TextContent | ImageContent)[] = [];
  for (const part of content) {
    if (part.type === "text") {
      if (part.text) blocks.push({ type: "text", text: part.text });
    } else if (allowImages) {
      const image = dataUrlToImage(part.image_url.url);
      if (image) blocks.push(image);
    }
  }
  // Fall back to a single empty text block so the provider always gets valid content.
  if (!blocks.length) blocks.push({ type: "text", text: "" });
  return { role: "user", content: blocks, timestamp: Date.now() };
}

/** Build a minimal valid assistant history message (text-only) for context replay. */
function toAssistantMessage(
  content: ProviderChatRequest["messages"][number]["content"],
  provider: Provider,
  modelId: string
): AssistantMessage {
  return {
    role: "assistant",
    content: [{ type: "text", text: textFromContent(content) }],
    api: PROVIDER_API[provider],
    provider: PROVIDER_LABEL[provider],
    model: modelId,
    usage: ZERO_USAGE,
    stopReason: "stop",
    timestamp: Date.now(),
  };
}

/** Map the request into a pi-ai `Context` (system prompt + message history). */
function buildContext(req: ProviderChatRequest): Context {
  const allowImages = VISION_PROVIDERS.has(req.provider);
  const messages: Message[] = req.messages.map((message) =>
    message.role === "assistant"
      ? toAssistantMessage(message.content, req.provider, req.model)
      : toUserMessage(message.content, allowImages)
  );
  return {
    systemPrompt: req.systemPrompt || undefined,
    messages,
  };
}

/** Extract the visible text from a finished assistant message (ignores thinking blocks). */
function textFromAssistant(message: AssistantMessage): string {
  return message.content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("");
}

/** Plain-text streaming `Response` that forwards only `text_delta` chunks (no buffering). */
function streamingResponse(
  iterator: AsyncIterator<{ type: string; delta?: string }>,
  firstDelta: string
): Response {
  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        if (firstDelta) controller.enqueue(encoder.encode(firstDelta));
        while (true) {
          const { value, done } = await iterator.next();
          if (done) break;
          // Only surface assistant text; thinking/tool events are intentionally dropped.
          if (value.type === "text_delta" && value.delta) {
            controller.enqueue(encoder.encode(value.delta));
          }
        }
      } catch {
        // Upstream/abort errors after streaming started: end the stream gracefully.
      } finally {
        controller.close();
      }
    },
  });
  return new Response(readable, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" },
  });
}

/**
 * Run a single provider request through pi-ai.
 *
 * For streaming we "peek" the event stream until the first text arrives. If the
 * request fails before any text (bad key, unavailable model, etc.) we return
 * `{ ok: false }` so the route's fallback chain can try the next provider — this
 * preserves existing fallback behavior. Once text starts flowing we hand back a
 * plain-text stream identical to the native implementation.
 */
export async function callProviderViaPiAI(req: ProviderChatRequest, signal?: AbortSignal): Promise<AdapterResult> {
  if (!req.model) return { ok: false, error: `Missing model for ${req.provider}.`, status: 400 };

  const model = buildModel(req.provider, req.model);
  const context = buildContext(req);

  // Capture the upstream HTTP status so failures map to a meaningful status code.
  let httpStatus = 0;
  const kimiReasoning = req.provider === "kimi"
    ? req.model === "kimi-k3"
      ? req.reasoningEffort === "off" ? "minimal" : req.reasoningEffort
      : req.model === "kimi-k2.6"
        ? req.reasoningEffort
        : undefined
    : undefined;
  const options: ProviderStreamOptions = {
    apiKey: req.apiKey,
    // Current Kimi models fix temperature server-side and reject other values.
    temperature: req.provider === "kimi" ? undefined : req.temperature,
    maxTokens: req.maxTokens,
    // Only forward a reasoning level to models we've marked reasoning-capable; pi-ai
    // ignores/ clamps this for non-reasoning models, but skip it entirely to avoid
    // relying on that for providers that might reject unknown fields.
    reasoning: model.reasoning
      ? req.provider === "kimi"
        ? kimiReasoning
        : req.reasoningEffort && req.reasoningEffort !== "off" ? req.reasoningEffort : undefined
      : undefined,
    signal,
    onResponse: (response) => {
      httpStatus = response.status;
    },
  };

  try {
    if (!req.stream) {
      const message = await piComplete(model, context, options);
      if (message.stopReason === "error" || message.stopReason === "aborted") {
        return {
          ok: false,
          error: parseProviderError(message.errorMessage || "", req.provider),
          status: httpStatus || 502,
        };
      }
      return {
        ok: true,
        response: Response.json({ content: textFromAssistant(message) }),
        provider: req.provider,
        model: req.model,
      };
    }

    const events = piStream(model, context, options);
    const iterator = events[Symbol.asyncIterator]();

    // Peek until the first text delta (success) or a terminal error (failure).
    while (true) {
      const { value: event, done } = await iterator.next();
      if (done) {
        // Stream ended without text: resolve the final message for an error/empty result.
        const message = await events.result();
        if (message.stopReason === "error" || message.stopReason === "aborted") {
          return {
            ok: false,
            error: parseProviderError(message.errorMessage || "", req.provider),
            status: httpStatus || 502,
          };
        }
        return streamingResponseFromText(textFromAssistant(message), req.provider, req.model);
      }
      if (event.type === "error") {
        return {
          ok: false,
          error: parseProviderError(event.error.errorMessage || "", req.provider),
          status: httpStatus || 502,
        };
      }
      if (event.type === "text_delta" && event.delta) {
        return {
          ok: true,
          response: streamingResponse(iterator, event.delta),
          provider: req.provider,
          model: req.model,
        };
      }
      // Ignore start/thinking/tool events while peeking.
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Provider request failed.";
    return { ok: false, error: parseProviderError(message, req.provider), status: httpStatus || 500 };
  }
}

/** Wrap already-complete text as a one-shot plain-text stream (edge case: no deltas seen). */
function streamingResponseFromText(text: string, provider: Provider, model: string): AdapterResult {
  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      if (text) controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });
  return {
    ok: true,
    response: new Response(readable, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" },
    }),
    provider,
    model,
  };
}
