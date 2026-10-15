import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useHeld } from "../src/components/message-list";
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

  it("never holds history, nor a message that asks nothing", () => {
    const old = message("m-2", 5 * 60_000, 3500);
    const plain = message("m-3", 0);
    const { result } = renderHook(() => useHeld([old, plain]));
    expect(result.current.size).toBe(0);
  });
});
