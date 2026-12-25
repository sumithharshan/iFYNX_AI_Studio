// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import AgentCollaboration, { type CollabEvent } from "../components/AgentCollaboration";
import FutureWorkspacePage from "../components/FutureWorkspacePage";
import Home from "../app/page";
import LoginPage from "../app/login/page";
import RootLayout, { metadata } from "../app/layout";
import { BRAND } from "../lib/brand";

const session = vi.hoisted(() => ({ enabled: vi.fn(), user: vi.fn() }));
vi.mock("../lib/supabase/config", () => ({ isSaaSEnabled: session.enabled }));
vi.mock("../lib/supabase/server", () => ({ getCurrentUser: session.user }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error("Redirect " + path); },
}));
vi.mock("next/font/google", () => ({ Inter: () => ({ className: "inter", variable: "font" }) }));
vi.mock("../components/AuthForm", () => ({
  default: ({ next }: { next: string }) => <form aria-label="Sign in" data-next={next} />,
}));
vi.mock("../components/Sidebar", () => ({ default: () => null }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("serves the branded document and sends the home route to chat", () => {
  const html = renderToStaticMarkup(<RootLayout><main>Studio workspace</main></RootLayout>);
  expect(html).toContain('lang="en"');
  expect(html).toContain("<main>Studio workspace</main>");
  expect(metadata.title).toBe(BRAND.productName);
  expect(Home).toThrow("Redirect /chat");
});

const login = () => LoginPage({ searchParams: Promise.resolve({ next: "/settings" }) });

it("skips the login form and session lookup in local mode", async () => {
  session.enabled.mockReturnValue(false);
  await expect(login()).rejects.toThrow("Redirect /chat");
  expect(session.user).not.toHaveBeenCalled();
});

it("keeps the intended destination for guests and redirects existing members", async () => {
  session.enabled.mockReturnValue(true);
  session.user.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "member" });
  render(await login());
  expect(screen.getByRole("heading", { name: "Welcome back" })).toBeTruthy();
  expect(screen.getByRole("form").getAttribute("data-next")).toBe("/settings");
  await expect(login()).rejects.toThrow("Redirect /chat");
});

it("shows one node per participant and only draws handoffs when the agent changes", () => {
  const event: CollabEvent = {
    id: "1", agent: "user", role: "user", status: "done", content: "Plan a release",
    createdAt: "2026-01-01T00:00:00Z",
  };
  const planner: CollabEvent = {
    ...event, id: "2", agent: "planner", role: "assistant", content: "Inspect tests",
    provider: "openai", model: "planner-model",
  };
  const next: CollabEvent = { ...planner, id: "3", content: "", status: "pending" };
  const { container, rerender } = render(<AgentCollaboration events={[event, planner, next]} />);
  expect(container.querySelectorAll("svg circle")).toHaveLength(2);
  expect(screen.getAllByText("(handoff)")).toHaveLength(1);
  expect(screen.getByText("(waiting...)")).toBeTruthy();

  rerender(<AgentCollaboration events={[event, planner, { ...next, agent: "code", status: "streaming", content: "Writing checks" }]} />);
  expect(screen.getAllByText("(handoff)")).toHaveLength(2);
  expect(screen.queryByText("(waiting...)")).toBeNull();
  expect(screen.getByText("Writing checks")).toBeTruthy();
  expect(screen.getByText("streaming")).toBeTruthy();
});

it("labels planned features and offers a working route back to chat", () => {
  render(<FutureWorkspacePage
    eyebrow="Workspace" title="Tools" description="Upcoming tools" metric="2" metricLabel="Modules"
    cards={[
      { title: "Insights", meta: "Usage", description: "View trends", accent: "cyan" },
      { title: "Reports", meta: "Export", description: "Share results", accent: "indigo" },
    ]}
  />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Tools");
  expect(screen.getByRole("link", { name: "Open studio chat" }).getAttribute("href")).toBe("/chat");
  const cards = screen.getAllByRole("article");
  expect(cards.map(card => within(card).getByRole("heading").textContent)).toEqual(["Insights", "Reports"]);
  for (const card of cards) expect(within(card).getByText("Planned")).toBeTruthy();
});
