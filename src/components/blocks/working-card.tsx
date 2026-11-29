"use client";

import { ThinkingOrb } from "@nerdneuron/ui-react";
import { CircleCheckIcon, RotateCcwIcon } from "lucide-react";

import type { CardReply, WorkingBlock } from "../../types";
import { ACCENT_BG, HIGHLIGHT_TEXT } from "./accent-classes";
import { CardReplies } from "./card-replies";

export interface WorkingCardProps {
  block: WorkingBlock;
  onReply: (reply: CardReply) => void;
  /** Something came after this card: the work it showed is over (its answer is the next message). */
  settled?: boolean;
  disabled?: boolean;
}

const MAX_HINTS = 3;

/**
 * Background work, drawn as a card: a calm orb, what is being done, and up to three phases lit in turn. The phases
 * name what is being looked at and claim nothing — no counts, no percentages — because the card cannot know them.
 * Once the next message lands it settles into one quiet line instead of spinning forever above its own answer.
 * `retry` is the same card when the work did not finish: no alarm, the reassurance, and the way to try again.
 */
export function WorkingCard({ block, onReply, settled, disabled }: WorkingCardProps) {
  const retry = block.state === "retry";
  if (settled) {
    return (
      <div
        className="flex w-full items-center gap-2 px-1 text-muted-foreground text-xs"
        data-slot="assistant-working"
        data-state="done"
      >
        {retry ? <RotateCcwIcon aria-hidden className="size-3.5" /> : <CircleCheckIcon aria-hidden className="size-3.5" />}
        {block.title}
      </div>
    );
  }
  const hints = (block.hints ?? []).filter((hint) => typeof hint === "string" && hint.trim()).slice(0, MAX_HINTS);
  return (
    <div
      className="flex w-full flex-col gap-3 rounded-3xl border border-border bg-card p-4 shadow-soft"
      data-ada-card=""
      data-slot="assistant-working"
      data-state={retry ? "retry" : "working"}
    >
      <div className="flex items-center gap-3">
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
            retry ? `${ACCENT_BG} ${HIGHLIGHT_TEXT}` : "border border-border bg-background"
          }`}
        >
          {retry ? (
            <RotateCcwIcon aria-hidden className="size-4" />
          ) : (
            <ThinkingOrb aria-hidden size={20} speed={1} state="solving" />
          )}
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-foreground text-sm" role={retry ? undefined : "status"}>
            {block.title}
          </p>
          {retry && block.text ? <p className="text-muted-foreground text-xs">{block.text}</p> : null}
        </div>
      </div>
      {!retry ? (
        <>
          <div aria-hidden className="relative h-1 w-full overflow-hidden rounded-full bg-muted">
            <span className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-foreground/60" data-sweep="" />
          </div>
          {hints.length ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs">
              {hints.map((hint, index) => (
                <li data-hint="" key={hint} style={{ ["--k" as string]: index }}>
                  {hint}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
      )}
    </div>
  );
}
