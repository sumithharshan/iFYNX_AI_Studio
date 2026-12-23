import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  chatPost: vi.fn(),
}));

vi.mock("../app/api/chat/route", () => ({
  POST: mocks.chatPost,
}));

import { POST } from "../app/api/test-provider/route";

describe("test provider route", () => {
  beforeEach(() => {
    mocks.chatPost.mockReset();
  });

  it("invokes the local chat handler without a loopback HTTP request", async () => {
    mocks.chatPost.mockResolvedValue(Response.json({ content: "OK" }));
    const request = new Request("http://127.0.0.1:3000/api/test-provider", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "kimi", model: "kimi-k3", apiKey: "test-key" }),
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(mocks.chatPost).toHaveBeenCalledOnce();

    const internalRequest = mocks.chatPost.mock.calls[0][0] as Request;
    expect(new URL(internalRequest.url).pathname).toBe("/api/chat");
    await expect(internalRequest.json()).resolves.toMatchObject({
      provider: "kimi",
      model: "kimi-k3",
      messages: [{ role: "user", content: "Reply with OK only." }],
    });
  });

  it("forwards chat-handler failures to Settings", async () => {
    mocks.chatPost.mockResolvedValue(new Response("Missing kimi API key.", { status: 400 }));
    const request = new Request("http://localhost:3000/api/test-provider", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "kimi", model: "kimi-k3", apiKey: "" }),
    });

    const response = await POST(request);

    expect(response.status).toBe(400);
    expect(await response.text()).toBe("Missing kimi API key.");
  });
});
