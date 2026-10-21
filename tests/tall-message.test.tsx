import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { placeNewGroup, useStickToBottom } from "../src/motion";

describe("where a new group of lines rests", () => {
  it("keeps a group that fits at the bottom, and shows one that does not from its top", () => {
    expect(placeNewGroup(300, 600)).toBe("bottom");
    expect(placeNewGroup(600, 600)).toBe("bottom");
    expect(placeNewGroup(601, 600)).toBe("bottom"); // a pixel of rounding is not a reason to move
    expect(placeNewGroup(900, 600)).toBe("top");
  });
});

/** A content box whose children have layout numbers the test sets, and a ResizeObserver it drives by hand. */
function laidOut() {
  const element = document.createElement("div");
  const inner = document.createElement("div");
  element.appendChild(inner);
  let top = 0;
  let total = 1000;
  Object.defineProperty(element, "clientHeight", { get: () => 700 });
  Object.defineProperty(element, "scrollHeight", { get: () => total });
  Object.defineProperty(element, "scrollTop", {
    get: () => top,
    set: (v: number) => (top = Math.max(0, Math.min(v, total - 700))),
  });
  element.scrollTo = ((o: ScrollToOptions) => (top = Math.max(0, Math.min(Number(o.top ?? 0), total - 700)))) as typeof element.scrollTo;
  inner.style.paddingTop = "100px";
  inner.style.paddingBottom = "100px";
  Object.defineProperty(inner, "offsetHeight", { get: () => total });
  inner.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
  const callbacks: (() => void)[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(cb: () => void) {
        callbacks.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const add = (role: string, at: number) => {
    const row = document.createElement("div");
    row.setAttribute("data-ada-role", role);
    row.getBoundingClientRect = () => ({ top: at }) as DOMRect;
    inner.appendChild(row);
    return row;
  };
  return {
    element,
    inner,
    add,
    top: () => top,
    arrive: (height: number) => {
      total = height;
      for (const cb of callbacks) cb();
    },
    scroll: (to: number) => (top = to),
    scrolled: () => element.dispatchEvent(new Event("scroll")),
  };
}

describe("a new message taller than the room", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is shown from its first line, and its growth leaves the view alone", () => {
    const l = laidOut();
    l.add("assistant", 100);
    const { result } = renderHook(() => useStickToBottom({ current: l.element }, { current: l.inner }));
    act(() => result.current.toBottom());
    l.add("assistant", 1000); // 1000 to 2100 of content: 1100 high against 500 of room
    act(() => l.arrive(2200));
    expect(l.top()).toBe(900); // its top rests just under the portrait (100px of padding)
    act(() => l.arrive(2600)); // it keeps growing: not dragged to the end
    expect(l.top()).toBe(900);
  });

  it("stays at the bottom when it fits", () => {
    const l = laidOut();
    l.add("assistant", 100);
    const { result } = renderHook(() => useStickToBottom({ current: l.element }, { current: l.inner }));
    act(() => result.current.toBottom());
    l.add("assistant", 1000); // 200 high, fits in 500
    act(() => l.arrive(1300));
    expect(l.top()).toBe(600);
  });

  it("does not move a person who scrolled away", () => {
    const l = laidOut();
    l.add("assistant", 100);
    const { result } = renderHook(() => useStickToBottom({ current: l.element }, { current: l.inner }));
    act(() => result.current.toBottom());
    l.scroll(100);
    act(() => l.scrolled());
    l.add("assistant", 1000);
    act(() => l.arrive(2200));
    expect(l.top()).toBe(100);
  });

  it("lets the person scroll up out of it, and follows the end again once they reach it", () => {
    const l = laidOut();
    l.add("assistant", 100);
    const { result } = renderHook(() => useStickToBottom({ current: l.element }, { current: l.inner }));
    act(() => result.current.toBottom());
    l.add("assistant", 1000);
    act(() => l.arrive(2200));
    l.scroll(500);
    act(() => l.scrolled());
    act(() => l.arrive(2600));
    expect(l.top()).toBe(500);
    l.scroll(1900); // the end of 2600 is 1900
    act(() => l.scrolled());
    act(() => l.arrive(2800));
    expect(l.top()).toBe(2100);
  });
});
