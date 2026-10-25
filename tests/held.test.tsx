import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HOST_HOLD_MAX_MS, useHeld } from "../src/components/message-list";
import type { AssistantMessage } from "../src/types";

function message(id: string, createdAgoMs: number, reveal?: number): AssistantMessage {
  return {
    id,
    role: "assistant",
    content: "Back to where we were: …",
    created_at: new Date(Date.now() - createdAgoMs).toISOString(),
    seq: 1,
    blocks: reveal ? ([{ type: "questions", request_id: "r", questions: [], answers: null, reveal_after_ms: reveal }] as never) : [],
  } as AssistantMessage;
}

describe("a message held back a moment", () => {
  afterEach(() => vi.useRealTimers());

  it("waits its time when it has just been made, then shows", () => {
    vi.useFakeTimers();
    const live = message("m-1", 0, 3500);
    const { result, rerender } = renderHook(({ list }) => useHeld(list), { initialProps: { list: [live] } });
    expect(result.current.has("m-1")).toBe(true);
    act(() => {
      vi.advanceTimersByTime(3600);
    });
    rerender({ list: [live] });
    expect(result.current.has("m-1")).toBe(false);
  });

  it("holds what the host says to hold until it lets go", () => {
    const live = message("m-4", 0);
    let holding = true;
    const { result, rerender } = renderHook(({ list }) => useHeld(list, () => holding), { initialProps: { list: [live] } });
    expect(result.current.has("m-4")).toBe(true);
    holding = false;
    rerender({ list: [live] });
    expect(result.current.has("m-4")).toBe(false);
  });

  it("never lets the host hold a message for good", () => {
    vi.useFakeTimers();
    const live = message("m-5", 0);
    const { result, rerender } = renderHook(({ list }) => useHeld(list, () => true), { initialProps: { list: [live] } });
    expect(result.current.has("m-5")).toBe(true);
    act(() => {
      vi.advanceTimersByTime(HOST_HOLD_MAX_MS + 50);
    });
    rerender({ list: [live] });
    expect(result.current.has("m-5")).toBe(false);
  });

  it("never lets the host hold history, nor the person's own words", () => {
    const old = message("m-6", 5 * 60_000);
    const own = { ...message("m-7", 0), role: "user" } as AssistantMessage;
    const { result } = renderHook(() => useHeld([old, own], () => true));
    expect(result.current.size).toBe(0);
  });

  it("never holds history, nor a message that asks nothing", () => {
    const old = message("m-2", 5 * 60_000, 3500);
    const plain = message("m-3", 0);
    const { result } = renderHook(() => useHeld([old, plain]));
    expect(result.current.size).toBe(0);
  });
});
