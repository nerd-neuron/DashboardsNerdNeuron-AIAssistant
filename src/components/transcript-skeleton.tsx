"use client";

import { Skeleton } from "@nerdneuron/ui-react";

const SHAPE: { from: "assistant" | "user"; lines: number; width: string }[] = [
  { from: "assistant", lines: 2, width: "74%" },
  { from: "user", lines: 1, width: "42%" },
  { from: "assistant", lines: 3, width: "82%" },
];

/**
 * The conversation while it loads: bubbles where the messages will land, so a returning person is never shown a blank
 * pane (and never greeted as somebody new — not loaded is not empty). Still under reduced motion (the kit's Skeleton).
 */
export function TranscriptSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the conversation" className="flex flex-col gap-4" data-slot="assistant-transcript-skeleton" role="status">
      {SHAPE.map((bubble, index) => (
        <div className={bubble.from === "user" ? "flex justify-end" : "flex justify-start"} key={index}>
          <div
            className={
              bubble.from === "user"
                ? "flex flex-col gap-2 rounded-3xl rounded-br-lg bg-foreground/[0.07] px-4 py-3"
                : "flex flex-col gap-2 rounded-3xl rounded-bl-lg border border-black/[0.04] bg-card px-4 py-3 shadow-soft dark:border-white/[0.05]"
            }
            style={{ width: bubble.width }}
          >
            {Array.from({ length: bubble.lines }, (_, line) => (
              <Skeleton className="h-3 rounded-full" key={line} style={{ width: line === bubble.lines - 1 && bubble.lines > 1 ? "64%" : "100%" }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
