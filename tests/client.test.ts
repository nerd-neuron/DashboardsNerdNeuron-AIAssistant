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

  it("a chat the server named (a club's invitation page) is the one read, resumed and written to", async () => {
    const named = { ...config, conversationId: "c-club" };
    const fetchMock = vi.fn(async (url: string) =>
      String(url).includes("/chat/stream/")
        ? new Response(streamOf('data: {"type":"done"}\n\n'), { status: 200 })
        : new Response(JSON.stringify({ status: "success", ran: false, conversation_id: "c-club" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const api = new AssistantApi(() => named);
    await api.conversation();
    await api.resume();
    await api.sendMessage("Hi", {}, () => undefined);
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][0]).toContain("/agent-mode/assistant/conversation/?limit=30&conversation=c-club");
    expect(JSON.parse(String(calls[1][1].body)).conversation_id).toBe("c-club");
    expect(JSON.parse(String(calls[2][1].body)).conversation_id).toBe("c-club");
  });

  it("refuses to call without a token", async () => {
    const api = new AssistantApi(() => ({ ...config, getAccessToken: () => null }));
    await expect(api.plan()).rejects.toThrow("signed in");
  });
});
