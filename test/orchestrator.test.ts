import { describe, it, expect } from "vitest";
import { planConversation, buildSystemPromptFor, parsePlannerResponse, analyzeTaskAgents } from "../lib/orchestrator";
import { DEFAULT_SETTINGS } from "../lib/storage";
import { modelForAgentRole, pickProviderForAgent } from "../lib/agent-routing";

describe("orchestrator", () => {
  it("builds a system prompt containing agent instructions", () => {
    const prompt = buildSystemPromptFor("research", DEFAULT_SETTINGS);
    expect(typeof prompt).toBe("string");
    expect(prompt).toMatch(/AGENT INSTRUCTIONS:/i);
  });

  it("produces a single code step for short code prompts", () => {
    const plan = planConversation(DEFAULT_SETTINGS, "fix my TypeScript bug", [], [], "auto");
    expect(plan.length).toBeGreaterThanOrEqual(1);
    expect(plan[plan.length - 1].agent).toBe("code");
  });

  it("prepends a research step when large files are present for code prompts", () => {
    const largeFile = { id: "1", name: "big.txt", type: "text/plain", size: 5000, text: "x".repeat(5000) };
    const plan = planConversation(DEFAULT_SETTINGS, "please analyze and generate code", [largeFile], [], "auto");
    expect(plan.length).toBeGreaterThanOrEqual(2);
    expect(plan[0].agent).toBe("research");
    expect(plan[1].agent).toBe("code");
  });

  it("parses planner JSON responses", () => {
    const steps = parsePlannerResponse(`{"steps":[{"agent":"research","goal":"Summarize"},{"agent":"code","goal":"Implement"}]}`);
    expect(steps?.map((s) => s.agent)).toEqual(["research", "code"]);
  });

  it("detects design + code multi-agent tasks", () => {
    const agents = analyzeTaskAgents("design a dark mode UI and implement it in React", []);
    expect(agents).toContain("designer");
    expect(agents).toContain("code");
  });
});

describe("agent-routing", () => {
  it("uses the configured NVIDIA model from settings for all roles", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      activeProvider: "nvidia" as const,
      providers: {
        ...DEFAULT_SETTINGS.providers,
        nvidia: { ...DEFAULT_SETTINGS.providers.nvidia, enabled: true, apiKey: "test-key" },
      },
    };
    expect(pickProviderForAgent(settings, "code")).toBe("nvidia");
    expect(modelForAgentRole(settings, "nvidia", "code")).toBe(DEFAULT_SETTINGS.providers.nvidia.model);
  });

  it("uses the configured gemini model from settings", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      providers: {
        ...DEFAULT_SETTINGS.providers,
        gemini: { ...DEFAULT_SETTINGS.providers.gemini, enabled: true, apiKey: "gemini-key" },
      },
    };
    expect(modelForAgentRole(settings, "gemini", "designer")).toBe(DEFAULT_SETTINGS.providers.gemini.model);
  });
});
