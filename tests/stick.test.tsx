import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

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

/** A scroller whose own height can change, and a ResizeObserver the test drives by hand (jsdom has none). */
function resizable() {
  const element = document.createElement("div");
  let top = 0;
  let view = 400;
  const height = 1000;
  Object.defineProperty(element, "clientHeight", { get: () => view });
  Object.defineProperty(element, "scrollHeight", { get: () => height });
  Object.defineProperty(element, "scrollTop", {
    get: () => top,
    set: (value: number) => (top = Math.max(0, Math.min(value, height - view))),
  });
  element.scrollTo = ((options: ScrollToOptions) => {
    top = Math.max(0, Math.min(Number(options.top ?? 0), height - view));
  }) as typeof element.scrollTo;
  const callbacks: (() => void)[] = [];
  const watched: Element[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        callbacks.push(callback);
      }
      observe(target: Element) {
        watched.push(target);
      }
      unobserve() {}
      disconnect() {}
    },
  );
  return {
    element,
    watched,
    distance: () => height - top - view,
    // The browser keeps scrollTop when a box gets shorter: the end slides out of view, and no scroll event fires.
    shrinkTo: (next: number) => {
      view = next;
      for (const callback of callbacks) callback();
    },
    scroll: (to: number) => (top = to),
  };
}

describe("when the list itself gets shorter", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps its end in view while it was there — a bar arriving above the pane must not hide the last replies", () => {
    const view = resizable();
    const content = document.createElement("div");
    const { result } = renderHook(() => useStickToBottom({ current: view.element }, { current: content }));
    expect(view.watched).toContain(view.element);
    act(() => result.current.toBottom());
    expect(view.distance()).toBe(0);
    act(() => view.shrinkTo(360));
    expect(view.distance()).toBe(0);
    expect(result.current.behind).toBe(false);
  });

  it("leaves a person who scrolled up where they are, with nothing new to point at", () => {
    const view = resizable();
    const content = document.createElement("div");
    const { result } = renderHook(() => useStickToBottom({ current: view.element }, { current: content }));
    act(() => result.current.toBottom());
    view.scroll(200);
    act(() => {
      view.element.dispatchEvent(new Event("scroll"));
    });
    act(() => view.shrinkTo(360));
    expect(view.element.scrollTop).toBe(200);
    expect(result.current.behind).toBe(false);
  });
});
