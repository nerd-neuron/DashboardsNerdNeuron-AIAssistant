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
    let first: Promise<void> = Promise.resolve();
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
});
