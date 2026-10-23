"use client";

import { useEffect, useState } from "react";

/** How long the leaving example takes to go; after this it is removed from the page. Matches the stylesheet. */
export const EXAMPLE_MOTION_MS = 320;

export interface RotatingExample {
  /** The example on show. */
  index: number;
  /** The one that is leaving, for `EXAMPLE_MOTION_MS` after a change (otherwise null). */
  leaving: number | null;
  /** How many changes there have been: a new key per change restarts the CSS animations. */
  count: number;
}

/** Whether the tab is on screen. Nothing should tick in a hidden tab, and the rotation should resume on return. */
function useTabVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState !== "hidden");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", update);
    update();
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return visible;
}

/**
 * Walks through `total` examples, one every `everyMs`, while `active`. It runs only while the tab is visible and there
 * is more than one example; a stopped rotation keeps the example it was on, so it comes back where it left off.
 * One timer at a time, always cleared: nothing ticks once the card is answered or gone.
 */
export function useRotatingExample(total: number, everyMs: number, active: boolean): RotatingExample {
  const visible = useTabVisible();
  const [state, setState] = useState<RotatingExample>({ index: 0, leaving: null, count: 0 });
  const running = active && visible && total > 1;

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => {
      setState((now) => ({ index: (now.index + 1) % total, leaving: now.index, count: now.count + 1 }));
    }, everyMs);
    return () => clearTimeout(timer);
  }, [running, total, everyMs, state.count]);

  // The leaving example is dropped once it has finished going, or at once when the rotation stops.
  useEffect(() => {
    if (state.leaving === null) return;
    if (!running) {
      setState((now) => ({ ...now, leaving: null }));
      return;
    }
    const timer = setTimeout(() => setState((now) => ({ ...now, leaving: null })), EXAMPLE_MOTION_MS + 40);
    return () => clearTimeout(timer);
  }, [state.leaving, state.count, running]);

  return { ...state, index: total > 0 ? state.index % total : 0 };
}
