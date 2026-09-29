import { afterEach, describe, expect, it, vi } from "vitest";

import { AssistantApi } from "../src/api/client";
import type { AssistantConfig, StreamEvent } from "../src/types";

const config: AssistantConfig = {
  clientId: "agm_test",
  apiBaseUrl: "https://api.example.com/",
  getAccessToken: () => "jwt-token",
  getPageContext: () => ({ page: "Brief", focus: { type: "event", id: "e1" } }),
  instructions: "Guide.",
};

function streamOf(text: string): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
}

afterEach(() => vi.restoreAllMocks());

describe("AssistantApi", () => {
  it("carries the client id, the token and the page on every message", async () => {
    const fetchMock = vi.fn(async () => new Response(streamOf('data: {"type":"done"}\n\n'), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const events: StreamEvent[] = [];
    await new AssistantApi(() => config).sendMessage("Hello", { idempotencyKey: "k1" }, (event) => events.push(event));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.example.com/agent-mode/chat/stream/?client_id=agm_test");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer jwt-token");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      message: "Hello",
      idempotency_key: "k1",
      client_instructions: "Guide.",
      page_context: { focus: { id: "e1" } },
    });
    expect(body.conversation_id).toBeUndefined();
    expect(events).toEqual([{ type: "done" }]);
  });

  it("reads tasks for the event in focus and turns an error body into words", async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ detail: "Not yours." }), { status: 404 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(new AssistantApi(() => config).tasks("e1")).rejects.toThrow("Not yours.");
    expect(String(fetchMock.mock.calls[0][0])).toContain("/agent-mode/assistant/tasks/?event=e1&client_id=agm_test");
  });

  it("refuses to call without a token", async () => {
    const api = new AssistantApi(() => ({ ...config, getAccessToken: () => null }));
    await expect(api.plan()).rejects.toThrow("signed in");
  });
});
