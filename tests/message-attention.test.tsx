import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRef } from "react";

import {
  ATTENTION_ATTR,
  ATTENTION_DELAY_MS,
  ATTENTION_GLOW_MS,
  ATTENTION_SWEEP_MS,
  attentionTarget,
  useMessageAttention,
} from "../src/hooks/use-message-attention";

function Pane({ messageId, drawn = true, card = false }: { messageId: string | null; drawn?: boolean; card?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useMessageAttention(root, messageId);
  return (
    <div ref={root}>
      <div data-row-key="old">
        <div data-slot="chat-message-bubble">Earlier</div>
      </div>
      {drawn ? (
        <div data-ada-new="" data-row-key="m1">
          <div data-slot="chat-message-bubble" data-testid="bubble">
            Your computer is ready
          </div>
          {card ? <div data-ada-card="" data-testid="card" /> : null}
        </div>
      ) : null}
    </div>
  );
}

function motion(reduce: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduce && query.includes("reduce"), media: query }));
}

describe("the light around Ada's newest message", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    motion(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("runs around its frame, rests as a glow, then goes", () => {
    const { getByTestId } = render(<Pane messageId="m1" />);
    const bubble = getByTestId("bubble");
    expect(bubble.getAttribute(ATTENTION_ATTR)).toBeNull();
    act(() => void vi.advanceTimersByTime(ATTENTION_DELAY_MS));
    expect(bubble.getAttribute(ATTENTION_ATTR)).toBe("sweep");
    act(() => void vi.advanceTimersByTime(ATTENTION_SWEEP_MS));
    expect(bubble.getAttribute(ATTENTION_ATTR)).toBe("glow");
    act(() => void vi.advanceTimersByTime(ATTENTION_GLOW_MS));
    expect(bubble.getAttribute(ATTENTION_ATTR)).toBeNull();
  });

  it("lights the card a question asks with, not the line above it", () => {
    const { getByTestId } = render(<Pane card messageId="m1" />);
    act(() => void vi.advanceTimersByTime(ATTENTION_DELAY_MS));
    expect(getByTestId("card").getAttribute(ATTENTION_ATTR)).toBe("sweep");
    expect(getByTestId("bubble").getAttribute(ATTENTION_ATTR)).toBeNull();
  });

  it("waits for a held message to be drawn", async () => {
    const { rerender, getByTestId } = render(<Pane drawn={false} messageId="m1" />);
    act(() => void vi.advanceTimersByTime(5_000));
    rerender(<Pane messageId="m1" />);
    // The pane's observer hears the row arrive (a microtask).
    await act(async () => {});
    act(() => void vi.advanceTimersByTime(ATTENTION_DELAY_MS));
    expect(getByTestId("bubble").getAttribute(ATTENTION_ATTR)).toBe("sweep");
  });

  it("ends at once when the cue is cleared", () => {
    const { rerender, getByTestId } = render(<Pane messageId="m1" />);
    act(() => void vi.advanceTimersByTime(ATTENTION_DELAY_MS + 100));
    rerender(<Pane messageId={null} />);
    expect(getByTestId("bubble").getAttribute(ATTENTION_ATTR)).toBeNull();
  });

  it("is a still ring under reduced motion", () => {
    motion(true);
    const { getByTestId } = render(<Pane messageId="m1" />);
    expect(getByTestId("bubble").getAttribute(ATTENTION_ATTR)).toBe("still");
    act(() => void vi.advanceTimersByTime(20_000));
    expect(getByTestId("bubble").getAttribute(ATTENTION_ATTR)).toBe("still");
  });

  it("finds no frame in a row that draws none", () => {
    const row = document.createElement("div");
    expect(attentionTarget(row)).toBeNull();
  });
});
