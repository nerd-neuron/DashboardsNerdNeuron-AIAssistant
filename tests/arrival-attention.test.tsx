import { act, renderHook, render, waitFor, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useLatestArrival } from "../src/components/message-list";
import { useArrivalCue, type NewMessageCue } from "../src/components/new-message-cue";
import type { AssistantMessage } from "../src/types";

function msg(id: string, role: AssistantMessage["role"] = "assistant", extra: Partial<AssistantMessage> = {}): AssistantMessage {
  return { id, role, content: `Message ${id}`, created_at: new Date().toISOString(), seq: 1, ...extra } as AssistantMessage;
}

const system = (id: string) => msg(id, "user", { sender: { source: "system", name: "Country Club" } as never });

describe("her newest message that arrived", () => {
  type Props = { list: AssistantMessage[]; ready: boolean; loads: number };
  const hook = (initial: Props) =>
    renderHook(({ list, ready, loads }: Props) => useLatestArrival(list, ready, loads), { initialProps: initial });

  it("is never history: what was there when it opened, nor a whole read", () => {
    const { result, rerender } = hook({ list: [msg("h1"), msg("h2")], ready: true, loads: 1 });
    expect(result.current).toBeNull();
    rerender({ list: [msg("h1"), msg("h2"), msg("r1")], ready: true, loads: 2 });
    expect(result.current).toBeNull();
  });

  it("is each new message of hers — words or a card — and a newer one takes over", () => {
    const { result, rerender } = hook({ list: [msg("h1")], ready: true, loads: 1 });
    rerender({ list: [msg("h1"), msg("a1")], ready: true, loads: 1 });
    expect(result.current).toBe("a1");
    const card = msg("c1", "tool", { content: "", blocks: [{ type: "questions" }] as never });
    rerender({ list: [msg("h1"), msg("a1"), card], ready: true, loads: 1 });
    expect(result.current).toBe("c1");
  });

  it("is never the person's own words, a line from the system, or a row that draws nothing", () => {
    const { result, rerender } = hook({ list: [msg("h1")], ready: true, loads: 1 });
    rerender({ list: [msg("h1"), msg("a1")], ready: true, loads: 1 });
    const silent = msg("t1", "assistant", { content: "" });
    rerender({ list: [msg("h1"), msg("a1"), msg("u1", "user"), system("s1"), silent], ready: true, loads: 1 });
    expect(result.current).toBe("a1");
  });

  it("is not older history loaded above, but is a held message let go between known ones", () => {
    const { result, rerender } = hook({ list: [msg("h1"), msg("h2")], ready: true, loads: 1 });
    rerender({ list: [msg("old"), msg("h1"), msg("h2")], ready: true, loads: 1 });
    expect(result.current).toBeNull();
    rerender({ list: [msg("old"), msg("h1"), msg("held"), msg("h2")], ready: true, loads: 1 });
    expect(result.current).toBe("held");
  });

  it("stays on the newest when an older held message is let go after it", () => {
    const { result, rerender } = hook({ list: [msg("h1")], ready: true, loads: 1 });
    rerender({ list: [msg("h1"), msg("a2")], ready: true, loads: 1 });
    rerender({ list: [msg("h1"), msg("a1"), msg("a2")], ready: true, loads: 1 });
    expect(result.current).toBe("a2");
  });
});

describe("the cue the pane draws", () => {
  type Props = { host?: NewMessageCue; enabled: boolean };
  const hook = (initial: Props) =>
    renderHook(({ host, enabled }: Props) => useArrivalCue(host, enabled), { initialProps: initial });

  it("is nothing new while off, and a message that arrived meanwhile is never lit later", () => {
    const { result, rerender } = hook({ enabled: false });
    act(() => result.current.onArrival("a1"));
    expect(result.current.cue).toBeUndefined();
    rerender({ enabled: true });
    expect(result.current.cue).toBeUndefined();
  });

  it("is each arrival while on, moves to a newer one, and goes when seen", () => {
    const { result } = hook({ enabled: true });
    act(() => result.current.onArrival("a1"));
    expect(result.current.cue?.messageId).toBe("a1");
    act(() => result.current.onArrival("a2"));
    expect(result.current.cue?.messageId).toBe("a2");
    act(() => result.current.cue?.onSeen("a2"));
    expect(result.current.cue).toBeUndefined();
  });

  it("is the host's until something newer arrives; seeing that one is seeing the host's too", () => {
    const onSeen = vi.fn();
    const host = { messageId: "h1", onSeen };
    const { result, rerender } = hook({ host, enabled: true });
    expect(result.current.cue).toBe(host);
    act(() => result.current.onArrival("a1"));
    expect(result.current.cue?.messageId).toBe("a1");
    act(() => result.current.cue?.onSeen("a1"));
    expect(onSeen).toHaveBeenCalledWith("h1");
    rerender({ host: { messageId: "h2", onSeen }, enabled: true });
    expect(result.current.cue?.messageId).toBe("h2");
  });

  it("drops what it had when turned off (her pane on the whole screen)", () => {
    const { result, rerender } = hook({ enabled: true });
    act(() => result.current.onArrival("a1"));
    rerender({ enabled: false });
    expect(result.current.cue).toBeUndefined();
  });
});

// ——— The pane itself, with messages arriving over the socket.

let push: ((event: object) => void) | null = null;
const api = {
  conversation: vi.fn(async () => ({
    conversation_id: "c-1",
    conversation: { id: "c-1", last_seq: 1 },
    messages: [msg("history")],
    has_more: false,
  })),
  resume: vi.fn(async () => ({ status: "success", ran: false })),
  resumeTurn: vi.fn(),
  tasks: vi.fn(async () => null),
  sendMessage: vi.fn(),
  resolveApproval: vi.fn(),
  completeTask: vi.fn(),
  socketUrl: vi.fn(async () => null),
};
vi.mock("../src/api/client", () => ({ AssistantApi: vi.fn(() => api), AssistantApiError: class extends Error {} }));
vi.mock("../src/api/realtime", () => ({
  AssistantRealtime: vi.fn((_api: unknown, _id: string, onEvent: (event: object) => void) => {
    push = onEvent;
    return { connect: vi.fn(async () => undefined), close: vi.fn() };
  }),
}));

import { AssistantPane } from "../src/components/assistant-pane";
import { AssistantProvider } from "../src/context";
import { ATTENTION_ATTR } from "../src/hooks/use-message-attention";

const config = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t" };

function lit(container: HTMLElement): string[] {
  return [...container.querySelectorAll(`[${ATTENTION_ATTR}]`)].map(
    (frame) => frame.closest("[data-row-key]")?.getAttribute("data-row-key") ?? "",
  );
}

async function arrive(message: AssistantMessage) {
  await act(async () => push?.({ type: "message", message }));
}

describe("the pane with attention on every new message", () => {
  beforeEach(() => {
    push = null;
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  function mount(variant: "docked" | "stage" = "docked") {
    const { container } = render(
      <AssistantProvider config={config}>
        <AssistantPane attentionOnNewMessages variant={variant} />
      </AssistantProvider>,
    );
    return container;
  }

  it("lights each new message of hers in turn, never history, and stops on a touch", async () => {
    const container = mount();
    await waitFor(() => expect(push).not.toBeNull());
    await waitFor(() => expect(container.querySelector("[data-row-key='history']")).not.toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(lit(container)).toEqual([]);

    await arrive(msg("a1"));
    await waitFor(() => expect(lit(container)).toEqual(["a1"]));

    await arrive(system("s1"));
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(lit(container)).toEqual(["a1"]);

    await arrive(msg("a2"));
    await waitFor(() => expect(lit(container)).toEqual(["a2"]));

    await new Promise((resolve) => setTimeout(resolve, 750));
    const pane = container.querySelector("[data-slot='assistant-pane']") as HTMLElement;
    fireEvent.pointerDown(pane);
    await waitFor(() => expect(lit(container)).toEqual([]));
  });

  it("lights nothing while she has the whole screen", async () => {
    const container = mount("stage");
    await waitFor(() => expect(push).not.toBeNull());
    await waitFor(() => expect(container.querySelector("[data-row-key='history']")).not.toBeNull());
    await arrive(msg("a1"));
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(lit(container)).toEqual([]);
  });
});
