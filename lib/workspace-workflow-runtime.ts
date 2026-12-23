"use client";

import { uid } from "./storage";
import { executeWorkspaceAgent, knowledgeContext } from "./workspace-runtime";
import type { KnowledgeCollection, KnowledgeDocument, WorkflowRun, WorkspaceAgent, WorkspaceUsage, WorkspaceWorkflow } from "./workspace-types";

function evaluateCondition(rule: string, value: string) {
  const normalized = rule.trim().toLowerCase();
  if (!normalized) return true;
  if (normalized.startsWith("not contains:")) return !value.toLowerCase().includes(normalized.replace("not contains:", "").trim());
  if (normalized.startsWith("contains:")) return value.toLowerCase().includes(normalized.replace("contains:", "").trim());
  return value.toLowerCase().includes(normalized);
}

export async function executeWorkflow({
  workflow,
  input,
  agents,
  collections,
  documents,
  existingRun,
  approveCurrent = false,
  onUpdate,
}: {
  workflow: WorkspaceWorkflow;
  input: string;
  agents: WorkspaceAgent[];
  collections: KnowledgeCollection[];
  documents: KnowledgeDocument[];
  existingRun?: WorkflowRun;
  approveCurrent?: boolean;
  onUpdate: (run: WorkflowRun, usage?: WorkspaceUsage) => void;
}) {
  const startedAt = existingRun?.startedAt || new Date().toISOString();
  const run: WorkflowRun = existingRun ? structuredClone(existingRun) : {
    id: uid("run"), workflowId: workflow.id, workflowName: workflow.name, status: "running", input, output: "",
    steps: workflow.steps.map((step) => ({ id: uid("runstep"), workflowStepId: step.id, name: step.name, agentId: step.agentId, status: "queued", input: "", output: "" })),
    startedAt, tokenEstimate: 0,
  };

  let working = run.output || input;
  // Resume at the approval gate so completed steps do not trigger a second provider call.
  let startIndex = run.steps.findIndex((step) => step.status === "queued" || step.status === "approval");
  if (startIndex < 0) startIndex = run.steps.length;

  if (approveCurrent && run.steps[startIndex]?.status === "approval") {
    run.steps[startIndex].status = "completed";
    run.steps[startIndex].output = "Approved by Local user";
    run.steps[startIndex].completedAt = new Date().toISOString();
    startIndex += 1;
  }

  run.status = "running";
  onUpdate(structuredClone(run));

  for (let index = startIndex; index < workflow.steps.length; index += 1) {
    const definition = workflow.steps[index];
    const step = run.steps[index];
    step.input = working;
    step.startedAt = new Date().toISOString();

    if (definition.type === "approval") {
      step.status = "approval";
      step.output = definition.instructions || "Review the current output before continuing.";
      run.status = "approval";
      run.output = working;
      onUpdate(structuredClone(run));
      return run;
    }

    if (definition.type === "condition") {
      const passed = evaluateCondition(definition.condition || definition.instructions, working);
      step.status = passed ? "completed" : "skipped";
      step.output = passed ? "Condition passed." : "Condition not met. Remaining workflow steps were skipped.";
      step.completedAt = new Date().toISOString();
      if (!passed) {
        run.steps.slice(index + 1).forEach((item) => { item.status = "skipped"; item.output = "Skipped by condition."; });
        run.status = "completed";
        run.output = working;
        run.completedAt = new Date().toISOString();
        run.durationMs = Date.parse(run.completedAt) - Date.parse(run.startedAt);
        onUpdate(structuredClone(run));
        return run;
      }
      onUpdate(structuredClone(run));
      continue;
    }

    const agent = agents.find((item) => item.id === definition.agentId);
    if (!agent || !agent.enabled) {
      step.status = "failed";
      step.error = "The selected agent is missing or disabled.";
      run.status = "failed";
      run.completedAt = new Date().toISOString();
      onUpdate(structuredClone(run));
      return run;
    }

    step.status = "running";
    onUpdate(structuredClone(run));
    let lastError = "";
    for (let attempt = 0; attempt <= definition.retries; attempt += 1) {
      try {
        const prompt = [definition.instructions, `WORKFLOW INPUT:\n${input}`, working !== input ? `PRIOR STEP OUTPUT:\n${working}` : ""].filter(Boolean).join("\n\n");
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), Math.max(5, definition.timeoutSeconds) * 1000);
        let result;
        try {
          result = await executeWorkspaceAgent(agent, prompt, knowledgeContext(agent, collections, documents), controller.signal);
        } finally {
          window.clearTimeout(timeout);
        }
        step.status = "completed";
        step.output = result.content;
        step.provider = result.provider;
        step.model = result.model;
        step.completedAt = new Date().toISOString();
        working = result.content;
        run.output = working;
        run.tokenEstimate += result.inputTokens + result.outputTokens;
        onUpdate(structuredClone(run), { id: uid("usage"), source: "workflow", sourceId: workflow.id, provider: result.provider, model: result.model, inputTokens: result.inputTokens, outputTokens: result.outputTokens, durationMs: result.durationMs, success: true, createdAt: step.completedAt });
        lastError = "";
        break;
      } catch (error) {
        lastError = error instanceof DOMException && error.name === "AbortError"
          ? `Step timed out after ${definition.timeoutSeconds} seconds.`
          : error instanceof Error ? error.message : "Agent step failed.";
      }
    }

    if (lastError) {
      step.status = "failed";
      step.error = lastError;
      step.output = lastError;
      step.completedAt = new Date().toISOString();
      run.status = "failed";
      run.output = working;
      run.completedAt = step.completedAt;
      run.durationMs = Date.parse(run.completedAt) - Date.parse(run.startedAt);
      onUpdate(structuredClone(run), { id: uid("usage"), source: "workflow", sourceId: workflow.id, provider: agent.provider, model: agent.model, inputTokens: 0, outputTokens: 0, durationMs: 0, success: false, createdAt: step.completedAt });
      return run;
    }
  }

  run.status = "completed";
  run.output = working;
  run.completedAt = new Date().toISOString();
  run.durationMs = Date.parse(run.completedAt) - Date.parse(run.startedAt);
  onUpdate(structuredClone(run));
  return run;
}
