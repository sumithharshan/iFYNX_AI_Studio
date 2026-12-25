// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { click, change, openPage } from "./ui-support";
import Chat from "../app/chat/page";
import Settings from "../app/settings/page";
import { loadSettings, saveSettings, loadChats, SETTINGS_KEY } from "../lib/storage";

function studioApi(chat = () => new Response("Reviewed draft", { headers: { "x-ai-model": "mock-response" } })) {
  const requests: RequestInit[] = [];
  vi.mocked(fetch).mockImplementation(async (url, init) => {
    switch (url) {
      case "/api/keys": return Response.json({ writable: true, status: { openai: true, gemini: true } });
      case "/api/agent-prompts": return Response.json({ prompts: { planner: "Check the brief" } });
      case "/api/models": return Response.json({ models: ["example-a", "example-b"] });
      case "/api/orchestrate/plan": return new Response("Not available", { status: 503 });
      case "/api/generate-image": return Response.json({ text: "Image complete", images: [] });
      case "/api/chat":
        requests.push(init!);
        return chat();
      default: throw new Error("Unexpected request");
    }
  });
  return requests;
}

function setupChat(streaming = true) {
  const settings = structuredClone(loadSettings());
  settings.providers.openai.enabled = true;
  settings.activeProvider = "openai";
  settings.streaming = streaming;
  saveSettings(settings);
}

function send(value: string) {
  const field = screen.getByPlaceholderText(/Ask anything/);
  change(field, value);
  fireEvent.keyDown(field, { key: "Enter" });
}

it("combines quick prompts, preserves shift-enter drafts and clears the editor", async () => {
  const requests = studioApi();
  await openPage(<Chat />);
  const field = screen.getByPlaceholderText(/Ask anything/);
  change(field, "Migration plan");
  fireEvent.click(screen.getByTitle("Quick prompts"));
  click("Explain step by step");
  expect((field as HTMLTextAreaElement).value).toContain("Migration plan\n\nExplain step by step");
  fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
  fireEvent.click(screen.getByTitle("Clear message"));
  expect((field as HTMLTextAreaElement).value).toBe("");
  expect(requests).toHaveLength(0);
});

it("streams a reply, persists the model, regenerates and clears the conversation", async () => {
  setupChat();
  const requests = studioApi();
  await openPage(<Chat />);
  send("Hello there");
  await waitFor(() => expect(loadChats()[0]?.messages[1]).toMatchObject({
    content: "Reviewed draft", model: "mock-response",
  }));
  expect(JSON.parse(String(requests[0].body))).toMatchObject({ stream: true, provider: "openai" });
  click("Regenerate");
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(loadChats()[0].messages).toHaveLength(2);
  click("Clear");
  expect(loadChats()[0].messages).toHaveLength(0);
});

it("keeps the original prompt editable after a failed provider call", async () => {
  setupChat(false);
  studioApi(() => new Response("Quota reached", { status: 429 }));
  await openPage(<Chat />);
  send("Tell me a joke");
  await waitFor(() => expect(loadChats()[0].messages[1].content).toBe("Quota reached"));
  click("Edit");
  expect(screen.getByDisplayValue("Tell me a joke")).toBeTruthy();
});

it("uses a local plan when the planner fails and waits for approval", async () => {
  const requests = studioApi();
  await openPage(<Chat />);
  send("Research, design and implement a landing page in React with a registration form.");
  await screen.findByText("Review agent steps");
  expect(requests).toHaveLength(0);
  click("Cancel");
  expect(screen.queryByText("Review agent steps")).toBeNull();
  expect(requests).toHaveLength(0);
});

it("stops disabled image generation before calling a provider", async () => {
  const settings = structuredClone(loadSettings());
  settings.imageGeneration.enabled = false;
  saveSettings(settings);
  studioApi();
  await openPage(<Chat />);
  expect(screen.queryByRole("tab", { name: "Image" })).toBeNull();
  expect(vi.mocked(fetch).mock.calls.some(([url]) => url === "/api/generate-image")).toBe(false);
});

it("routes image prompts to the image endpoint only", async () => {
  const settings = structuredClone(loadSettings());
  settings.imageGeneration.enabled = true;
  saveSettings(settings);
  const requests = studioApi();
  await openPage(<Chat />);
  fireEvent.click(await screen.findByRole("tab", { name: "Image" }));
  change(screen.getByPlaceholderText(/Describe the image/), "A tree");
  fireEvent.click(screen.getByTitle("Generate"));
  await waitFor(() => expect(loadChats()[0].messages.at(-1)?.content).toContain("Image complete"));
  expect(requests).toHaveLength(0);
});

it("saves replacement keys only to the server while persisting browser preferences", async () => {
  studioApi();
  await openPage(<Settings />);
  const field = await screen.findByPlaceholderText(/Leave blank to keep/);
  change(field, "fixture-only");
  fireEvent.click(screen.getByLabelText("Streaming"));
  click("Save settings");
  await screen.findByText(/Keys saved on this computer/);
  const body = vi.mocked(fetch).mock.calls.find(([url, init]) => url === "/api/keys" && init?.method === "POST")?.[1]?.body;
  expect(JSON.parse(String(body))).toEqual({ keys: { openai: "fixture-only" } });
  expect(localStorage.getItem(SETTINGS_KEY)).not.toContain("fixture-only");
  expect(loadSettings().streaming).toBe(false);
  click("Refresh available models");
  await screen.findByText(/2 models available/);
  click("Reset");
  expect(loadSettings().streaming).toBe(true);
});

it("shows a read-only settings state when key status is unavailable", async () => {
  await openPage(<Settings />);
  expect(await screen.findByText(/Unable to check provider keys/)).toBeTruthy();
  expect((screen.getByPlaceholderText("Managed on the server") as HTMLInputElement).disabled).toBe(true);
  click("Refresh status");
  expect(await screen.findByText(/Try again/)).toBeTruthy();
});
it("adds, renames and removes a custom instruction profile", async () => {
  studioApi();
  await openPage(<Settings />);
  click("Add");
  change(screen.getByDisplayValue("New profile"), "Editorial");
  click("Save settings");
  await screen.findByText("Preferences saved in this browser.");
  const profiles = loadSettings().instructionProfiles;
  expect(profiles.filter(profile => profile.active).map(profile => profile.name)).toEqual(["Editorial"]);
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" }).at(-1)!);
  click("Save settings");
  await waitFor(() => expect(loadSettings().instructionProfiles.some(p => p.name === "Editorial")).toBe(false));
});

it("renders structured replies with readable headings, lists, table headers and code", async () => {
  setupChat();
  const text = [
    "# Review", "## Findings", "### Checks", "#### Actions", "Tasks: 1. Build", "2. Test",
    "", "- Report", "", "> Ready", "", "| Task | State |", "| --- | --- |", "| CI | Passing |",
    "", "Use `npm test`", "", "```ts", "const count = 1;", "```",
  ].join("\n");
  studioApi(() => new Response(text));
  await openPage(<Chat />);
  send("Review this");
  await screen.findByRole("heading", { name: "Review", level: 1 });
  expect(screen.getByRole("heading", { name: "Actions", level: 4 })).toBeTruthy();
  expect(screen.getByRole("columnheader", { name: "State" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "Passing" })).toBeTruthy();
  expect(screen.getByText("Test").closest("ol")).toBeTruthy();
  expect(screen.getByText("Report").closest("ul")).toBeTruthy();
  expect(screen.getByText("Ready", { selector: "blockquote p" })).toBeTruthy();
  expect(screen.getByText("const count = 1;").closest("pre")).toBeTruthy();
  expect(screen.getByText("npm test").tagName).toBe("CODE");
});
it("imports a text instruction, activates only that profile and persists its content", async () => {
  studioApi();
  const view = await openPage(<Settings />);
  fireEvent.change(view.container.querySelector('input[type="file"]')!, {
    target: { files: [new File(["Write short answers."], "Review.md", { type: "text/markdown" })] },
  });
  await screen.findByDisplayValue("Review");
  click("Save settings");
  await screen.findByText("Preferences saved in this browser.");
  expect(loadSettings().instructionProfiles.filter(profile => profile.active))
    .toMatchObject([{ name: "Review", content: "Write short answers." }]);
});

it("preserves the first conversation when starting another and selecting it again", async () => {
  setupChat();
  studioApi();
  history.replaceState(null, "", "/chat");
  await openPage(<Chat />);
  send("First message");
  await waitFor(() => expect(loadChats()[0].messages[1]?.content).toBe("Reviewed draft"));
  const first = loadChats()[0];
  click("New conversation");
  expect(loadChats()).toHaveLength(2);
  expect(loadChats()[0].messages).toHaveLength(0);
  click(/Open First message chat history/);
  expect((await screen.findAllByText("Reviewed draft")).length).toBeGreaterThan(0);
  expect(loadChats().find(chat => chat.id === first.id)?.messages).toEqual(first.messages);
});
