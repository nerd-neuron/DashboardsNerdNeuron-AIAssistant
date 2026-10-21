import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRef } from "react";

import { NewMessageBadge, useNewMessageCueClearing, type NewMessageCue } from "../src/components/new-message-cue";

function Pane({ cue }: { cue?: NewMessageCue }) {
  const root = useRef<HTMLDivElement>(null);
  useNewMessageCueClearing(root, cue);
  return (
    <div data-testid="pane" ref={root}>
      <div data-testid="empty-area" />
      <textarea data-testid="box" />
    </div>
  );
}

describe("the new-message cue", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const interactions: Array<[string, (el: HTMLElement) => void]> = [
    ["moving the pointer over an empty area", (el) => fireEvent.pointerMove(el)],
    ["a click", (el) => fireEvent.click(el)],
    ["focus", (el) => fireEvent.focusIn(el)],
    ["a wheel", (el) => fireEvent.wheel(el)],
    ["a touch", (el) => fireEvent.touchStart(el)],
    ["a scroll", (el) => fireEvent.scroll(el)],
  ];

  for (const [name, act_] of interactions) {
    it(`is seen on ${name}, once, after it has been visible a moment`, () => {
      const onSeen = vi.fn();
      render(<Pane cue={{ messageId: "m1", onSeen }} />);
      act(() => void vi.advanceTimersByTime(800));
      act(() => act_(screen.getByTestId("empty-area")));
      act(() => act_(screen.getByTestId("box")));
      expect(onSeen).toHaveBeenCalledTimes(1);
      expect(onSeen).toHaveBeenCalledWith("m1");
    });
  }

  it("ignores a pointer that was already resting there when the message landed", () => {
    const onSeen = vi.fn();
    render(<Pane cue={{ messageId: "m1", onSeen }} />);
    act(() => void vi.advanceTimersByTime(200));
    fireEvent.pointerMove(screen.getByTestId("pane"));
    expect(onSeen).not.toHaveBeenCalled();
  });

  it("does nothing with no message to notice", () => {
    const onSeen = vi.fn();
    render(<Pane cue={{ messageId: null, onSeen }} />);
    act(() => void vi.advanceTimersByTime(800));
    fireEvent.pointerMove(screen.getByTestId("pane"));
    expect(onSeen).not.toHaveBeenCalled();
  });

  it("draws a pressable pill", () => {
    const onPress = vi.fn();
    render(<NewMessageBadge onPress={onPress} />);
    fireEvent.click(screen.getByRole("button", { name: /new message/i }));
    expect(onPress).toHaveBeenCalled();
  });
});
