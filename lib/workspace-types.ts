import type { ProviderId, ReasoningEffort } from "./types";

export type WorkspaceTool = "web" | "files" | "code" | "images";
export type AgentRole = "planner" | "research" | "code" | "writer" | "designer" | "custom";

export type WorkspaceAgent = {
  id: string;
  name: string;
  role: AgentRole;
  description: string;
  systemPrompt: string;
  provider: ProviderId;
  model: string;
  reasoningEffort: ReasoningEffort;
  temperature: number;
  enabled: boolean;
  icon: string;
  tools: WorkspaceTool[];
  knowledgeIds: string[];
  handoffIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type KnowledgeCollection = {
  id: string;
  name: string;
  description: string;
  color: string;
  access: "private" | "workspace";
  tags: string[];
  createdAt: string;
  updatedAt: string;
};

export type KnowledgeDocument = {
  id: string;
  collectionId: string;
  name: string;
  sourceType: "file" | "url" | "note";
  mimeType: string;
  size: number;
  content: string;
  sourceUrl?: string;
  status: "ready" | "processing" | "error" | "archived";
  tags: string[];
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type WorkflowTrigger = {
  type: "manual" | "schedule" | "webhook";
  schedule?: string;
  webhookKey?: string;
};

export type WorkflowStep = {
  id: string;
  name: string;
  type: "agent" | "approval" | "condition";
  agentId?: string;
  instructions: string;
  retries: number;
  timeoutSeconds: number;
  condition?: string;
};

export type WorkspaceWorkflow = {
  id: string;
  name: string;
  description: string;
  status: "draft" | "published" | "archived";
  trigger: WorkflowTrigger;
  steps: WorkflowStep[];
  createdAt: string;
  updatedAt: string;
  lastRunAt?: string;
};

export type RunStep = {
  id: string;
  workflowStepId: string;
  name: string;
  agentId?: string;
  status: "queued" | "running" | "approval" | "completed" | "failed" | "skipped";
  input: string;
  output: string;
  provider?: string;
  model?: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
};

export type WorkflowRun = {
  id: string;
  workflowId: string;
  workflowName: string;
  status: "running" | "approval" | "completed" | "failed" | "cancelled";
  input: string;
  output: string;
  steps: RunStep[];
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  tokenEstimate: number;
};

export type PromptTemplate = {
  id: string;
  title: string;
  category: string;
  content: string;
  tags: string[];
  favorite: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceIntegration = {
  id: string;
  name: string;
  type: "webhook" | "github" | "drive" | "slack" | "custom";
  enabled: boolean;
  endpoint: string;
  status: "connected" | "disconnected" | "error";
  lastTestedAt?: string;
};

export type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "editor" | "viewer";
  status: "active" | "invited" | "disabled";
  createdAt: string;
};

export type AuditEvent = {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  detail: string;
  actor: string;
  createdAt: string;
};

export type WorkspaceUsage = {
  id: string;
  source: "agent" | "workflow" | "chat";
  sourceId?: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  success: boolean;
  createdAt: string;
};

export type WorkspaceData = {
  version: 1;
  agents: WorkspaceAgent[];
  collections: KnowledgeCollection[];
  documents: KnowledgeDocument[];
  workflows: WorkspaceWorkflow[];
  runs: WorkflowRun[];
  prompts: PromptTemplate[];
  integrations: WorkspaceIntegration[];
  members: TeamMember[];
  audit: AuditEvent[];
  usage: WorkspaceUsage[];
  updatedAt: string;
};
