"use client";

import { type RefObject, useLayoutEffect, useRef } from "react";

import { useWordReveal } from "../hooks/use-word-reveal";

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

  // Follow the text box: its place in the composer, its size, and its scroll (a long dictation scrolls).
  // biome-ignore lint/correctness/useExhaustiveDependencies: every new word is the trigger
  useLayoutEffect(() => {
    const field = textarea.current;
    const overlay = box.current;
    if (!field || !overlay) return;
    overlay.style.left = `${field.offsetLeft}px`;
    overlay.style.top = `${field.offsetTop}px`;
    overlay.style.width = `${field.offsetWidth}px`;
    overlay.style.height = `${field.offsetHeight}px`;
    field.scrollTop = field.scrollHeight;
    overlay.scrollTop = field.scrollTop;
  }, [textarea, words.length, lead, heard]);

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
