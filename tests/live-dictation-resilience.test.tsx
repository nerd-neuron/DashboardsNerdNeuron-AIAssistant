import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { REACQUIRE_DELAYS_MS, useLiveDictation } from "../src/hooks/use-live-dictation";
import { DICTATION_LIMIT, MAX_DICTATION_SECONDS, MIC_LOST, VOICE_DROPPED } from "../src/voice";

class FakeSocket {
  static OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: { type: string }[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeSocket.all.push(this);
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
  /** The provider (or the network) closing it, not us. */
  drop() {
    this.readyState = 3;
    this.onclose?.();
  }
  say(event: object) {
    this.onmessage?.({ data: JSON.stringify(event) });
  }
}
const socket = () => FakeSocket.all[FakeSocket.all.length - 1];

type FakeTrack = { stop: ReturnType<typeof vi.fn>; onended: (() => void) | null };
let tracks: FakeTrack[] = [];
let micAvailable = true;
const getUserMedia = vi.fn(async () => {
  if (!micAvailable) throw new DOMException("Device in use", "NotReadableError");
  const track: FakeTrack = { stop: vi.fn(), onended: null };
  tracks.push(track);
  return { getTracks: () => [track] };
});
const sources: { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
let sessionOk = true;
const transcribeSession = vi.fn(async () => {
  if (!sessionOk) throw new Error("no session");
  return { client_secret: "x", model: "m", max_seconds: 600 };
});
const api = { transcribeSession } as never;

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  tracks = [];
  sources.length = 0;
  micAvailable = true;
  sessionOk = true;
  getUserMedia.mockClear();
  transcribeSession.mockClear();
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("AudioWorkletNode", class { port = {}; });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal(
    "AudioContext",
    class {
      state = "running";
      audioWorklet = { addModule: async () => undefined };
      createMediaStreamSource() {
        const source = { connect: vi.fn(), disconnect: vi.fn() };
        sources.push(source);
        return source;
      }
      createAnalyser() {
        return { fftSize: 0, getByteTimeDomainData() {} };
      }
      close() {
        return Promise.resolve();
      }
    },
  );
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => undefined;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

async function listening() {
  const texts: string[] = [];
  const hook = renderHook(() => useLiveDictation(api, (text) => texts.push(text)));
  await act(async () => {
    const started = hook.result.current.start();
    await vi.advanceTimersByTimeAsync(0);
    await started;
  });
  expect(hook.result.current.state).toBe("listening");
  return { hook, texts };
}

const heard = (delta: string) => act(() => socket().say({ type: "conversation.item.input_audio_transcription.delta", delta }));

describe("live dictation keeps listening through what used to end it", () => {
  it("is still listening after long silences — nothing but the person or the cap ends it", async () => {
    const { hook } = await listening();
    heard("We host founders");
    await advance(2_000);
    await advance(10_000);
    await advance(60_000);
    expect(hook.result.current.state).toBe("listening");
    expect(hook.result.current.stopReason).toBeNull();
  });

  it("asks for the microphone again when a call takes it (the track ends), and keeps the words", async () => {
    const { hook, texts } = await listening();
    heard("We host founders");
    act(() => tracks[0].onended?.());
    await advance(REACQUIRE_DELAYS_MS[0]);
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(hook.result.current.state).toBe("listening");
    // the new microphone is plugged into the same pipeline; the old source is unplugged
    expect(sources).toHaveLength(2);
    expect(sources[0].disconnect).toHaveBeenCalled();
    expect(sources[1].connect).toHaveBeenCalledTimes(2);
    heard(" in Austin");
    expect(texts.at(-1)).toBe("We host founders in Austin");
    expect(FakeSocket.all).toHaveLength(1);
  });

  it("stops, saying why, when the microphone cannot be had back — and keeps the words", async () => {
    const { hook, texts } = await listening();
    heard("Plan the dinner");
    micAvailable = false;
    act(() => tracks[0].onended?.());
    await advance(REACQUIRE_DELAYS_MS.reduce((a, b) => a + b, 0));
    expect(hook.result.current.state).toBe("idle");
    expect(hook.result.current.stopReason).toBe(MIC_LOST);
    expect(texts.at(-1)).toBe("Plan the dinner");
  });

  it("opens a fresh session when the provider's socket closes under it, keeping what was heard", async () => {
    const { hook, texts } = await listening();
    heard("We host founders");
    const first = socket();
    act(() => first.drop());
    await advance(0);
    expect(transcribeSession).toHaveBeenCalledTimes(2);
    expect(FakeSocket.all).toHaveLength(2);
    expect(hook.result.current.state).toBe("listening");
    heard("in Austin");
    expect(texts.at(-1)).toBe("We host founders in Austin");
  });

  it("stops, saying why, when no fresh session can be opened", async () => {
    const { hook, texts } = await listening();
    heard("Plan the dinner");
    sessionOk = false;
    act(() => socket().drop());
    await advance(5_000);
    expect(hook.result.current.state).toBe("idle");
    expect(hook.result.current.stopReason).toBe(VOICE_DROPPED);
    expect(texts.at(-1)).toBe("Plan the dinner");
  });

  it("stops at the cap, saying so", async () => {
    const { hook } = await listening();
    await advance((MAX_DICTATION_SECONDS - 1) * 1000);
    expect(hook.result.current.state).toBe("listening");
    await advance(1000);
    expect(hook.result.current.state).toBe("idle");
    expect(hook.result.current.stopReason).toBe(DICTATION_LIMIT);
  });

  it("a stop the person asked for gives no reason", async () => {
    const { hook } = await listening();
    act(() => hook.result.current.stop());
    expect(hook.result.current.state).toBe("idle");
    expect(hook.result.current.stopReason).toBeNull();
  });
});
