"use client";

import { cn } from "@nerdneuron/ui-react";

import { progressState, progressWords } from "../../progress";
import type { ProgressBlock } from "../../types";
import { ATTENTION_BG, ATTENTION_BG_DARK_LIFT } from "./accent-classes";

const LIGHT = `${ATTENTION_BG} ${ATTENTION_BG_DARK_LIFT}`;

export interface ProgressHeaderProps {
  block: ProgressBlock;
  /** The one-line version pinned at the top of the conversation: smaller, quieter, no room taken around it. */
  compact?: boolean;
  /** A step already behind the person (a message in the history): drawn quieter, so the current one stands out. */
  past?: boolean;
  className?: string;
}

/** Colour and width ease between steps; nothing moves for a person who asked for less motion. */
const EASE = "transition-[background-color,width] duration-300 ease-out motion-reduce:transition-none";

/**
 * Where the person is in the setup: "Step 3 of 7 · Products" on the left, "Question 2 of 4" on the right, and a bar —
 * one segment per section (done in ink, the current one in the brand's gold, the rest a quiet line), or, in a flow
 * without sections, one thin bar filled to the percentage. Drawn above the message's words, never after them.
 */
export function ProgressHeader({ block, compact = false, past = false, className }: ProgressHeaderProps) {
  const state = progressState(block);
  const words = progressWords(state);
  return (
    <div
      aria-label={words.label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={state.percent}
      className={cn("flex w-full min-w-0 flex-col", compact ? "gap-1 px-1" : "gap-2 px-1", past && "opacity-55", className)}
      data-compact={compact ? "" : undefined}
      data-past={past ? "" : undefined}
      data-slot={compact ? "assistant-progress-pinned" : "assistant-progress"}
      role="progressbar"
    >
      {words.step || words.title || words.question ? (
        <div
          className={cn(
            "flex min-w-0 items-baseline justify-between gap-3 leading-4 text-muted-foreground",
            compact ? "text-[11px]" : "text-xs",
          )}
        >
          <span className="min-w-0 truncate" data-slot="assistant-progress-step">
            {words.step}
            {words.step && words.title ? (
              <>
                {" "}
                <span className="opacity-60">·</span>{" "}
              </>
            ) : null}
            {words.title ? <span className={cn("font-medium", compact ? "text-foreground/80" : "text-foreground")}>{words.title}</span> : null}
          </span>
          {words.question ? (
            <span className="shrink-0 tabular-nums" data-slot="assistant-progress-question">
              {words.question}
            </span>
          ) : null}
        </div>
      ) : null}
      {state.steps ? (
        <div className="flex w-full gap-1.5" data-slot="assistant-progress-segments">
          {Array.from({ length: state.steps }, (_, index) => {
            const at = index + 1 < state.step ? "done" : index + 1 === state.step ? "current" : "ahead";
            return (
              <span
                className={cn(
                  "h-[3px] min-w-0 flex-1 rounded-full",
                  EASE,
                  at === "done" ? "bg-foreground" : at === "current" ? LIGHT : "bg-foreground/10",
                )}
                data-state={at}
                key={state.labels[index] ? `${index}-${state.labels[index]}` : index}
                title={state.labels[index] || undefined}
              />
            );
          })}
        </div>
      ) : (
        <div className="h-[3px] w-full overflow-hidden rounded-full bg-foreground/10" data-slot="assistant-progress-track">
          <span className={cn("block h-full rounded-full", EASE, LIGHT)} style={{ width: `${state.percent}%` }} />
        </div>
      )}
    </div>
  );
}
