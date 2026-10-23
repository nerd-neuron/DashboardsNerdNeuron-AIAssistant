import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
// The socket never delivers: the case the poll is a net for.
vi.mock("../src/api/realtime", () => ({
  AssistantRealtime: vi.fn(() => ({ connect: vi.fn(async () => undefined), close: vi.fn() })),
}));

import { TEXT_CARD_POLL_MS, hasOpenTextCard, useAssistantController } from "../src/state/use-assistant-controller";
import type { AssistantConfig, AssistantMessage } from "../src/types";

const config: AssistantConfig = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t" };
const card = {
  id: "m-card",
  role: "assistant",
  content: "Sent. Reply YES to my text.",
  created_at: "2026-10-22T10:00:00Z",
  seq: 1,
  blocks: [{ type: "sms", replies: { primary: { label: "I replied YES" } } }],
} as unknown as AssistantMessage;
const connected = {
  id: "m-ok",
  role: "assistant",
  content: "We’re connected.",
  created_at: "2026-10-22T10:00:05Z",
  seq: 3,
} as unknown as AssistantMessage;
const cardSpent = { ...card, blocks: undefined } as unknown as AssistantMessage;

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hidden ? "hidden" : "visible") });
}

describe("the open text card", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setHidden(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    setHidden(false);
  });

  it("is the newest assistant message carrying an sms card", () => {
    expect(hasOpenTextCard([card])).toBe(true);
    expect(hasOpenTextCard([card, connected])).toBe(false);
    expect(hasOpenTextCard([cardSpent])).toBe(false);
  });

  it("a working card rewritten in place by the server (same id) is replaced on the next read, with no socket", async () => {
    const wait = {
      id: "m-wait",
      role: "assistant",
      content: "Pairing you with club founders",
      created_at: "2026-10-23T10:00:00Z",
      seq: 1,
      blocks: [{ type: "working", state: "working" }],
    } as unknown as AssistantMessage;
    const people = { ...wait, content: "These are the club founders", blocks: [{ type: "people", people: [] }] };
    expect(hasOpenTextCard([wait])).toBe(true);
    expect(hasOpenTextCard([people as unknown as AssistantMessage])).toBe(false);
    api.conversation.mockResolvedValue({ conversation_id: "c-1", conversation: { id: "c-1", last_seq: 1 }, messages: [wait], has_more: false });
    const { result } = renderHook(() => useAssistantController(config));
    await waitFor(() => expect(result.current.ready).toBe(true));
    await waitFor(() => expect(result.current.busy).toBe(false));
    api.conversation.mockResolvedValue({ conversation_id: "c-1", conversation: { id: "c-1", last_seq: 1 }, messages: [people], has_more: false });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TEXT_CARD_POLL_MS + 50);
    });
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0].content).toBe("These are the club founders");
    expect((result.current.messages[0].blocks as { type: string }[])[0].type).toBe("people");
  });

  it("moves on by itself: the server wrote 'We're connected' and the card is gone, with no press and no socket", async () => {
    const first = { conversation_id: "c-1", conversation: { id: "c-1", last_seq: 1 }, messages: [card], has_more: false };
    api.conversation.mockResolvedValue(first);
    const { result } = renderHook(() => useAssistantController(config));
    await waitFor(() => expect(result.current.ready).toBe(true));
    await waitFor(() => expect(result.current.busy).toBe(false));
    api.conversation.mockClear();

    // Still waiting: it asks again, and nothing changes.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TEXT_CARD_POLL_MS + 50);
    });
    expect(api.conversation).toHaveBeenCalledTimes(1);
    expect(hasOpenTextCard(result.current.messages)).toBe(true);

    // The YES arrives by phone: the card's edit (no blocks) and the new line.
    api.conversation.mockResolvedValue({ ...first, messages: [cardSpent, connected] });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TEXT_CARD_POLL_MS + 50);
    });
    expect(result.current.messages.map((m) => m.id)).toEqual(["m-card", "m-ok"]);
    expect(hasOpenTextCard(result.current.messages)).toBe(false);

    // It stops asking once the card is gone.
    api.conversation.mockClear();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TEXT_CARD_POLL_MS * 3);
    });
    expect(api.conversation).not.toHaveBeenCalled();
  });

  it("does not ask while the tab is hidden", async () => {
    api.conversation.mockResolvedValue({ conversation_id: "c-1", conversation: { id: "c-1", last_seq: 1 }, messages: [card] });
    const { result } = renderHook(() => useAssistantController(config));
    await waitFor(() => expect(result.current.ready).toBe(true));
    await waitFor(() => expect(result.current.busy).toBe(false));
    api.conversation.mockClear();
    setHidden(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TEXT_CARD_POLL_MS * 3);
    });
    expect(api.conversation).not.toHaveBeenCalled();
  });
});
