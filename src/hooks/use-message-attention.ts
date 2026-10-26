"use client";

import { type RefObject, useEffect } from "react";
import { prefersReducedMotion } from "../motion";

/** The attribute the light is drawn from (`MOTION_CSS`): `sweep`, then `glow`, or `still` under reduced motion. */
export const ATTENTION_ATTR = "data-ada-attention";
/** A beat after the message is drawn, so its own entrance (the rise, a card opening) has played first. */
export const ATTENTION_DELAY_MS = 450;
/** The light runs around the frame twice (`ada-attn-spin`, 1.1 s a loop). */
export const ATTENTION_SWEEP_MS = 2_200;
/** Then a soft steady glow that fades out (`ada-attn-glow`). */
export const ATTENTION_GLOW_MS = 3_200;

/**
 * The frame the light runs around in a message's row: its last card (a question, a link, a plan) — the thing the
 * person is asked to answer — or else its last bubble. Null when the row draws neither.
 */
export function attentionTarget(row: Element): HTMLElement | null {
  const cards = row.querySelectorAll<HTMLElement>("[data-ada-card]");
  if (cards.length) return cards[cards.length - 1] ?? null;
  const bubbles = row.querySelectorAll<HTMLElement>('[data-slot="chat-message-bubble"]');
  return bubbles.length ? (bubbles[bubbles.length - 1] ?? null) : null;
}

/**
 * Draws the eye to the cued message (`newMessageCue`) once it is on screen: a gold light runs around its frame twice,
 * then rests as a soft glow that fades within a few seconds. Under reduced motion, a still ring instead. It starts when
 * the row is first drawn — a message the host holds back (`holdMessage`) is not drawn, so the light waits for it — and
 * ends at once when the cue is cleared (any touch of the pane, an answer).
 *
 * Only an attribute is set on the frame, never a child added: the light is its pseudo-elements, moved by `transform`
 * and `opacity` alone, so it runs on the compositor.
 */
export function useMessageAttention(root: RefObject<HTMLElement | null>, messageId: string | null): void {
  useEffect(() => {
    const node = root.current;
    if (!node || !messageId) return;
    let target: HTMLElement | null = null;
    let observer: MutationObserver | null = null;
    const timers: number[] = [];
    const later = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    const light = () => {
      const row = node.querySelector("[data-ada-new]");
      const frame = row ? attentionTarget(row) : null;
      if (!frame) return false;
      target = frame;
      if (prefersReducedMotion()) {
        frame.setAttribute(ATTENTION_ATTR, "still");
        return true;
      }
      later(ATTENTION_DELAY_MS, () => frame.setAttribute(ATTENTION_ATTR, "sweep"));
      later(ATTENTION_DELAY_MS + ATTENTION_SWEEP_MS, () => frame.setAttribute(ATTENTION_ATTR, "glow"));
      later(ATTENTION_DELAY_MS + ATTENTION_SWEEP_MS + ATTENTION_GLOW_MS, () => frame.removeAttribute(ATTENTION_ATTR));
      return true;
    };
    if (!light() && typeof MutationObserver !== "undefined") {
      observer = new MutationObserver(() => {
        if (light()) observer?.disconnect();
      });
      observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-ada-new"] });
    }
    return () => {
      observer?.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
      (target as HTMLElement | null)?.removeAttribute(ATTENTION_ATTR);
    };
  }, [root, messageId]);
}
