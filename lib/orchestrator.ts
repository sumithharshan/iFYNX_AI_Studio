import { AppSettings, ChatRequestMessage, ProviderChatRequest, UploadedContextFile, AgentType } from "./types";
import { activeInstruction } from "./storage";
import { routeAgent, DEFAULT_SYSTEM_PROMPTS } from "./agents";
import {
  DEFAULT_AGENT_PROMPTS,
  isOrchestrationAgent,
  OrchestrationAgent,
  PLANNER_JSON_PROMPT,
} from "./agent-registry";
import { fallbackProvidersForAgent, modelForAgentRole, pickProviderForAgent } from "./agent-routing";

export type PlanStep = ProviderChatRequest & {
  agent: OrchestrationAgent;
  goal?: string;
};

export type PlannedStep = {
  agent: OrchestrationAgent;
  goal: string;
};

export function buildSystemPromptFor(agent: OrchestrationAgent, settings: AppSettings, goal?: string) {
  const instructions = activeInstruction(settings);
  const settingsPrompt = settings.systemPrompts[agent as keyof typeof settings.systemPrompts];
  const agentPrompt = settingsPrompt || DEFAULT_AGENT_PROMPTS[agent] || DEFAULT_SYSTEM_PROMPTS[agent as "research"];
  const parts = [
    instructions ? `GLOBAL INSTRUCTIONS:\n${instructions}` : "",
    `AGENT ROLE: ${agent.toUpperCase()}`,
    `AGENT INSTRUCTIONS:\n${agentPrompt}`,
    goal ? `CURRENT STEP GOAL:\n${goal}` : "",
  ];
  return parts.filter(Boolean).join("\n\n");
}

function buildStep(
  settings: AppSettings,
  agent: OrchestrationAgent,
  messages: ChatRequestMessage[],
  goal?: string
): PlanStep {
  const provider = pickProviderForAgent(settings, agent);
  const model = modelForAgentRole(settings, provider, agent);
  const fallbacks = fallbackProvidersForAgent(settings, provider, agent);
  return {
    agent,
    provider,
    model,
    messages,
    systemPrompt: buildSystemPromptFor(agent, settings, goal),
    temperature: settings.temperature,
    maxTokens: settings.maxTokens,
    stream: settings.streaming,
    reasoningEffort: settings.reasoningEffort,
    fallbackEnabled: settings.fallbackEnabled && fallbacks.length > 0,
    fallbackProviders: fallbacks,
    goal,
  };
}

export function parsePlannerResponse(raw: string): PlannedStep[] | null {
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as { steps?: Array<{ agent?: string; goal?: string }> };
    if (!Array.isArray(parsed.steps) || !parsed.steps.length) return null;
    const steps: PlannedStep[] = [];
    for (const item of parsed.steps) {
      if (!item.agent || !isOrchestrationAgent(item.agent) || item.agent === "planner") continue;
      steps.push({ agent: item.agent, goal: item.goal?.trim() || `Complete the ${item.agent} work for this request.` });
    }
    return steps.length ? steps : null;
  } catch {
    return null;
  }
}

export function analyzeTaskAgents(content: string, files: UploadedContextFile[]): OrchestrationAgent[] {
  const text = content.toLowerCase();
  const hasDesign = /design|ui|ux|layout|style|color|theme|mockup|wireframe|visual|interface/.test(text);
  const hasCode = /code|bug|implement|build|fix|refactor|react|typescript|api|component|function|debug/.test(text);
  const hasWrite = /write|rewrite|copy|email|content|blog|article|headline|script/.test(text);
  const hasLongFile = files.some((file) => (file.text?.length || 0) > 2000);
  const hasFiles = files.length > 0;

  if (hasDesign && hasCode) {
    const steps: OrchestrationAgent[] = [];
    if (hasFiles || hasLongFile) steps.push("research");
    steps.push("designer", "code");
    return steps;
  }

  if (hasCode) {
    const steps: OrchestrationAgent[] = [];
    if (hasFiles || hasLongFile) steps.push("research");
    steps.push("code");
    return steps;
  }

  if (hasDesign) return ["designer"];
  if (hasWrite) return hasFiles ? ["research", "writer"] : ["writer"];
  if (hasFiles || hasLongFile) return ["research"];
  return ["research"];
}

export function taskNeedsTeamOrchestration(content: string, files: UploadedContextFile[], override: AgentType): boolean {
  if (override !== "auto") return false;
  const text = content.toLowerCase();
  const domains = [
    /design|ui|ux|layout|style|mockup/.test(text),
    /code|bug|implement|build|fix|react|typescript/.test(text),
    /write|rewrite|copy|content/.test(text),
    files.length > 0,
  ].filter(Boolean).length;
  return domains >= 2 || text.split(/\s+/).length > 35 || (files.length > 0 && /build|implement|create|analyze/.test(text));
}

export function buildRuleBasedPlan(
  settings: AppSettings,
  content: string,
  files: UploadedContextFile[],
  messages: ChatRequestMessage[],
  override: AgentType
): PlanStep[] {
  if (override !== "auto") {
    const agent = routeAgent(content, override) as OrchestrationAgent;
    return [buildStep(settings, agent, messages)];
  }

  const agents = analyzeTaskAgents(content, files);
  return agents.map((agent) => {
    const goal = agent === "research"
      ? "Analyze the request and attached context. Summarize key findings for the team."
      : agent === "designer"
        ? "Define the UI/UX approach, layout, and visual direction for the team."
        : agent === "code"
          ? "Implement the solution using prior team context. Provide complete, working code."
          : agent === "writer"
            ? "Produce polished final content for the user."
            : undefined;
    return buildStep(settings, agent, messages, goal);
  });
}

export function planFromSteps(settings: AppSettings, messages: ChatRequestMessage[], steps: PlannedStep[]): PlanStep[] {
  return steps.map((step) => buildStep(settings, step.agent, messages, step.goal));
}

export function planConversation(
  settings: AppSettings,
  contentPreview: string,
  files: UploadedContextFile[],
  previousMessages: ChatRequestMessage[],
  overrideAgent: AgentType = "auto"
): PlanStep[] {
  return buildRuleBasedPlan(settings, contentPreview, files, previousMessages, overrideAgent);
}

export function plannerRequestPayload(
  settings: AppSettings,
  content: string,
  files: UploadedContextFile[],
  messages: ChatRequestMessage[]
) {
  const fileSummary = files.length
    ? `\n\nAttached files: ${files.map((file) => `${file.name} (${file.type}, ${file.text?.length || 0} chars)`).join(", ")}`
    : "";
  const provider = pickProviderForAgent(settings, "planner");
  const model = modelForAgentRole(settings, provider, "planner");
  return {
    provider,
    model,
    apiKey: settings.providers[provider].apiKey,
    messages: [
      ...messages.slice(-6),
      { role: "user" as const, content: `${content}${fileSummary}\n\n${PLANNER_JSON_PROMPT}` },
    ],
    systemPrompt: buildSystemPromptFor("planner", settings),
    temperature: 0.2,
    maxTokens: 800,
    stream: false,
    fallbackEnabled: settings.fallbackEnabled,
    fallbackProviders: fallbackProvidersForAgent(settings, provider, "planner"),
  };
}

export type { OrchestrationAgent };
