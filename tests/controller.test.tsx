import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = {
  conversation: vi.fn(),
  resume: vi.fn(async () => ({ status: "success", ran: false })),
  resumeTurn: vi.fn(),
  tasks: vi.fn(async () => null),
  sendMessage: vi.fn(),
  resolveApproval: vi.fn(),
  completeTask: vi.fn(),
  socketUrl: vi.fn(async () => null),
};

vi.mock("../src/api/client", () => ({
  AssistantApi: vi.fn(() => api),
  AssistantApiError: class extends Error {},
}));
vi.mock("../src/api/realtime", () => ({
  AssistantRealtime: vi.fn(() => ({ connect: vi.fn(async () => undefined), close: vi.fn() })),
}));

import { useAssistantController } from "../src/state/use-assistant-controller";
import type { AssistantConfig } from "../src/types";

const config: AssistantConfig = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t" };
const loaded = { conversation_id: "c-1", conversation: { id: "c-1", last_seq: 0 }, messages: [], has_more: false };

describe("the controller", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("tells the page something may have changed once each turn is over — a tool, or a card the server answered", async () => {
    api.conversation.mockResolvedValue(loaded);
    const onDataChanged = vi.fn();
    const turn = (events: object[]) =>
      api.sendMessage.mockImplementationOnce(async (_text: string, _extras: unknown, onEvent: (event: object) => void) => {
        for (const event of events) onEvent(event);
      });
    const { result } = renderHook(() => useAssistantController({ ...config, onDataChanged }));
    await waitFor(() => expect(result.current.ready).toBe(true));
    await waitFor(() => expect(result.current.busy).toBe(false));
    const tool = { id: "t1", role: "tool", content: "{}", created_at: "2026-10-15T12:00:00Z", tool_name: "linkedin_post_decide" };
    turn([{ type: "tool_result", message: tool }, { type: "done" }]);
    await act(async () => {
      await result.current.send("Please approve it");
    });
    expect(onDataChanged).toHaveBeenCalledWith("write");
    onDataChanged.mockClear();
    turn([{ type: "done" }]);
    await act(async () => {
      await result.current.send("Approve");
    });
    expect(onDataChanged).toHaveBeenCalledWith("write");
  });

  it("says the conversation did not load, instead of greeting a returning person as new, and can try again", async () => {
    api.conversation.mockRejectedValueOnce(new Error("502")).mockResolvedValue(loaded);
    const { result } = renderHook(() => useAssistantController(config));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.loadFailed).toBe(true);
    act(() => result.current.retry());
    // `retry` clears `loadFailed` and `ready` at once; `ready` returns only when the reload lands.
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.loadFailed).toBe(false);
    expect(api.conversation).toHaveBeenCalledTimes(2);
  });

  it("runs one turn at a time, even when the second send comes from a callback drawn earlier", async () => {
    api.conversation.mockResolvedValue(loaded);
    let finish: () => void = () => undefined;
    api.sendMessage.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useAssistantController(config));
    await waitFor(() => expect(result.current.busy).toBe(false));
    await waitFor(() => expect(api.resume).toHaveBeenCalled());
    await waitFor(() => expect(result.current.busy).toBe(false));
    const staleSend = result.current.send;
    let first: Promise<boolean | void> = Promise.resolve();
    act(() => {
      first = staleSend("Open B and tell me who is coming");
    });
    await act(async () => {
      await staleSend("Who is coming to the breakfast?");
    });
    expect(api.sendMessage).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
      await first;
    });
    expect(result.current.busy).toBe(false);
  });

  it("a stream cut mid-answer is not a message that did not go through: the server kept it, and the turn is finished", async () => {
    let key = "";
    api.sendMessage.mockImplementation(async (_text: string, extras: { idempotencyKey: string }) => {
      key = extras.idempotencyKey;
      throw new TypeError("network error");
    });
    api.conversation.mockImplementation(async () =>
      key
        ? {
            ...loaded,
            resumable: true,
            messages: [{ id: "m-1", role: "user", content: "I run partnerships", idempotency_key: key, created_at: "2026-10-14T17:30:00Z", seq: 1 }],
          }
        : loaded,
    );
    const { result } = renderHook(() => useAssistantController(config));
    await waitFor(() => expect(api.resume).toHaveBeenCalled());
    await waitFor(() => expect(result.current.busy).toBe(false));
    await act(async () => {
      await result.current.send("I run partnerships");
    });
    expect(result.current.error).toBeNull();
    expect(api.resumeTurn).toHaveBeenCalledWith("c-1", expect.any(Function));
    expect(result.current.messages.filter((m) => m.role === "user")).toHaveLength(1);
    expect(result.current.messages[0].failed).toBeFalsy();
  });

  it("a message the server never got still says so", async () => {
    api.conversation.mockResolvedValue(loaded);
    api.sendMessage.mockRejectedValue(new TypeError("network error"));
    const { result } = renderHook(() => useAssistantController(config));
    await waitFor(() => expect(api.resume).toHaveBeenCalled());
    await waitFor(() => expect(result.current.busy).toBe(false));
    // It is tried again in silence first (`SEND_RETRY_MS`); only then does it say so.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await act(async () => {
      const pending = result.current.send("hello");
      await vi.advanceTimersByTimeAsync(6000);
      await pending;
    });
    vi.useRealTimers();
    expect(api.sendMessage).toHaveBeenCalledTimes(4);
    expect(result.current.error).toBe("The message did not go through.");
    expect(api.resumeTurn).not.toHaveBeenCalled();
  });
});
