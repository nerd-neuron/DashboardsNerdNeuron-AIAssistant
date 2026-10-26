import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_QUICK_ENDS, QUICK_END_MS, useDictation } from "../src/hooks/use-dictation";
import { DICTATION_LIMIT, MAX_DICTATION_SECONDS, MIC_DENIED, MIC_LOST } from "../src/voice";

/** The browser's recognition, driven by the test: what it heard, a silence, an error, the end of a session. */
class FakeRecognition {
  static all: FakeRecognition[] = [];
  lang = "";
  interimResults = false;
  continuous = false;
  started = false;
  stopped = false;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event?: { error?: string }) => void) | null = null;
  constructor() {
    FakeRecognition.all.push(this);
  }
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
  }
  hear(...results: string[]) {
    this.onresult?.({ results: results.map((transcript) => [{ transcript }]) });
  }
  end() {
    this.onend?.();
  }
  fail(error: string) {
    this.onerror?.({ error });
    this.onend?.();
  }
}
const latest = () => FakeRecognition.all[FakeRecognition.all.length - 1];

beforeEach(() => {
  vi.useFakeTimers();
  FakeRecognition.all = [];
  (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRecognition;
});
afterEach(() => {
  delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  vi.useRealTimers();
});

function listen() {
  const texts: string[] = [];
  const hook = renderHook(() => useDictation((text) => texts.push(text)));
  act(() => hook.result.current.start());
  return { hook, texts };
}

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe("browser dictation: it listens until the person stops it", () => {
  it("asks the browser for a continuous session, not one utterance (the two-second stop)", () => {
    listen();
    expect(latest().continuous).toBe(true);
    expect(latest().interimResults).toBe(true);
  });

  it("restarts at once when the browser ends a session after a pause, and keeps every word", async () => {
    const { hook, texts } = listen();
    await advance(3000);
    act(() => latest().hear("We host founders"));
    act(() => latest().end()); // the browser's own end after a pause
    expect(hook.result.current.listening).toBe(true);
    await advance(0);
    expect(FakeRecognition.all).toHaveLength(2);
    expect(latest().started).toBe(true);
    act(() => latest().hear("in Austin"));
    expect(texts.at(-1)).toBe("We host founders in Austin");
    expect(hook.result.current.listening).toBe(true);
  });

  it("treats a silence as nothing: no-speech restarts it, and ten seconds of quiet never stop it", async () => {
    const { hook } = listen();
    for (let i = 0; i < 5; i += 1) {
      await advance(QUICK_END_MS + 8000); // a long quiet, then the browser's no-speech
      act(() => latest().fail("no-speech"));
      await advance(0);
    }
    expect(hook.result.current.listening).toBe(true);
    expect(hook.result.current.stopReason).toBeNull();
    expect(FakeRecognition.all).toHaveLength(6);
  });

  it("stops saying why when the microphone keeps failing (another app holding it), and keeps what was heard", async () => {
    const { hook, texts } = listen();
    await advance(5000);
    act(() => latest().hear("Plan the October dinner"));
    for (let i = 0; i < MAX_QUICK_ENDS + 1 && hook.result.current.listening; i += 1) {
      act(() => latest().fail("audio-capture"));
      await advance(1000); // restarted, and dead again within a second

    }
    expect(hook.result.current.listening).toBe(false);
    expect(hook.result.current.stopReason).toBe(MIC_LOST);
    expect(texts.at(-1)).toBe("Plan the October dinner");
  });

  it("stops at once, saying so, when the microphone is refused", async () => {
    const { hook } = listen();
    act(() => latest().fail("not-allowed"));
    await advance(1000);
    expect(hook.result.current.listening).toBe(false);
    expect(hook.result.current.stopReason).toBe(MIC_DENIED);
    expect(FakeRecognition.all).toHaveLength(1);
  });

  it("stops by itself only at the cap, and says so", async () => {
    const { hook } = listen();
    await advance((MAX_DICTATION_SECONDS - 1) * 1000);
    expect(hook.result.current.listening).toBe(true);
    await advance(1000);
    expect(hook.result.current.listening).toBe(false);
    expect(hook.result.current.stopReason).toBe(DICTATION_LIMIT);
  });

  it("does not restart after the person stops it", async () => {
    const { hook } = listen();
    act(() => hook.result.current.stop());
    expect(latest().stopped).toBe(true);
    act(() => latest().end());
    await advance(1000);
    expect(FakeRecognition.all).toHaveLength(1);
    expect(hook.result.current.listening).toBe(false);
    expect(hook.result.current.stopReason).toBeNull();
  });
});
