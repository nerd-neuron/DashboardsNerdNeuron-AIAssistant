"use client";

import { Avatar } from "@momentumworld/ui-react";

import type { CardReply, FactsBlock } from "../../types";
import { CardReplies } from "./card-replies";
import { CardLinkButton, CardShell, Chips, Linkified, initialsOf } from "./card-shell";

export interface FactsCardProps {
  block: FactsBlock;
  onReply: (reply: CardReply) => void;
  settled?: boolean;
  disabled?: boolean;
}

/**
 * Labelled rows of facts — the demo's "My prediction" (who comes, who sponsors, the evening,
 * for you), its brief ("Lumen · Leadership dinner" with who / where / room / goal) and its
 * targeting criteria. Each row is a title and words, chips or logos; the last may be set apart
 * as what it means for them.
 */
export function FactsCard({ block, onReply, settled, disabled }: FactsCardProps) {
  const rows = (block.rows ?? []).filter((row) => row?.title);
  return (
    <CardShell label={block.label} note={block.note} slot="assistant-facts">
      {block.title ? <h3 className="text-balance font-serif text-foreground text-lg leading-snug">{block.title}</h3> : null}
      <dl className="flex flex-col divide-y divide-border">
        {rows.map((row) => (
          <div
            className={`grid gap-1 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-3 ${row.highlight ? "rounded-xl bg-secondary/60 px-3 sm:grid-cols-1" : ""}`}
            data-ada-item=""
            data-slot="assistant-facts-row"
            key={row.title}
          >
            <dt className="text-[11px] text-muted-foreground uppercase tracking-wider">{row.title}</dt>
            <dd className="flex min-w-0 flex-col gap-1.5">
              {row.text ? (
                <p className={`min-w-0 text-pretty break-words text-sm ${row.highlight ? "font-semibold text-foreground" : "text-foreground"}`}>
                  <Linkified text={row.text} />
                </p>
              ) : null}
              {row.link ? <CardLinkButton link={row.link} /> : null}
              <Chips chips={row.chips} />
              {row.logos?.length ? (
                <div className="flex flex-wrap gap-1.5" data-slot="assistant-facts-logos">
                  {row.logos.map((logo) => (
                    <Avatar alt={logo.name} className="rounded-md" initials={initialsOf(logo.name)} key={logo.name} size="sm" src={logo.logo_url ?? undefined} />
                  ))}
                </div>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
    </CardShell>
  );
}
