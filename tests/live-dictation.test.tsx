import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useLiveDictation } from "../src/hooks/use-live-dictation";

class FakeSocket {
  static OPEN = 1;
  static last: FakeSocket;
  readyState = 0;
  sent: { type: string }[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(
    public url: string,
    public protocols: string[],
  ) {
    FakeSocket.last = this;
    queueMicrotask(() => {
      this.readyState = 1;
      this.onopen?.();
    });
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.closed = true;
    this.readyState = 3;
    this.onclose?.();
  }
  say(event: object) {
    this.onmessage?.({ data: JSON.stringify(event) });
  }
}

const track = { stop: vi.fn() };
const api = { transcribeSession: vi.fn(async () => ({ client_secret: "x", model: "m", max_seconds: 300 })) } as never;

beforeEach(() => {
  track.stop.mockClear();
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("AudioWorkletNode", class { port = {}; });
  vi.stubGlobal(
    "AudioContext",
    class {
      audioWorklet = { addModule: async () => undefined };
      createMediaStreamSource() {
        return { connect() {} };
      }
      createAnalyser() {
        return { fftSize: 0, getByteTimeDomainData() {} };
      }
      close() {
        return Promise.resolve();
      }
    },
  );
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [track] }) },
  });
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => undefined;
});
afterEach(() => vi.unstubAllGlobals());

async function listening(texts: string[]) {
  const hook = renderHook(() => useLiveDictation(api, (text) => texts.push(text)));
  await act(async () => {
    await hook.result.current.start();
  });
  expect(hook.result.current.state).toBe("listening");
  return hook;
}

describe("live dictation socket", () => {
  it("opens the socket the backend names, with its key", async () => {
    const url = "wss://api.example.com/ws/agent-mode/transcribe/";
    vi.mocked((api as { transcribeSession: () => Promise<object> }).transcribeSession).mockResolvedValueOnce({
      client_secret: "ticket",
      model: "m",
      max_seconds: 300,
      url,
    });
    await listening([]);
    expect(FakeSocket.last.url).toBe(url);
    expect(FakeSocket.last.protocols).toEqual(["realtime", "openai-insecure-api-key.ticket"]);
  });

  it("puts a corrected partial in the place of the last one", async () => {
    const texts: string[] = [];
    await listening(texts);
    const partial = (transcript: string) =>
      act(() => FakeSocket.last.say({ type: "conversation.item.input_audio_transcription.partial", transcript }));
    partial("how is the whether");
    partial("How is the weather in");
    expect(texts.at(-1)).toBe("How is the weather in");
  });
});

describe("live dictation stop", () => {
  it("is idle in the same call: microphone released, nothing waited for", async () => {
    const texts: string[] = [];
    const hook = await listening(texts);
    act(() => FakeSocket.last.say({ type: "conversation.item.input_audio_transcription.delta", delta: "hello there" }));
    expect(texts.at(-1)).toBe("hello there");
    act(() => hook.result.current.stop());
    // synchronously, with no timer advanced: idle, tracks stopped, never a "finishing" state
    expect(hook.result.current.state).toBe("idle");
    expect(track.stop).toHaveBeenCalled();
    expect(FakeSocket.last.sent.map((m) => m.type)).toContain("input_audio_buffer.commit");
  });

  it("writes a late final transcript into the same text without touching what was heard", async () => {
    const texts: string[] = [];
    const hook = await listening(texts);
    act(() => FakeSocket.last.say({ type: "conversation.item.input_audio_transcription.delta", delta: "plan a dinner" }));
    act(() => hook.result.current.stop());
    expect(hook.result.current.state).toBe("idle");
    expect(FakeSocket.last.closed).toBe(false);
    act(() =>
      FakeSocket.last.say({ type: "conversation.item.input_audio_transcription.completed", transcript: "Plan a dinner." }),
    );
    expect(texts.at(-1)).toBe("Plan a dinner.");
  });

  it("drops a late result once a new dictation has started", async () => {
    const texts: string[] = [];
    const hook = await listening(texts);
    const first = FakeSocket.last;
    act(() => hook.result.current.stop());
    await act(async () => {
      await hook.result.current.start();
    });
    expect(first.closed).toBe(true);
    const count = texts.length;
    act(() => first.say({ type: "conversation.item.input_audio_transcription.completed", transcript: "stale" }));
    expect(texts).toHaveLength(count);
  });
});
