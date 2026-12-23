import { ModelInfo, ProviderId } from "./types";

export const PROVIDER_LABELS: Record<Exclude<ProviderId, "auto">, string> = {
  openai: "OpenAI",
  anthropic: "Claude",
  gemini: "Gemini",
  xai: "Grok / xAI",
  nvidia: "NVIDIA",
  deepseek: "DeepSeek",
  kimi: "Kimi",
};

export const PROVIDER_COLORS: Record<ProviderId, string> = {
  auto: "border-slate-200 bg-slate-100 text-slate-600",
  openai: "border-emerald-200 bg-emerald-50 text-emerald-700",
  anthropic: "border-orange-200 bg-orange-50 text-orange-700",
  gemini: "border-sky-200 bg-sky-50 text-sky-700",
  xai: "border-zinc-200 bg-zinc-100 text-zinc-700",
  nvidia: "border-lime-200 bg-lime-50 text-lime-700",
  deepseek: "border-indigo-200 bg-indigo-50 text-indigo-700",
  kimi: "border-cyan-200 bg-cyan-50 text-cyan-700",
};

/** Solid hex dot color per provider, used for compact indicators in pickers. */
export const PROVIDER_DOT_COLORS: Record<ProviderId, string> = {
  auto: "#64748b",
  openai: "#10b981",
  anthropic: "#ea580c",
  gemini: "#0ea5e9",
  xai: "#52525b",
  nvidia: "#84cc16",
  deepseek: "#6366f1",
  kimi: "#06b6d4",
};

export const MODELS: ModelInfo[] = [
  // --- OpenAI ---------------------------------------------------------------
  { id: "gpt-5.6-sol", label: "GPT-5.6 Sol", provider: "openai", description: "Frontier OpenAI model for complex professional work and deep reasoning.", capabilities: ["chat", "code", "vision", "long-context", "reasoning"], recommended: true },
  { id: "gpt-5.6-terra", label: "GPT-5.6 Terra", provider: "openai", description: "Balances intelligence and cost for everyday coding and chat.", capabilities: ["chat", "code", "vision", "reasoning"] },
  { id: "gpt-5.6-luna", label: "GPT-5.6 Luna", provider: "openai", description: "Optimized for fast, cost-sensitive, high-volume workloads.", capabilities: ["chat", "vision", "fast"] },
  { id: "gpt-4.1", label: "GPT-4.1", provider: "openai", description: "Strong general, coding, and multimodal model.", capabilities: ["chat", "code", "vision", "reasoning"] },
  { id: "gpt-4.1-mini", label: "GPT-4.1 Mini", provider: "openai", description: "Fast and cost-efficient OpenAI model.", capabilities: ["chat", "code", "vision", "fast"] },
  { id: "gpt-4o", label: "GPT-4o", provider: "openai", description: "Multimodal chat and vision model.", capabilities: ["chat", "vision", "fast"] },
  { id: "gpt-4o-mini", label: "GPT-4o Mini", provider: "openai", description: "Fast lightweight multimodal model.", capabilities: ["chat", "vision", "fast"] },

  // --- Anthropic / Claude -----------------------------------------------------
  { id: "claude-fable-5", label: "Claude Fable 5", provider: "anthropic", description: "For your toughest challenges — Anthropic's top-end Claude 5 model.", capabilities: ["chat", "code", "vision", "long-context", "reasoning"], recommended: true },
  { id: "claude-opus-4-8", label: "Claude Opus 4.8", provider: "anthropic", description: "For complex tasks — high-end Claude reasoning model.", capabilities: ["chat", "code", "vision", "long-context", "reasoning"] },
  { id: "claude-sonnet-5", label: "Claude Sonnet 5", provider: "anthropic", description: "Most efficient Claude 5 model for everyday tasks.", capabilities: ["chat", "code", "vision", "long-context", "reasoning"] },
  { id: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5", provider: "anthropic", description: "Fastest Claude model for quick answers.", capabilities: ["chat", "vision", "fast"] },
  { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", provider: "anthropic", description: "Excellent for writing, coding, and document-heavy tasks.", capabilities: ["chat", "code", "vision", "long-context", "reasoning"] },
  { id: "claude-haiku-4-5", label: "Claude Haiku 4.5 (undated)", provider: "anthropic", description: "Fast Claude model for daily work.", capabilities: ["chat", "vision", "fast"] },
  { id: "claude-opus-4-1", label: "Claude Opus 4.1", provider: "anthropic", description: "Previous-generation high-end Claude reasoning model.", capabilities: ["chat", "code", "vision", "long-context", "reasoning"] },

  // --- Gemini -----------------------------------------------------------------
  { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash", provider: "gemini", description: "Most intelligent Gemini model for sustained agentic and coding work, at Flash-tier cost.", capabilities: ["chat", "vision", "long-context", "reasoning"], recommended: true },
  { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro (Preview)", provider: "gemini", description: "Advanced intelligence for complex problem-solving and vibe coding.", capabilities: ["chat", "vision", "long-context", "reasoning"] },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite", provider: "gemini", description: "Google's most cost-efficient model, optimized for low latency.", capabilities: ["chat", "vision", "fast"] },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", provider: "gemini", description: "Large-context reasoning and multimodal model.", capabilities: ["chat", "vision", "long-context", "reasoning"] },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", provider: "gemini", description: "Fast multimodal model.", capabilities: ["chat", "vision", "fast"] },
  { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash", provider: "gemini", description: "Fast general Gemini model.", capabilities: ["chat", "vision", "fast"] },

  // --- xAI / Grok ---------------------------------------------------------------
  { id: "grok-4.5", label: "Grok 4.5", provider: "xai", description: "xAI's fastest, most intelligent model with configurable reasoning effort.", capabilities: ["chat", "code", "reasoning"], recommended: true },
  { id: "grok-4.3", label: "Grok 4.3", provider: "xai", description: "Frontier xAI reasoning model with a 1M-token context window.", capabilities: ["chat", "long-context", "reasoning"] },
  { id: "grok-4", label: "Grok 4", provider: "xai", description: "xAI general reasoning and chat model.", capabilities: ["chat", "reasoning"] },
  { id: "grok-4-fast", label: "Grok 4 Fast", provider: "xai", description: "Fast Grok model.", capabilities: ["chat", "fast"] },
  { id: "grok-code-fast-1", label: "Grok Code Fast", provider: "xai", description: "Coding-focused Grok model.", capabilities: ["chat", "code", "fast"] },

  // --- NVIDIA NIM (hosted open models; availability depends on your account) ---
  { id: "meta/llama-4-maverick-17b-128e-instruct", label: "Llama 4 Maverick", provider: "nvidia", description: "Meta's flagship mixture-of-experts model, hosted on NVIDIA NIM.", capabilities: ["chat", "code", "vision", "long-context", "reasoning"], recommended: true },
  { id: "meta/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout", provider: "nvidia", description: "Meta's long-context MoE model (10M tokens), hosted on NVIDIA NIM.", capabilities: ["chat", "vision", "long-context"] },
  { id: "meta/llama-3.1-8b-instruct", label: "Llama 3.1 8B", provider: "nvidia", description: "Fast, reliable NVIDIA-hosted model for general chat.", capabilities: ["chat", "fast"] },
  { id: "meta/llama-3.3-70b-instruct", label: "Llama 3.3 70B", provider: "nvidia", description: "NVIDIA hosted open model for general chat.", capabilities: ["chat"] },
  { id: "nvidia/llama-3.1-nemotron-70b-instruct", label: "Nemotron 70B", provider: "nvidia", description: "NVIDIA assistant and reasoning model.", capabilities: ["chat", "reasoning"] },
  { id: "qwen/qwen2.5-coder-32b-instruct", label: "Qwen Coder 32B", provider: "nvidia", description: "NVIDIA-hosted coding model.", capabilities: ["chat", "code"] },
  { id: "qwen/qwen3.5-397b-a17b", label: "Qwen 3.5 397B VL", provider: "nvidia", description: "NVIDIA multimodal model, if available on your account.", capabilities: ["chat", "vision", "reasoning"] },
  { id: "moonshotai/kimi-k2.6", label: "Kimi K2.6", provider: "nvidia", description: "Kimi multimodal model, if available on your NVIDIA endpoint.", capabilities: ["chat", "vision", "long-context", "reasoning"] },

  // --- DeepSeek -------------------------------------------------------------
  { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro", provider: "deepseek", description: "DeepSeek's quality-focused flagship, best for reasoning-heavy tasks.", capabilities: ["chat", "code", "long-context", "reasoning"], recommended: true },
  { id: "deepseek-v4-flash", label: "DeepSeek V4 Flash", provider: "deepseek", description: "Faster, lower-cost DeepSeek V4 model with thinking and non-thinking modes.", capabilities: ["chat", "code", "long-context", "reasoning", "fast"] },
  { id: "deepseek-chat", label: "DeepSeek V3 (legacy alias)", provider: "deepseek", description: "DeepSeek's previous general chat and coding model. Being deprecated in favor of V4 Flash.", capabilities: ["chat", "code", "long-context"] },
  { id: "deepseek-reasoner", label: "DeepSeek R1 (legacy alias)", provider: "deepseek", description: "DeepSeek's previous reasoning model. Being deprecated in favor of V4 Pro.", capabilities: ["chat", "code", "reasoning"] },

  // --- Kimi / Moonshot AI ---------------------------------------------------
  { id: "kimi-k3", label: "Kimi K3", provider: "kimi", description: "Moonshot AI's flagship multimodal reasoning model with a 1M-token context window.", capabilities: ["chat", "code", "vision", "long-context", "reasoning"], recommended: true },
  { id: "kimi-k2.7-code", label: "Kimi K2.7 Code", provider: "kimi", description: "Dedicated coding model for reliable long-context software engineering tasks.", capabilities: ["chat", "code", "long-context", "reasoning"] },
  { id: "kimi-k2.7-code-highspeed", label: "Kimi K2.7 Code High-Speed", provider: "kimi", description: "Higher-throughput K2.7 Code variant for fast agentic coding workflows.", capabilities: ["chat", "code", "long-context", "reasoning", "fast"] },
  { id: "kimi-k2.6", label: "Kimi K2.6", provider: "kimi", description: "Multimodal model for text, vision, reasoning, and agent tasks with a 256K context window.", capabilities: ["chat", "code", "vision", "long-context", "reasoning"] },
];

export function modelsForProvider(provider: Exclude<ProviderId, "auto">) {
  return MODELS.filter((model) => model.provider === provider);
}

export function modelById(provider: Exclude<ProviderId, "auto">, id: string) {
  return MODELS.find((model) => model.provider === provider && model.id === id);
}

export function supportsVision(provider: Exclude<ProviderId, "auto">, model: string) {
  return Boolean(modelById(provider, model)?.capabilities.includes("vision"));
}
