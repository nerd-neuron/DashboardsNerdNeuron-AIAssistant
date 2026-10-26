import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useVoiceInput } from "../src/hooks/use-voice-input";
import { claimVoice, releaseVoice, spliceHeard } from "../src/voice";

// Live voice is offered (an assistant with an api), but its session is refused: the browser's recognition takes over.
const transcribeSession = vi.fn(async () => {
  throw new Error("Voice input is not enabled for this agent.");
});
vi.mock("../src/context", () => ({ useOptionalAssistant: () => ({ config: {}, api: { transcribeSession } }) }));

class FakeRecognition {
  static all: FakeRecognition[] = [];
  lang = "";
  interimResults = false;
  continuous = false;
  stopped = false;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event?: { error?: string }) => void) | null = null;
  constructor() {
    FakeRecognition.all.push(this);
  }
  start() {}
  stop() {
    this.stopped = true;
  }
}

beforeEach(() => {
  FakeRecognition.all = [];
  (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRecognition;
  vi.stubGlobal("AudioWorkletNode", class {});
  vi.stubGlobal("WebSocket", class {});
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) },
  });
});
afterEach(() => {
  delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  vi.unstubAllGlobals();
});

describe("the one dictation every field uses", () => {
  it("falls back to the browser's recognition once, on the same press — not again on every render", async () => {
    const texts: string[] = [];
    const hook = renderHook(() => useVoiceInput((text) => texts.push(text)));
    expect(hook.result.current.live).toBe(true);
    await act(async () => {
      hook.result.current.start();
      await Promise.resolve();
    });
    await act(async () => undefined);
    expect(hook.result.current.live).toBe(false);
    expect(hook.result.current.listening).toBe(true);
    expect(FakeRecognition.all).toHaveLength(1);
    // Words arriving re-render the field; the fallback is not started again (it used to restart on every render).
    for (let i = 0; i < 5; i += 1) {
      act(() => FakeRecognition.all[0].onresult?.({ results: [[{ transcript: `word ${i}` }]] }));
      hook.rerender();
    }
    expect(FakeRecognition.all).toHaveLength(1);
    expect(texts.at(-1)).toBe("word 4");
    // and stopping it stops it
    act(() => hook.result.current.stop());
    hook.rerender();
    expect(hook.result.current.listening).toBe(false);
    expect(FakeRecognition.all).toHaveLength(1);
  });

  it("opens one microphone at a time: starting a field's dictation stops the composer's", async () => {
    const a = renderHook(() => useVoiceInput(() => undefined));
    const b = renderHook(() => useVoiceInput(() => undefined));
    // straight to the browser's recognition for both, as above
    await act(async () => {
      a.result.current.start();
      await Promise.resolve();
    });
    await act(async () => undefined);
    expect(a.result.current.listening).toBe(true);
    await act(async () => {
      b.result.current.start();
      await Promise.resolve();
    });
    await act(async () => undefined);
    expect(b.result.current.listening).toBe(true);
    expect(a.result.current.listening).toBe(false);
  });
});

describe("where heard words go in a field", () => {
  it("at the caret, one space either side, never two", () => {
    expect(spliceHeard("Hello", "there", " world")).toBe("Hello there world");
    expect(spliceHeard("Hello ", "there", "world")).toBe("Hello there world");
    expect(spliceHeard("", "We host founders", "")).toBe("We host founders");
    expect(spliceHeard("Austin", "", "")).toBe("Austin");
    expect(spliceHeard("A club for", "founders", "")).toBe("A club for founders");
  });

  it("the pane's microphone rule: claiming stops the previous holder, releasing is only the holder's", () => {
    const first = vi.fn();
    const second = vi.fn();
    claimVoice(first);
    claimVoice(second);
    expect(first).toHaveBeenCalledTimes(1);
    releaseVoice(first); // not the holder: nothing
    claimVoice(first);
    expect(second).toHaveBeenCalledTimes(1);
    releaseVoice(first);
  });
});
