// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { click, change, openPage } from "./ui-support";
import { loadWorkspaceData, saveWorkspaceData, WORKSPACE_KEY } from "../lib/workspace-store";
import Dashboard from "../app/dashboard/page";
import Agents from "../app/agents/page";
import Prompts from "../app/prompts/page";
import Knowledge from "../app/knowledge/page";
import Workflows from "../app/workflows/page";
import Runs from "../app/runs/page";
import Integrations from "../app/integrations/page";
import Team from "../app/team/page";
import Audit from "../app/audit/page";
import Usage from "../app/usage/page";

it("recovers from damaged storage and rejects a backup without the required collections", async () => {
  localStorage.setItem(WORKSPACE_KEY, "{");
  const { container } = await openPage(<Dashboard />);
  expect(screen.getByText("No workflow runs yet.")).toBeTruthy();
  const upload = container.querySelector('input[type="file"]')!;
  const importData = (data: unknown) => fireEvent.change(upload, {
    target: { files: [{ text: async () => JSON.stringify(data) }] },
  });
  importData({ version: 1 });
  expect(await screen.findByText("Invalid iFYNX workspace backup.")).toBeTruthy();
  expect(localStorage.getItem(WORKSPACE_KEY)).toBe("{");
  importData({ ...loadWorkspaceData(), prompts: [] });
  expect(await screen.findByText("Workspace imported successfully.")).toBeTruthy();
  expect(loadWorkspaceData().prompts).toEqual([]);
});

it("saves an agent, duplicates it independently and honors cancelled deletion", async () => {
  await openPage(<Agents />);
  click(/New agent/);
  change(screen.getByDisplayValue("New agent"), "Release reviewer");
  click("Save agent");
  click("Duplicate");
  expect(loadWorkspaceData().agents.slice(0, 2).map(item => item.name))
    .toEqual(["Release reviewer copy", "Release reviewer"]);
  vi.mocked(window.confirm).mockReturnValueOnce(false);
  click("Delete agent");
  expect(loadWorkspaceData().agents[0].name).toBe("Release reviewer copy");
  click("Delete agent");
  expect(loadWorkspaceData().agents[0].name).toBe("Release reviewer");
  change(screen.getByPlaceholderText("Search agents"), "no matching specialist");
  expect(screen.queryByRole("button", { name: /Release reviewer/ })).toBeNull();
});

it("validates a template before saving and filters by its title", async () => {
  await openPage(<Prompts />);
  click(/New prompt/);
  click("Save prompt");
  expect(within(screen.getByRole("dialog")).getByText("Title and prompt content are required.")).toBeTruthy();
  change(screen.getByLabelText("Title"), "Risk check");
  change(screen.getByLabelText("Prompt content"), "Identify delivery risks.");
  change(screen.getByLabelText(/Tags/), " release, qa, ");
  click("Save prompt");
  expect(loadWorkspaceData().prompts.find(p => p.title === "Risk check")?.tags).toEqual(["release", "qa"]);
  change(screen.getByPlaceholderText("Search prompts"), "Risk check");
  click("Copy");
  expect(loadWorkspaceData().prompts[0].title).toBe("Risk check copy");
});

it("stores a knowledge source under the selected collection and removes it", async () => {
  await openPage(<Knowledge />);
  click(/\+ Collection/);
  change(screen.getByLabelText("Name"), "Product specs");
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Create collection" }));
  click("Add URL");
  change(screen.getByLabelText("Title"), "Release notes");
  change(screen.getByPlaceholderText("https://"), "https://example.org/release");
  click("Save source");
  const { documents, collections } = loadWorkspaceData();
  expect(documents[0]).toMatchObject({ collectionId: collections[0].id, sourceUrl: "https://example.org/release" });
  click("Delete");
  expect(loadWorkspaceData().documents).toEqual([]);
  click("Delete collection");
  expect(loadWorkspaceData().collections).toEqual([]);
});

it("persists a paused workflow, approves it on Runs and keeps its history after deletion", async () => {
  const editor = await openPage(<Workflows />);
  click(/\+ New workflow/);
  change(screen.getByDisplayValue("Untitled workflow"), "Review draft");
  click("+ Approval");
  click("Save");
  click("Run");
  click("Start workflow");
  await waitFor(() => expect(loadWorkspaceData().runs[0]?.status).toBe("approval"));
  editor.unmount();
  const runs = await openPage(<Runs />);
  click("Approve & continue");
  await waitFor(() => expect(loadWorkspaceData().runs[0]?.status).toBe("completed"));
  runs.unmount();
  await openPage(<Workflows />);
  click("Duplicate");
  const copies = loadWorkspaceData().workflows;
  expect(copies[0].steps[0].id).not.toBe(copies[1].steps[0].id);
  click("Delete workflow");
  click("Delete workflow");
  expect(loadWorkspaceData().workflows).toEqual([]);
  expect(loadWorkspaceData().runs).toHaveLength(1);
});

it("records a webhook error and clears it after a successful connection test", async () => {
  await openPage(<Integrations />);
  change(screen.getAllByPlaceholderText("https://")[0], "https://example.org/hook");
  const test = () => fireEvent.click(screen.getAllByRole("button", { name: "Test" })[0]);
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  test();
  await waitFor(() => expect(loadWorkspaceData().integrations[0].status).toBe("error"));
  test();
  await waitFor(() => expect(loadWorkspaceData().integrations[0]).toMatchObject({ enabled: true, status: "connected" }));
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("records a local member invitation and exposes the event in the audit filter", async () => {
  const team = await openPage(<Team />);
  click("Invite member");
  change(screen.getByLabelText("Name"), "Reviewer");
  change(screen.getByLabelText("Email"), "review@example.org");
  click("Create invitation");
  expect(loadWorkspaceData().members[1]).toMatchObject({ role: "editor", status: "invited" });
  team.unmount();
  await openPage(<Audit />);
  const search = screen.getByPlaceholderText("Search audit events");
  change(search, "review@example.org");
  expect(screen.getByText(/Invited review@example.org/)).toBeTruthy();
  change(search, "missing event");
  expect(screen.getByText("No matching activity")).toBeTruthy();
});

it("shows provider usage and clears the history only after confirmation", async () => {
  const data = loadWorkspaceData();
  data.usage.push({ id: "u1", source: "workflow", sourceId: "w1", provider: "openai", model: "sample",
    inputTokens: 100, outputTokens: 18, durationMs: 140, success: true, createdAt: data.updatedAt });
  saveWorkspaceData(data);
  await openPage(<Usage />);
  expect(screen.getAllByText(/openai/i).length).toBeGreaterThan(0);
  vi.mocked(window.confirm).mockReturnValueOnce(false);
  click("Clear usage");
  expect(loadWorkspaceData().usage).toHaveLength(1);
  click("Clear usage");
  expect(screen.getByText("No usage yet")).toBeTruthy();
  expect(loadWorkspaceData().usage).toEqual([]);
});
it("reorders workflow steps and persists the edited condition in the new order", async () => {
  await openPage(<Workflows />);
  click(/\+ New workflow/);
  click("+ Condition");
  click("+ Approval");
  change(screen.getByPlaceholderText("contains:approved"), "not contains:blocked");
  fireEvent.click(screen.getAllByRole("button", { name: "↑" })[1]);
  click("Save");
  const steps = loadWorkspaceData().workflows[0].steps;
  expect(steps.map(step => step.type)).toEqual(["approval", "condition"]);
  expect(steps[1].condition).toBe("not contains:blocked");
  fireEvent.click(screen.getAllByRole("button", { name: "×" })[0]);
  click("Save");
  expect(loadWorkspaceData().workflows[0].steps).toHaveLength(1);
});

it("edits a prompt without duplicating it, toggles its favorite flag and removes it", async () => {
  await openPage(<Prompts />);
  change(screen.getByPlaceholderText("Search prompts"), "Executive summary");
  click("Toggle favorite");
  expect(loadWorkspaceData().prompts.find(p => p.id === "prompt_summary")?.favorite).toBe(false);
  click("Edit");
  change(screen.getByLabelText("Prompt content"), "State three key findings");
  click("Save prompt");
  const edited = loadWorkspaceData().prompts.filter(p => p.id === "prompt_summary");
  expect(edited).toHaveLength(1);
  expect(edited[0].content).toBe("State three key findings");
  click("Edit");
  click("Delete");
  expect(loadWorkspaceData().prompts.some(p => p.id === "prompt_summary")).toBe(false);
});

it("records successful and unsuccessful agent tests in the usage history", async () => {
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ content: "Test completed" }))
    .mockResolvedValueOnce(new Response("Unavailable", { status: 503 }));
  await openPage(<Agents />);
  const original = loadWorkspaceData().agents[0].name;
  change(screen.getByLabelText("Name"), "Unsaved name");
  click("Run test");
  await screen.findByText("Test completed");
  expect(screen.getByDisplayValue("Unsaved name")).toBeTruthy();
  expect(loadWorkspaceData().agents[0].name).toBe(original);
  click("Run test");
  await screen.findByText("Error: Unavailable");
  expect(screen.getByDisplayValue("Unsaved name")).toBeTruthy();
  click("Save agent");
  expect(loadWorkspaceData().agents[0].name).toBe("Unsaved name");
  expect(screen.queryByText("Error: Unavailable")).toBeNull();
  expect(loadWorkspaceData().usage.map(record => record.success)).toEqual([false, true]);
});

it("finds imported notes by content and deletes their sources with the collection", async () => {
  const view = await openPage(<Knowledge />);
  click(/\+ Collection/);
  change(screen.getByLabelText("Name"), "Notes");
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Create collection" }));
  fireEvent.change(view.container.querySelector('input[type="file"]')!, {
    target: { files: [new File(["Dubai launch"], "brief.txt", { type: "text/plain" })] },
  });
  await waitFor(() => expect(loadWorkspaceData().documents[0]?.content).toBe("Dubai launch"));
  const filter = screen.getByPlaceholderText(/Search names/);
  change(filter, "Abu Dhabi");
  expect(screen.getByText("No matching sources")).toBeTruthy();
  change(filter, "Dubai");
  expect(screen.getAllByText("brief.txt").length).toBeGreaterThan(0);
  click("Delete collection");
  expect(loadWorkspaceData().documents).toEqual([]);
});
it("keeps a late test response out of the next agent's editor", async () => {
  const pending = Promise.withResolvers<Response>();
  vi.mocked(fetch).mockReturnValueOnce(pending.promise);
  await openPage(<Agents />);
  click("Run test");
  click(/Research Analyst/);
  expect(screen.getByDisplayValue("Research Analyst")).toBeTruthy();
  pending.resolve(Response.json({ content: "Response for planner" }));
  await waitFor(() => expect(loadWorkspaceData().usage[0]?.sourceId).toBe("agent_planner"));
  expect(screen.queryByText("Response for planner")).toBeNull();
  expect(screen.getByDisplayValue("Research Analyst")).toBeTruthy();
});
