"use client";

import type { CardReply, OfferBlock } from "../../types";
import { ACCENT_BG, ON_ACCENT, ON_ACCENT_80 } from "./accent-classes";
import { CardReplies } from "./card-replies";
import { AmountStrip, CardShell, CheckList, PersonLine } from "./card-shell";

export interface OfferCardProps {
  block: OfferBlock;
  onReply: (reply: CardReply) => void;
  settled?: boolean;
  disabled?: boolean;
}

/**
 * An offer, as the demo shows a sponsor its invitation: who hosts, the dinner on a dark band,
 * what the sponsor gets, what it costs, and the fine print.
 */
export function OfferCard({ block, onReply, settled, disabled }: OfferCardProps) {
  return (
    <CardShell label={block.label ?? "The invitation"} note={block.note} slot="assistant-offer">
      {block.host?.name ? (
        <div>
          <p className="mb-1.5 text-[11px] text-muted-foreground uppercase tracking-wider">Hosted by</p>
          <PersonLine person={block.host} />
        </div>
      ) : null}
      <div className={`rounded-xl ${ACCENT_BG} px-4 py-3 ${ON_ACCENT}`} data-slot="assistant-offer-band">
        <p className="text-balance font-serif text-lg leading-snug">{block.headline}</p>
        {block.detail ? <p className={`mt-0.5 text-pretty ${ON_ACCENT_80} text-xs`}>{block.detail}</p> : null}
      </div>
      <CheckList items={block.includes} />
      {block.costs?.length ? <AmountStrip items={block.costs} /> : null}
      {block.fine_print ? <p className="text-pretty text-muted-foreground text-xs leading-relaxed">{block.fine_print}</p> : null}
      <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
    </CardShell>
  );
}
