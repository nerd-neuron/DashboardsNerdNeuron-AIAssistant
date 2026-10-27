"use client";

import type { CardReply, EarningsBlock } from "../../types";
import { CardReplies } from "./card-replies";
import { AmountStrip, CardShell, CheckList } from "./card-shell";

// The picked column wears the assistant's accent (`src/theme.ts`); each falls back to the kit token it was before.
const ACCENT_BORDER = "border-[var(--assistant-accent,var(--primary))]";
const ACCENT_BG = "bg-[var(--assistant-accent,var(--primary))]";
const ACCENT_TEXT = "text-[var(--assistant-accent-foreground,var(--primary-foreground))]";
const ACCENT_TEXT_SOFT = "text-[color-mix(in_oklab,var(--assistant-accent-foreground,var(--primary-foreground))_80%,transparent)]";
const HIGHLIGHT_TEXT = "text-[var(--assistant-highlight,var(--brand))]";

export interface EarningsCardProps {
  block: EarningsBlock;
  onReply: (reply: CardReply) => void;
  settled?: boolean;
  disabled?: boolean;
}

/**
 * Earnings or profit, as the demo shows a host: one amount with its note, the same amount
 * across choices (once a month · twice a month · every week) with the chosen one marked, how
 * one evening adds up, and the fine print that says it is an estimate. A plan has no single
 * amount — its figure is the comparison (worst case · likely · best case) — so its label sits
 * above that as the card's eyebrow, and what the figures rest on follows as checked lines.
 */
export function EarningsCard({ block, onReply, settled, disabled }: EarningsCardProps) {
  const points = (block.points ?? []).filter((point) => point?.title);
  return (
    <CardShell label={block.amount ? undefined : block.label} note={block.amount ? undefined : block.note} slot="assistant-earnings">
      {block.amount ? (
        <div className="rounded-xl border border-border px-4 py-3" data-slot="assistant-earnings-amount">
          <p className="text-[11px] text-muted-foreground uppercase tracking-wider">{block.label}</p>
          <p className="font-semibold text-2xl text-foreground tracking-tight">{block.amount}</p>
          {block.note ? <p className="mt-1 text-pretty text-muted-foreground text-xs leading-relaxed">{block.note}</p> : null}
        </div>
      ) : null}
      {block.compare?.length ? (
        // A plan's cases are its figure: side by side even on a phone, where three stacked cards ran a screen tall.
        // The marked one is emphasised as the tab's plan draws it — a dark card, gold label, light figure — not
        // with a picker's selected ring: nothing here is tapped, and a black border on grey read as a choice
        // (2026-10-18). Centred and balanced, with a phone's narrower padding and caption, so the three wrap alike.
        <div className={`grid gap-1.5 sm:gap-2 ${block.amount ? "sm:grid-cols-3" : "grid-cols-3"}`} data-slot="assistant-earnings-compare">
          {block.compare.map((column) => (
            <div
              className={`flex flex-col items-center rounded-xl border px-2 py-2.5 text-center sm:px-3 ${
                column.picked ? `${ACCENT_BORDER} ${ACCENT_BG} ${ACCENT_TEXT}` : "border-border"
              }`}
              data-picked={column.picked ? "" : undefined}
              key={column.label}
            >
              <p
                className={`text-balance font-medium text-[11px] uppercase tracking-wider ${
                  column.picked ? HIGHLIGHT_TEXT : "text-muted-foreground"
                }`}
              >
                {column.label}
              </p>
              <p className={`font-serif text-xl tracking-tight sm:text-2xl ${column.picked ? ACCENT_TEXT : "text-foreground"}`}>
                {column.value}
              </p>
              {column.caption ? (
                <p
                  className={`text-balance text-[11px] leading-snug sm:text-xs ${
                    column.picked ? ACCENT_TEXT_SOFT : "text-muted-foreground"
                  }`}
                >
                  {column.caption}
                </p>
              ) : null}
              {column.rooms ? (
                <p
                  className={`mt-1 font-medium text-[11px] uppercase tracking-wider ${
                    column.picked ? HIGHLIGHT_TEXT : "text-foreground"
                  }`}
                  data-slot="assistant-earnings-rooms"
                >
                  {column.rooms}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {block.strip ? <AmountStrip items={block.strip.items ?? []} total={block.strip.total} /> : null}
      <CheckList items={points} />
      {block.fine_print ? <p className="text-pretty text-muted-foreground text-xs leading-relaxed">{block.fine_print}</p> : null}
      <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
    </CardShell>
  );
}
