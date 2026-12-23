export type ProviderId = "auto" | "openai" | "anthropic" | "gemini" | "xai" | "nvidia" | "deepseek" | "kimi";
export type AgentType = "auto" | "planner" | "research" | "code" | "writer" | "designer";
export type ChatRole = "user" | "assistant" | "system";

export type ModelCapability = "chat" | "code" | "vision" | "long-context" | "fast" | "reasoning" | "image-gen";

/** Thinking/reasoning effort passed to reasoning-capable models (mirrors pi-ai's ThinkingLevel). */
export type ReasoningEffort = "off" | "minimal" | "low" | "medium" | "high" | "xhigh";

export type ImageAccountTier = "free" | "paid";

/** Image generation settings (Gemini API — free Flash Image vs paid Pro/Imagen). */
export type ImageGenerationSettings = {
  enabled: boolean;
  /** Declares your Google AI Studio / Gemini billing tier. Switch to "paid" after subscribing. */
  accountTier: ImageAccountTier;
  freeModel: string;
  paidModel: string;
};

export type GeneratedImageResult = {
  mimeType: string;
  dataUrl: string;
  text?: string;
};

export type ModelInfo = {
  id: string;
  label: string;
  provider: Exclude<ProviderId, "auto">;
  description: string;
  capabilities: ModelCapability[];
  recommended?: boolean;
};

export type ProviderSettings = {
  enabled: boolean;
  apiKey: string;
  serverConfigured?: boolean;
  model: string;
  customModel: string;
};

export type InstructionProfile = {
  id: string;
  name: string;
  content: string;
  active: boolean;
};

export type AppSettings = {
  providers: Record<Exclude<ProviderId, "auto">, ProviderSettings>;
  activeProvider: ProviderId;
  autoRoute: boolean;
  fallbackEnabled: boolean;
  temperature: number;
  maxTokens: number;
  streaming: boolean;
  /** Default thinking/reasoning effort for reasoning-capable models. */
  reasoningEffort: ReasoningEffort;
  systemPrompts: Record<Exclude<AgentType, "auto">, string>;
  instructionProfiles: InstructionProfile[];
  imageGeneration: ImageGenerationSettings;
};

export type UploadedContextFile = {
  id: string;
  name: string;
  type: string;
  size: number;
  text?: string;
  dataUrl?: string;
  warning?: string;
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  agent?: Exclude<AgentType, "auto">;
  provider?: Exclude<ProviderId, "auto">;
  model?: string;
  files?: UploadedContextFile[];
  stopped?: boolean;
  createdAt: string;
};

export type ChatSession = {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
};

export type ChatRequestMessage = {
  role: "user" | "assistant";
  content: string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;
};

export type ProviderChatRequest = {
  provider: Exclude<ProviderId, "auto">;
  model: string;
  apiKey?: string;
  messages: ChatRequestMessage[];
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  stream: boolean;
  /** Thinking effort for reasoning-capable models. Ignored by non-reasoning models/providers. */
  reasoningEffort?: ReasoningEffort;
  fallbackEnabled?: boolean;
  fallbackProviders?: Array<{
    provider: Exclude<ProviderId, "auto">;
    model: string;
    apiKey?: string;
    enabled: boolean;
  }>;
};
