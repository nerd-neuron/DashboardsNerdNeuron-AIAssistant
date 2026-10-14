import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useStickToBottom } from "../src/motion";

function scroller() {
  const element = document.createElement("div");
  let top = 0;
  let height = 1000;
  Object.defineProperty(element, "clientHeight", { get: () => 400 });
  Object.defineProperty(element, "scrollHeight", { get: () => height });
  Object.defineProperty(element, "scrollTop", { get: () => top, set: (value: number) => (top = value) });
  element.scrollTo = ((options: ScrollToOptions) => {
    top = Math.min(Number(options.top ?? 0), height - 400);
  }) as typeof element.scrollTo;
  return { element, grow: (by: number) => (height += by), scroll: (to: number) => (top = to) };
}

describe("sticking to the newest message", () => {
  it("stays pinned when the list grows between our jump to the bottom and that jump's scroll event", () => {
    const { element, grow } = scroller();
    const content = document.createElement("div");
    const { result } = renderHook(() => useStickToBottom({ current: element }, { current: content }));
    act(() => result.current.toBottom());
    expect(element.scrollTop).toBe(600);
    grow(500); // the reply rendered before the browser dispatched the scroll event of the jump
    act(() => {
      element.dispatchEvent(new Event("scroll"));
    });
    expect(result.current.pinned.current).toBe(true);
  });

  it("lets go when the person scrolls up, and holds again at the bottom", () => {
    const { element, scroll } = scroller();
    const content = document.createElement("div");
    const { result } = renderHook(() => useStickToBottom({ current: element }, { current: content }));
    act(() => result.current.toBottom());
    scroll(200);
    act(() => {
      element.dispatchEvent(new Event("scroll"));
    });
    expect(result.current.pinned.current).toBe(false);
    scroll(590);
    act(() => {
      element.dispatchEvent(new Event("scroll"));
    });
    expect(result.current.pinned.current).toBe(true);
  });
});
