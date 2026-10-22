import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useStickToBottom } from "../src/motion";

/** A scroller with a history inside it, and a ResizeObserver the test fires by hand (jsdom has none). */
function history(openingFlag: boolean) {
  const element = document.createElement("div");
  const content = document.createElement("div");
  element.append(content);
  const view = 400;
  let height = 0;
  let top = 0;
  Object.defineProperty(element, "clientHeight", { get: () => view });
  Object.defineProperty(element, "scrollHeight", { get: () => height });
  Object.defineProperty(element, "scrollTop", { get: () => top, set: (value: number) => (top = Math.max(0, Math.min(value, height - view))) });
  element.scrollTo = ((options: ScrollToOptions) => {
    top = Math.max(0, Math.min(Number(options.top ?? 0), height - view));
  }) as typeof element.scrollTo;
  Object.defineProperty(content, "offsetHeight", { get: () => height });
  const callbacks: (() => void)[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        callbacks.push(callback);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const { result } = renderHook(() => useStickToBottom({ current: element }, { current: content }));
  // The history arrives: twelve messages of 100px each, the first one tops the list.
  for (let i = 0; i < 12; i += 1) {
    const message = document.createElement("div");
    message.getBoundingClientRect = () => ({ top: i * 100, height: 100 }) as DOMRect;
    content.append(message);
  }
  content.getBoundingClientRect = () => ({ top: 0, height: 1200 }) as DOMRect;
  height = 1200;
  act(() => result.current.toBottom(false, openingFlag));
  act(() => callbacks.forEach((callback) => callback()));
  return { element, top: () => top };
}

describe("opening on a loaded history", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("rests on the newest message, not the first one of the history", () => {
    const { element } = history(true);
    expect(element.scrollTop).toBe(1200 - 400);
  });

  it("without the opening mark the whole history was taken for a new group and read from its top", () => {
    const { element } = history(false);
    expect(element.scrollTop).toBe(0);
  });
});
