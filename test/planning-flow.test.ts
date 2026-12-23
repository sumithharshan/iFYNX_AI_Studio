import { describe, expect, it } from "vitest";
import {
  buildRuleBasedPlan,
  parsePlannerResponse,
  taskNeedsTeamOrchestration,
} from "../lib/orchestrator";
import { DEFAULT_SETTINGS } from "../lib/storage";
import type { UploadedContextFile } from "../lib/types";

const brief: UploadedContextFile = {
  id: "brief",
  name: "brief.md",
  type: "text/markdown",
  size: 25,
  text: "Flag duplicate check-ins.",
};
const prompt = "Design a check-in form and implement it in React.";

describe("registration form planning", () => {
  it("reviews the attached brief before design and implementation in the rule-based plan", () => {
    const plan = buildRuleBasedPlan(DEFAULT_SETTINGS, prompt, [brief], [], "auto");
    expect(plan.map((step) => step.agent)).toEqual(["research", "designer", "code"]);
  });

  it("skips the research step when there is no brief", () => {
    const plan = buildRuleBasedPlan(DEFAULT_SETTINGS, prompt, [], [], "auto");
    expect(plan.map((step) => step.agent)).toEqual(["designer", "code"]);
  });

  it("respects a user who requests only the designer for the same task", () => {
    expect(taskNeedsTeamOrchestration(prompt, [brief], "designer")).toBe(false);
    const plan = buildRuleBasedPlan(DEFAULT_SETTINGS, prompt, [brief], [], "designer");
    expect(plan.map((step) => step.agent)).toEqual(["designer"]);
  });
});

describe("planner output validation", () => {
  it("keeps valid steps in order and omits unknown roles and nested planners", () => {
    const steps = [
      { agent: "planner", goal: "Create another plan" },
      { agent: "designer", goal: "Sketch the form" },
      { agent: "unknown", goal: "Skip this step" },
      { agent: "code", goal: "Implement the form" },
    ];
    expect(parsePlannerResponse(JSON.stringify({ steps }))).toEqual([steps[1], steps[3]]);
  });

  it.each(["invalid JSON", '{"steps":[]}', '{"steps":[{"agent":"planner"}]}'])(
    "signals that the caller needs a fallback for %s",
    (raw) => {
      expect(parsePlannerResponse(raw)).toBeNull();
    },
  );
});
