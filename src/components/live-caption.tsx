"use client";

import { type RefObject, useLayoutEffect, useRef } from "react";

import { useWordReveal } from "../hooks/use-word-reveal";

function atItsMaxHeight(field: HTMLTextAreaElement): boolean {
  const max = Number.parseFloat(getComputedStyle(field).maxHeight);
  return Number.isFinite(max) && field.clientHeight >= max - 1;
}

/**
 * The person's words as they are heard, drawn exactly over the composer's text box while they dictate: the box's
 * own text is made transparent (so nothing is doubled) and THIS draws it, each new word easing in — opacity and
 * blur together, ~200 ms — while the words already shown never move or re-animate. Same box, same font, same
 * wrapping, so when dictation ends and the box's text comes back there is nothing to jump.
 *
 * `lead` is what was already in the box before they started: drawn plain, never animated.
 */
export function LiveCaption({
  textarea,
  lead,
  heard,
  leaving,
}: {
  textarea: RefObject<HTMLTextAreaElement | null>;
  lead: string;
  heard: string;
  leaving: boolean;
}) {
  const words = useWordReveal(heard);
  const box = useRef<HTMLDivElement>(null);
  const wordCount = useRef(0);
  wordCount.current = words.length;

  // Follow the text box: its place in the composer, its size, and its scroll (a long dictation scrolls).
  const follow = (scrollToEnd: boolean) => {
    const field = textarea.current;
    const overlay = box.current;
    if (!field || !overlay) return;
    overlay.style.left = `${field.offsetLeft}px`;
    overlay.style.top = `${field.offsetTop}px`;
    overlay.style.width = `${field.offsetWidth}px`;
    overlay.style.height = `${field.offsetHeight}px`;
    // Only follow the end once there are new words at it; the text that was already there stays exactly where it is.
    // And only when the box cannot grow any further: while it can, it is about to (its auto-size runs after this),
    // and scrolling it now would push the first line up for a frame.
    if (scrollToEnd && field.scrollHeight > field.clientHeight && atItsMaxHeight(field)) field.scrollTop = field.scrollHeight;
    overlay.scrollTop = field.scrollTop;
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: every new word is the trigger
  useLayoutEffect(() => follow(words.length > 0), [textarea, words.length, lead, heard]);

  // The text box grows after the words that grew it (its own auto-size runs later), and the page can move it:
  // follow its box whenever that changes, in the frame it changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: follow only reads refs
  useLayoutEffect(() => {
    const field = textarea.current;
    if (!field || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => follow(wordCount.current > 0));
    observer.observe(field);
    return () => observer.disconnect();
  }, [textarea]);

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute overflow-hidden whitespace-pre-wrap break-words py-1.5 text-foreground text-sm"
      data-leaving={leaving ? "" : undefined}
      data-slot="assistant-voice-caption"
      ref={box}
    >
      {lead}
      {lead && words.length ? " " : ""}
      {words.map((word) => (
        <span key={word.key}>
          <span
            className="ada-w"
            data-word=""
            style={word.delay ? ({ "--ada-d": `${Math.round(word.delay)}ms` } as React.CSSProperties) : undefined}
          >
            {word.text}
          </span>{" "}
        </span>
      ))}
    </div>
  );
}
