"use client";

import type { CardReply, EarningsBlock } from "../../types";
import { CardReplies } from "./card-replies";
import { AmountStrip, CardShell } from "./card-shell";

export interface EarningsCardProps {
  block: EarningsBlock;
  onReply: (reply: CardReply) => void;
  settled?: boolean;
  disabled?: boolean;
}

/**
 * Earnings or profit, as the demo shows a host: one amount with its note, the same amount
 * across choices (once a month · twice a month · every week) with the chosen one marked, how
 * one evening adds up, and the fine print that says it is an estimate.
 */
export function EarningsCard({ block, onReply, settled, disabled }: EarningsCardProps) {
  return (
    <CardShell slot="assistant-earnings">
      <div className="rounded-xl border border-border px-4 py-3" data-slot="assistant-earnings-amount">
        <p className="text-[11px] text-muted-foreground uppercase tracking-wider">{block.label}</p>
        <p className="font-semibold text-2xl text-foreground tracking-tight">{block.amount}</p>
        {block.note ? <p className="mt-1 text-muted-foreground text-xs leading-relaxed">{block.note}</p> : null}
      </div>
      {block.compare?.length ? (
        <div className="grid gap-2 sm:grid-cols-3" data-slot="assistant-earnings-compare">
          {block.compare.map((column) => (
            <div
              className={`rounded-xl border px-3 py-2.5 ${column.picked ? "border-primary bg-primary/6 ring-1 ring-primary" : "border-border"}`}
              data-picked={column.picked ? "" : undefined}
              key={column.label}
            >
              <p className="text-muted-foreground text-xs">{column.label}</p>
              <p className="font-semibold text-foreground text-lg tracking-tight">{column.value}</p>
              {column.caption ? <p className="text-muted-foreground text-xs">{column.caption}</p> : null}
            </div>
          ))}
        </div>
      ) : null}
      {block.strip ? <AmountStrip items={block.strip.items ?? []} total={block.strip.total} /> : null}
      {block.fine_print ? <p className="text-muted-foreground text-xs leading-relaxed">{block.fine_print}</p> : null}
      <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
    </CardShell>
  );
}
