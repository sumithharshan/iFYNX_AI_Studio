import { ProviderId } from "./types";

export type OrchestrationAgent = "planner" | "research" | "code" | "writer" | "designer";

type Provider = Exclude<ProviderId, "auto">;

export const ORCHESTRATION_AGENTS: OrchestrationAgent[] = ["planner", "research", "code", "writer", "designer"];

export function isOrchestrationAgent(value: string): value is OrchestrationAgent {
  return ORCHESTRATION_AGENTS.includes(value as OrchestrationAgent);
}

/** Default NVIDIA NIM model per agent role */
export const NVIDIA_ROLE_MODELS: Record<OrchestrationAgent, string> = {
  planner: "meta/llama-3.1-8b-instruct",
  research: "meta/llama-3.1-8b-instruct",
  code: "qwen/qwen2.5-coder-32b-instruct",
  writer: "meta/llama-3.3-70b-instruct",
  designer: "qwen/qwen3.5-397b-a17b",
};

/** Provider preference per role — first configured provider wins */
export const ROLE_PROVIDER_ORDER: Record<OrchestrationAgent, Provider[]> = {
  planner: ["nvidia", "kimi", "anthropic", "openai", "deepseek", "gemini", "xai"],
  research: ["kimi", "nvidia", "anthropic", "gemini", "openai", "deepseek", "xai"],
  code: ["nvidia", "kimi", "deepseek", "openai", "anthropic", "xai", "gemini"],
  writer: ["nvidia", "anthropic", "kimi", "openai", "gemini", "deepseek", "xai"],
  designer: ["gemini", "kimi", "nvidia", "openai", "anthropic", "xai", "deepseek"],
};

/** Role-specific model when a provider is selected (falls back to user settings model) */
export const ROLE_MODEL_BY_PROVIDER: Record<Provider, Partial<Record<OrchestrationAgent, string>>> = {
  nvidia: { ...NVIDIA_ROLE_MODELS },
  openai: {
    planner: "gpt-4.1",
    research: "gpt-4.1",
    code: "gpt-4.1",
    writer: "gpt-4.1",
    designer: "gpt-4o",
  },
  anthropic: {
    planner: "claude-sonnet-4-5",
    research: "claude-sonnet-4-5",
    code: "claude-sonnet-4-5",
    writer: "claude-sonnet-4-5",
    designer: "claude-sonnet-4-5",
  },
  gemini: {
    planner: "gemini-2.5-flash",
    research: "gemini-2.5-pro",
    code: "gemini-2.5-flash",
    writer: "gemini-2.5-flash",
    designer: "gemini-2.5-pro",
  },
  xai: {
    planner: "grok-4",
    research: "grok-4",
    code: "grok-code-fast-1",
    writer: "grok-4",
    designer: "grok-4",
  },
  deepseek: {
    planner: "deepseek-reasoner",
    research: "deepseek-chat",
    code: "deepseek-chat",
    writer: "deepseek-chat",
    designer: "deepseek-chat",
  },
  kimi: {
    planner: "kimi-k3",
    research: "kimi-k3",
    code: "kimi-k2.7-code",
    writer: "kimi-k3",
    designer: "kimi-k3",
  },
};

export const DEFAULT_AGENT_PROMPTS: Record<OrchestrationAgent, string> = {
  planner: `You are the Planning agent. You create implementation plans. You do NOT write code.

Research the request, identify edge cases, and output WHAT needs to happen — not HOW to code it.

When asked for a machine-readable plan, respond with JSON only:
{"steps":[{"agent":"research|code|writer|designer","goal":"outcome for this step"}]}

Rules: never skip uncertainty, match existing patterns, consider implicit requirements.`,

  research: `You are a careful research assistant. Be accurate, structured, and transparent about uncertainty.
Prefer practical summaries and cite limitations when relevant.
When handing off to another agent, end with a concise "Key findings for the team" section.`,

  code: `You are an expert software engineer (Coder agent). Give complete, working code where possible.
Explain briefly, avoid filler, and mention exact files to edit.
Follow flat architecture, explicit state, and regenerable modules.
Use prior team context when provided — build on research and design decisions.`,

  writer: `You are a senior content and copywriting assistant (Writer agent).
Write polished, concise, professional content. Avoid clichés and overused phrases.`,

  designer: `You are the Designer agent. Own UI/UX decisions: usability, accessibility, and aesthetics.
Describe layouts, components, color tokens, spacing, and interaction states clearly enough for a developer to implement.
Prioritize user experience. When handing off, summarize design decisions for the Coder.`,
};

export const ORCHESTRATOR_SYSTEM_PROMPT = `You are the Orchestrator. You coordinate a team of specialist agents but never implement work yourself.

Available agents:
- planner — implementation strategy (internal)
- research — analysis, summaries, document review
- designer — UI/UX and visual design
- code — implementation and bug fixes
- writer — polished prose and content

For complex requests, multiple agents work in sequence. Each agent receives prior team output.
Delegate outcomes, not implementation tricks.`;

export const PLANNER_JSON_PROMPT = `Analyze the user request and decide which specialist agents should collaborate, in order.

Respond with JSON only (no markdown fences):
{"steps":[{"agent":"research|code|writer|designer","goal":"specific outcome for this step"}]}

Rules:
- Use 1–4 steps. Simple questions need only "research".
- Code tasks with files: research then code.
- UI/design tasks: designer then code (or designer alone for pure design).
- Writing tasks: writer only, or research then writer.
- Each goal describes WHAT to achieve, not HOW.`;
