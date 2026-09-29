import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AssistantRealtime } from "../src/api/realtime";
import type { AssistantApi } from "../src/api/client";

class FakeSocket {
  static opened: FakeSocket[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((raw: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.opened.push(this);
  }
  send() {}
  close() {
    this.onclose?.();
  }
}

describe("the live channel", () => {
  beforeEach(() => {
    FakeSocket.opened = [];
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("opens nothing when it was closed while the token was being read", async () => {
    let release: (url: string) => void = () => undefined;
    const api = { socketUrl: () => new Promise<string>((resolve) => (release = resolve)) } as unknown as AssistantApi;
    const channel = new AssistantRealtime(api, "c-1", () => undefined);
    const connecting = channel.connect();
    channel.close();
    release("ws://x/?token=t");
    await connecting;
    expect(FakeSocket.opened).toHaveLength(0);
  });

  it("tries again when there is no token for a moment, instead of going quiet for good", async () => {
    const socketUrl = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce("ws://x/?token=t");
    const channel = new AssistantRealtime({ socketUrl } as unknown as AssistantApi, "c-1", () => undefined);
    await channel.connect();
    expect(FakeSocket.opened).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(FakeSocket.opened).toHaveLength(1);
    channel.close();
  });

  it("delivers nothing after close", async () => {
    const onEvent = vi.fn();
    const channel = new AssistantRealtime({ socketUrl: async () => "ws://x/?t" } as unknown as AssistantApi, "c-1", onEvent);
    await channel.connect();
    const socket = FakeSocket.opened[0];
    channel.close();
    socket.onmessage?.({ data: JSON.stringify({ type: "message", message: { id: "m", seq: 1 } }) });
    expect(onEvent).not.toHaveBeenCalled();
  });
});
