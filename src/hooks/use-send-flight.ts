"use client";

import { type RefObject, useLayoutEffect, useRef } from "react";

import { playFlight, takeFlight } from "../flight";
import { prefersReducedMotion } from "../motion";
import type { AssistantMessage } from "../types";

/**
 * When the person's own message lands in the list, play the send transition from where they typed it.
 *
 * The bubble is hidden in the layout effect (before the first paint, so it never shows at its resting place and
 * then jumps back to fly) and the flight starts two frames later: the composer shrinks as its text is cleared and
 * the pane re-measures it after layout, which moves the list's resting place once. Measuring after that settles
 * is what keeps the bubble's path a straight line to where it really ends up.
 */
export function useSendFlight(messages: AssistantMessage[], content: RefObject<HTMLElement | null>, keyOf: (m: AssistantMessage) => string) {
  const flown = useRef(new Set<string>());
  const last = [...messages].reverse().find((message) => message.client_key);
  const key = last ? keyOf(last) : null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new own message is the trigger
  useLayoutEffect(() => {
    if (!last || !key || flown.current.has(key)) return;
    flown.current.add(key);
    const root = content.current;
    if (!root) return;
    const flight = takeFlight(last.content);
    if (!flight) return;
    const row = root.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(key)}"]`);
    const bubble = row?.querySelector<HTMLElement>("[data-slot='chat-message-bubble']");
    if (!row || !bubble) return;
    // The row's own entrance would fight the flight (it starts at opacity 0 and 10px low).
    row.style.animation = "none";
    // An attribute on the row, not a style on the bubble: confirming the message re-creates the bubble.
    row.setAttribute("data-ada-flying", "");
    // No cleanup on purpose: the message is confirmed (and loses its client_key) within the two frames, which
    // re-runs this effect; cancelling then would show the bubble at rest and skip the flight.
    const find = () =>
      root.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(key)}"] [data-slot='chat-message-bubble']`);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        // Looked up again: confirming the message may have replaced the element. Measured at rest.
        const now = find() ?? bubble;
        row.removeAttribute("data-ada-flying");
        playFlight(flight, now, root, prefersReducedMotion());
      });
    });
  }, [key]);
}
