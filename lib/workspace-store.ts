"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_AGENT_PROMPTS } from "./agent-registry";
import { uid } from "./storage";
import type { WorkspaceData } from "./workspace-types";

export const WORKSPACE_KEY = "ifynx-ai-workspace-v1";

function now() {
  return new Date().toISOString();
}

const HYDRATION_SEED_TIME = "2000-01-01T00:00:00.000Z";

function createDefaultWorkspace(createdAt = HYDRATION_SEED_TIME): WorkspaceData {
  const roles = ["planner", "research", "code", "writer", "designer"] as const;
  const names = { planner: "Strategy Planner", research: "Research Analyst", code: "Code Engineer", writer: "Content Writer", designer: "Product Designer" };
  const icons = { planner: "PL", research: "RS", code: "CD", writer: "WR", designer: "DS" };
  const descriptions = {
    planner: "Breaks complex requests into reliable execution plans.",
    research: "Analyzes sources, files, and context with careful summaries.",
    code: "Implements, reviews, and troubleshoots production code.",
    writer: "Creates polished, audience-aware professional content.",
    designer: "Defines usable interfaces, flows, and visual systems.",
  };

  const agents = roles.map((role) => ({
    id: `agent_${role}`,
    name: names[role],
    role,
    description: descriptions[role],
    systemPrompt: DEFAULT_AGENT_PROMPTS[role],
    provider: "auto" as const,
    model: "",
    reasoningEffort: "medium" as const,
    temperature: 0.5,
    enabled: true,
    icon: icons[role],
    tools: role === "code" ? ["files", "code"] as const : role === "designer" ? ["files", "images"] as const : ["files", "web"] as const,
    knowledgeIds: [],
    handoffIds: [],
    createdAt,
    updatedAt: createdAt,
  }));

  return {
    version: 1,
    agents: agents.map((agent) => ({ ...agent, tools: [...agent.tools] })),
    collections: [],
    documents: [],
    workflows: [],
    runs: [],
    prompts: [
      { id: "prompt_summary", title: "Executive summary", category: "Analysis", content: "Summarize the following material for an executive audience. Lead with decisions, risks, and next actions.", tags: ["summary", "business"], favorite: true, usageCount: 0, createdAt, updatedAt: createdAt },
      { id: "prompt_review", title: "Code review", category: "Engineering", content: "Review this code for correctness, security, maintainability, and performance. Prioritize actionable findings.", tags: ["code", "review"], favorite: true, usageCount: 0, createdAt, updatedAt: createdAt },
      { id: "prompt_plan", title: "Implementation plan", category: "Planning", content: "Create a phased implementation plan with dependencies, risks, acceptance criteria, and verification steps.", tags: ["plan"], favorite: false, usageCount: 0, createdAt, updatedAt: createdAt },
    ],
    integrations: [
      { id: "integration_webhook", name: "Custom webhook", type: "webhook", enabled: false, endpoint: "", status: "disconnected" },
      { id: "integration_github", name: "GitHub", type: "github", enabled: false, endpoint: "", status: "disconnected" },
      { id: "integration_drive", name: "Google Drive", type: "drive", enabled: false, endpoint: "", status: "disconnected" },
      { id: "integration_slack", name: "Slack", type: "slack", enabled: false, endpoint: "", status: "disconnected" },
    ],
    members: [{ id: "member_owner", name: "Workspace Owner", email: "owner@local.workspace", role: "owner", status: "active", createdAt }],
    audit: [{ id: "audit_workspace_created", action: "workspace.created", entityType: "workspace", detail: "Local workspace initialized", actor: "Local user", createdAt }],
    usage: [],
    updatedAt: createdAt,
  };
}

export const DEFAULT_WORKSPACE = createDefaultWorkspace();

export function loadWorkspaceData(): WorkspaceData {
  if (typeof window === "undefined") return createDefaultWorkspace();
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY);
    if (!raw) return createDefaultWorkspace(now());
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
    const defaults = createDefaultWorkspace(now());
    return {
      ...defaults,
      ...parsed,
      version: 1,
      agents: Array.isArray(parsed.agents) ? parsed.agents : defaults.agents,
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      workflows: Array.isArray(parsed.workflows) ? parsed.workflows : [],
      runs: Array.isArray(parsed.runs) ? parsed.runs : [],
      prompts: Array.isArray(parsed.prompts) ? parsed.prompts : defaults.prompts,
      integrations: Array.isArray(parsed.integrations) ? parsed.integrations : defaults.integrations,
      members: Array.isArray(parsed.members) ? parsed.members : defaults.members,
      audit: Array.isArray(parsed.audit) ? parsed.audit : defaults.audit,
      usage: Array.isArray(parsed.usage) ? parsed.usage : [],
    };
  } catch {
    return createDefaultWorkspace(now());
  }
}

export function saveWorkspaceData(data: WorkspaceData) {
  if (typeof window === "undefined") return;
  localStorage.setItem(WORKSPACE_KEY, JSON.stringify(data));
}

export function downloadWorkspaceBackup(data: WorkspaceData) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `ifynx-workspace-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function useWorkspaceData() {
  const [data, setData] = useState<WorkspaceData>(DEFAULT_WORKSPACE);
  const [ready, setReady] = useState(false);
  const dataRef = useRef(data);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const loaded = loadWorkspaceData();
      dataRef.current = loaded;
      setData(loaded);
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const update = useCallback((action: string, entityType: string, detail: string, mutator: (draft: WorkspaceData) => void, entityId?: string) => {
    const draft = structuredClone(dataRef.current);
    mutator(draft);
    draft.updatedAt = now();
    draft.audit.unshift({ id: uid("audit"), action, entityType, entityId, detail, actor: "Local user", createdAt: draft.updatedAt });
    draft.audit = draft.audit.slice(0, 500);
    dataRef.current = draft;
    setData(draft);
    saveWorkspaceData(draft);
    window.dispatchEvent(new CustomEvent("ifynx-workspace-updated"));
    return draft;
  }, []);

  const replace = useCallback((next: WorkspaceData) => {
    const normalized = { ...next, version: 1 as const, updatedAt: now() };
    dataRef.current = normalized;
    setData(normalized);
    saveWorkspaceData(normalized);
  }, []);

  return { data, ready, update, replace };
}
