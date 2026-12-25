import { afterEach, expect, it, vi } from "vitest";
import { executeWorkflow } from "../lib/workspace-workflow-runtime";
import type { WorkflowStep, WorkspaceAgent, WorkspaceWorkflow } from "../lib/workspace-types";

const dates = { createdAt: "2026-01-01", updatedAt: "2026-01-01" };
const agent: WorkspaceAgent = {
  ...dates, id: "writer", name: "Writer", role: "writer", enabled: true,
  description: "", systemPrompt: "Write a short draft", icon: "", tools: [],
  provider: "openai", model: "example", temperature: 0, reasoningEffort: "off",
  knowledgeIds: [], handoffIds: [],
};

function setup(types: WorkflowStep["type"][]) {
  const workflow: WorkspaceWorkflow = {
    ...dates, id: "review", name: "Review", description: "", status: "published",
    trigger: { type: "manual" },
    steps: types.map((type, index) => ({
      type, id: String(index), name: type, agentId: agent.id, instructions: "",
      retries: 0, timeoutSeconds: 5, condition: "not contains: private",
    })),
  };
  const request = vi.fn<Parameters<typeof fetch>, ReturnType<typeof fetch>>();
  vi.stubGlobal("window", { setTimeout, clearTimeout });
  vi.stubGlobal("fetch", request);
  return {
    request,
    options: { workflow, agents: [agent], collections: [], documents: [], input: "Draft a release note", onUpdate: vi.fn() },
  };
}

afterEach(() => { vi.unstubAllGlobals(); });

it("resumes after approval without billing the first agent twice", async () => {
  const { request, options } = setup(["agent", "approval", "agent"]);
  request.mockResolvedValueOnce(Response.json({ content: "First draft" }))
    .mockResolvedValueOnce(Response.json({ content: "Reviewed draft" }));
  const paused = await executeWorkflow(options);
  expect(paused.status).toBe("approval");
  expect(request).toHaveBeenCalledTimes(1);
  const done = await executeWorkflow({ ...options, existingRun: paused, approveCurrent: true });
  expect(done.output).toBe("Reviewed draft");
  expect(done.steps.map(step => step.status)).toEqual(["completed", "completed", "completed"]);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1][1]?.body).toContain("First draft");
  expect(paused.status).toBe("approval");
});

it("skips provider calls when a condition is not met", async () => {
  const { request, options } = setup(["condition", "agent"]);
  const run = await executeWorkflow({ ...options, input: "PRIVATE notes" });
  expect(run.steps.map(step => step.status)).toEqual(["skipped", "skipped"]);
  expect(request).not.toHaveBeenCalled();
});

it("stops before contacting a disabled agent", async () => {
  const { request, options } = setup(["agent"]);
  const run = await executeWorkflow({ ...options, agents: [{ ...agent, enabled: false }] });
  expect(run.status).toBe("failed");
  expect(request).not.toHaveBeenCalled();
});

it("retries a failed request only up to the configured limit", async () => {
  const { request, options } = setup(["agent"]);
  options.workflow.steps[0].retries = 1;
  request.mockRejectedValue(new Error("Unavailable"));
  const run = await executeWorkflow(options);
  expect(run.status).toBe("failed");
  expect(request).toHaveBeenCalledTimes(2);
});
