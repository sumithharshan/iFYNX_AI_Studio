import { AgentType } from "./types";
import { DEFAULT_AGENT_PROMPTS } from "./agent-registry";

export const DEFAULT_SYSTEM_PROMPTS: Record<Exclude<AgentType, "auto">, string> = {
  planner: DEFAULT_AGENT_PROMPTS.planner,
  research: DEFAULT_AGENT_PROMPTS.research,
  code: DEFAULT_AGENT_PROMPTS.code,
  writer: DEFAULT_AGENT_PROMPTS.writer,
  designer: DEFAULT_AGENT_PROMPTS.designer,
};

export function routeAgent(message: string, override: AgentType): Exclude<AgentType, "auto"> {
  if (override !== "auto") return override;
  const text = message.toLowerCase();
  if (/design|ui|ux|layout|style|mockup|wireframe|visual|interface|theme/.test(text)) return "designer";
  if (/code|bug|error|next\.js|react|typescript|api|component|function|file|github|git|terminal|implement|build|fix/.test(text)) return "code";
  if (/write|rewrite|caption|email|script|copy|headline|storyboard|prompt|content|blog|article/.test(text)) return "writer";
  if (/plan|strategy|roadmap|architecture|approach|steps/.test(text)) return "planner";
  return "research";
}
