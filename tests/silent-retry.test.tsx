import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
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
  AssistantApiError: class extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
}));
vi.mock("../src/api/realtime", () => ({
  AssistantRealtime: vi.fn(() => ({ connect: vi.fn(async () => undefined), close: vi.fn() })),
}));

import { AssistantApiError } from "../src/api/client";
import { Composer } from "../src/components/composer";
import { MessageList } from "../src/components/message-list";
import { AssistantProvider, useAssistant } from "../src/context";
import { isMeaningfulRefusal, useAssistantController } from "../src/state/use-assistant-controller";
import type { AssistantConfig, AssistantMessage } from "../src/types";

const config: AssistantConfig = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t" };
const loaded = { conversation_id: "c-1", conversation: { id: "c-1", last_seq: 0 }, messages: [], has_more: false };
const refusal = (message: string, status: number) => new (AssistantApiError as unknown as new (m: string, s: number) => Error)(message, status);

async function booted() {
  const hook = renderHook(() => useAssistantController(config));
  await waitFor(() => expect(api.resume).toHaveBeenCalled());
  await waitFor(() => expect(hook.result.current.busy).toBe(false));
  return hook;
}

const userBubbles = (messages: AssistantMessage[]) => messages.filter((m) => m.role === "user");

describe("a message that fails on a blip", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.sendMessage.mockReset();
    vi.useRealTimers();
    api.conversation.mockResolvedValue(loaded);
  });

  it("is sent again in silence, under the same key, with the same answer — one bubble, no error", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const keys: string[] = [];
    const extrasSeen: unknown[] = [];
    api.sendMessage
      .mockImplementationOnce(async (_t: string, extras: { idempotencyKey: string }) => {
        keys.push(extras.idempotencyKey);
        extrasSeen.push(extras);
        throw refusal("Something went wrong (502).", 502);
      })
      .mockImplementationOnce(async (_t: string, extras: { idempotencyKey: string }, onEvent: (e: object) => void) => {
        keys.push(extras.idempotencyKey);
        extrasSeen.push(extras);
        // The turn stopped on the server after keeping the message: tried again too.
        onEvent({
          type: "user_message",
          message: { id: "m-1", role: "user", content: "Let's start", idempotency_key: extras.idempotencyKey, created_at: "2026-10-25T10:00:00Z", seq: 4 },
        });
        onEvent({ type: "error", message: "The assistant stopped unexpectedly." });
      })
      .mockImplementationOnce(async (_t: string, extras: { idempotencyKey: string }, onEvent: (e: object) => void) => {
        keys.push(extras.idempotencyKey);
        extrasSeen.push(extras);
        onEvent({
          type: "user_message",
          message: { id: "m-1", role: "user", content: "Let's start", idempotency_key: extras.idempotencyKey, created_at: "2026-10-25T10:00:00Z", seq: 4 },
        });
        onEvent({ type: "done" });
      });
    const { result } = await booted();
    const answers = { messageId: "q-1", requestId: "r-1", answers: { go: { selected: ["start"] } } };
    let sent: boolean | void = undefined;
    await act(async () => {
      const pending = result.current.send("Let's start", { answers });
      // While it retries, nothing but "Sending…": no error, no "Not sent".
      await vi.advanceTimersByTimeAsync(100);
      expect(result.current.error).toBeNull();
      expect(userBubbles(result.current.messages).some((m) => m.failed)).toBe(false);
      await vi.advanceTimersByTimeAsync(6000);
      sent = await pending;
    });
    expect(sent).toBe(true);
    expect(api.sendMessage).toHaveBeenCalledTimes(3);
    expect(new Set(keys).size).toBe(1);
    expect(extrasSeen.every((extras) => (extras as { answers: unknown }).answers === answers)).toBe(true);
    expect(result.current.error).toBeNull();
    expect(userBubbles(result.current.messages)).toHaveLength(1);
  });

  it("shows a refusal with its reason at once, and does not send it again", async () => {
    api.sendMessage.mockRejectedValue(refusal("message: This field may not be blank.", 400));
    const { result } = await booted();
    await act(async () => {
      await result.current.send("hello");
    });
    expect(api.sendMessage).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBe("message: This field may not be blank.");
    expect(userBubbles(result.current.messages)[0].failed).toBe(true);
  });

  it("shows 'Not sent' only once every attempt failed, and its retry is the same bubble under the same key", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const keys: string[] = [];
    api.sendMessage.mockImplementation(async (_t: string, extras: { idempotencyKey: string }) => {
      keys.push(extras.idempotencyKey);
      throw refusal("Something went wrong (503).", 503);
    });
    const { result } = await booted();
    const answers = { messageId: "q-1", requestId: "r-1", answers: { go: { selected: ["start"] } } };
    await act(async () => {
      const pending = result.current.send("Let's start", { answers });
      await vi.advanceTimersByTimeAsync(6000);
      await pending;
    });
    expect(api.sendMessage).toHaveBeenCalledTimes(4);
    expect(result.current.error).toBe("Something went wrong (503).");
    const failed = userBubbles(result.current.messages);
    expect(failed).toHaveLength(1);
    expect(failed[0].failed).toBe(true);

    api.sendMessage.mockReset();
    api.sendMessage.mockImplementation(async (_t: string, extras: { idempotencyKey: string; answers: unknown }, onEvent: (e: object) => void) => {
      keys.push(extras.idempotencyKey);
      expect(extras.answers).toBe(answers);
      onEvent({
        type: "user_message",
        message: { id: "m-1", role: "user", content: "Let's start", idempotency_key: extras.idempotencyKey, created_at: "2026-10-25T10:00:00Z", seq: 4 },
      });
      onEvent({ type: "done" });
    });
    await act(async () => {
      await result.current.resend(failed[0]);
    });
    expect(new Set(keys).size).toBe(1);
    expect(userBubbles(result.current.messages)).toHaveLength(1);
    expect(userBubbles(result.current.messages)[0].failed).toBeFalsy();
    expect(result.current.error).toBeNull();
  });

  it("asks again for a message the server kept but never answered under the key it was kept with", async () => {
    api.sendMessage.mockResolvedValue(undefined);
    const { result } = await booted();
    const kept: AssistantMessage = { id: "m-9", role: "user", content: "Let's start", idempotency_key: "k-9", created_at: "2026-10-25T10:00:00Z", seq: 9 };
    await act(async () => {
      await result.current.resend(kept);
    });
    expect(api.sendMessage).toHaveBeenCalledTimes(1);
    expect(api.sendMessage.mock.calls[0][1]).toMatchObject({ idempotencyKey: "k-9" });
    expect(userBubbles(result.current.messages)).toHaveLength(0);
  });

  it("shows a refusal the server streamed before keeping the message, without trying again", async () => {
    api.sendMessage.mockImplementation(async (_t: string, _e: unknown, onEvent: (e: object) => void) => {
      onEvent({ type: "error", message: "Message is too long (8000 characters max)." });
      onEvent({ type: "done" });
    });
    const { result } = await booted();
    await act(async () => {
      await result.current.send("x".repeat(9000));
    });
    expect(api.sendMessage).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBe("Message is too long (8000 characters max).");
  });

  it("does not offer 'Ask again' for a message whose answer the server holds for the page", async () => {
    api.sendMessage.mockImplementation(async (_t: string, extras: { idempotencyKey: string }, onEvent: (e: object) => void) => {
      onEvent({
        type: "user_message",
        message: { id: "m-1", role: "user", content: "Let's start", idempotency_key: extras.idempotencyKey, created_at: "2026-10-25T10:00:00Z", seq: 4 },
      });
      onEvent({ type: "done", answer_held: true });
    });
    let send: (text: string) => Promise<unknown> = async () => undefined;
    function Grab() {
      send = useAssistant().send;
      return null;
    }
    render(
      <AssistantProvider config={config}>
        <Grab />
        <MessageList />
      </AssistantProvider>,
    );
    await waitFor(() => expect(api.resume).toHaveBeenCalled());
    await act(async () => {
      await send("Let's start");
    });
    expect(screen.getByText("Let's start")).toBeTruthy();
    expect(document.querySelector("[data-slot='assistant-unanswered']")).toBeNull();
  });

  it("tells a refusal to show from a blip to try again", () => {
    expect(isMeaningfulRefusal(refusal("No access", 403))).toBe(true);
    expect(isMeaningfulRefusal(refusal("Conflict", 409))).toBe(true);
    expect(isMeaningfulRefusal(refusal("Slow down", 429))).toBe(false);
    expect(isMeaningfulRefusal(refusal("Timeout", 408))).toBe(false);
    expect(isMeaningfulRefusal(refusal("Bad gateway", 502))).toBe(false);
    expect(isMeaningfulRefusal(new TypeError("Failed to fetch"))).toBe(false);
  });
});

describe("an answer being written, held by the host", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.conversation.mockResolvedValue(loaded);
  });

  it("shows only that she is thinking while held, and the words once let go", async () => {
    let finish: () => void = () => undefined;
    api.sendMessage.mockImplementation(
      (_t: string, _e: unknown, onEvent: (e: object) => void) =>
        new Promise<void>((resolve) => {
          onEvent({ type: "text_delta", delta: "Your computer is on its way" });
          finish = resolve;
        }),
    );
    let send: (text: string) => Promise<unknown> = async () => undefined;
    function Grab() {
      send = useAssistant().send;
      return null;
    }
    const view = render(
      <AssistantProvider config={config}>
        <Grab />
        <MessageList holdStreaming />
      </AssistantProvider>,
    );
    await waitFor(() => expect(api.resume).toHaveBeenCalled());
    await act(async () => {
      void send("Let's start");
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByText(/Your computer is on its way/)).toBeNull();
    expect(document.querySelector("[data-slot='assistant-thinking']")).not.toBeNull();
    view.rerender(
      <AssistantProvider config={config}>
        <Grab />
        <MessageList />
      </AssistantProvider>,
    );
    await waitFor(() => expect(document.querySelector("[data-ada-live]")?.textContent ?? "").toMatch(/Your/));
    await act(async () => finish());
  });
});

describe("send blocked with a reason", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    api.conversation.mockResolvedValue(loaded);
    api.sendMessage.mockResolvedValue(undefined);
  });

  function mount(reason: string | null) {
    return render(
      <AssistantProvider config={config}>
        <Composer sendBlockedReason={reason} tasks={false} />
      </AssistantProvider>,
    );
  }

  it("lets them type, keeps the draft on Send, says why above Send, and sends once the block is lifted", async () => {
    const view = mount("Wait a moment while your tab is being built");
    await waitFor(() => expect(api.resume).toHaveBeenCalled());
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "What next?" } });
    expect(screen.queryByText("Wait a moment while your tab is being built")).toBeNull();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(screen.getByText("Wait a moment while your tab is being built")).toBeTruthy();
    expect((box as HTMLTextAreaElement).value).toBe("What next?");
    expect(api.sendMessage).not.toHaveBeenCalled();

    view.rerender(
      <AssistantProvider config={config}>
        <Composer sendBlockedReason={null} tasks={false} />
      </AssistantProvider>,
    );
    expect(screen.queryByText("Wait a moment while your tab is being built")).toBeNull();
    await act(async () => {
      fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    });
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledTimes(1));
    expect(api.sendMessage.mock.calls[0][0]).toBe("What next?");
  });
});
