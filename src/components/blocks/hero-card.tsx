"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@momentumworld/ui-react";

import type { CardReply, HeroBlock } from "../../types";
import { CardReplies } from "./card-replies";
import { CardShell, CheckMark, initialsOf } from "./card-shell";

export interface HeroCardProps {
  block: HeroBlock;
  onReply: (reply: CardReply) => void;
  settled?: boolean;
  disabled?: boolean;
}

/** The person's photograph filling its panel, their name and caption over the foot of it; initials while there is none. */
function Portrait({ person }: { person: NonNullable<HeroBlock["person"]> }) {
  return (
    <div className="relative h-48 shrink-0 @xs:h-auto @xs:min-h-52 @xs:w-32 @sm:w-40" data-slot="assistant-hero-portrait">
      <Avatar className="absolute inset-0 size-full rounded-none bg-primary-foreground/10">
        {person.avatar_url ? <AvatarImage alt={person.name} className="object-[center_25%]" src={person.avatar_url} /> : null}
        <AvatarFallback className="bg-transparent pb-10 font-serif text-4xl text-primary-foreground/70">{initialsOf(person.name)}</AvatarFallback>
      </Avatar>
      {/* The chip may grow to the photo's width (never past it). The label stays on ONE line and is never cut: on the
          narrow side-by-side portrait it gets less padding and tighter tracking so "CLUB FOUNDER" fits (it read "CLUB FOUND…"). */}
      <div className="absolute bottom-1.5 left-1.5 max-w-[calc(100%-0.75rem)] rounded-lg bg-primary/80 px-2 py-1.5 backdrop-blur-sm @sm:bottom-2 @sm:left-2 @sm:max-w-[calc(100%-1rem)] @sm:px-2.5">
        {/* Up to two lines: her own name, on the card about her name, was cut to "Test Maya Found…" (2026-10-18). */}
        <p className="line-clamp-2 break-words font-serif text-primary-foreground text-sm leading-snug">{person.name}</p>
        {person.caption ? <p className="whitespace-nowrap font-medium text-[10px] text-brand uppercase tracking-wide @sm:tracking-wider">{person.caption}</p> : null}
      </div>
    </div>
  );
}

/**
 * The opening of a flow — the dinner club's "Your name on the door": the person it is for, large, beside what it
 * promises, on the dark band the offer card's dinner sits on. Gold is the kit's `brand`, which is made for exactly
 * that inverted surface. Side by side down to a phone's width, as the design has it; only a narrower pane puts the
 * portrait above the words.
 */
export function HeroCard({ block, onReply, settled, disabled }: HeroCardProps) {
  const points = (block.points ?? []).filter(Boolean);
  return (
    <CardShell slot="assistant-hero">
      <div className="@container">
        <div className="flex flex-col overflow-hidden rounded-xl bg-primary text-primary-foreground @xs:flex-row" data-slot="assistant-hero-band">
          {block.person?.name ? <Portrait person={block.person} /> : null}
          <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 @sm:p-5">
            {block.kicker ? <p className="text-balance font-medium text-[11px] text-brand uppercase tracking-wider">{block.kicker}</p> : null}
            {/* Balanced, so a phone breaks "Your name / on the door." rather than leaving "door." alone on a line. */}
            <h3 className="whitespace-pre-line text-balance font-serif text-xl leading-snug @md:text-2xl">{block.headline}</h3>
            {points.length ? (
              <ul className="flex flex-col gap-1.5" data-slot="assistant-hero-points">
                {points.map((point) => (
                  <li className="flex items-start gap-2 text-primary-foreground/85 text-sm" key={point}>
                    <CheckMark className="mt-0.5 size-4 shrink-0 text-brand" />
                    <span className="min-w-0 text-pretty">{point}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {block.footer ? (
              <p className="mt-auto text-primary-foreground/60 text-xs" data-slot="assistant-hero-footer">
                {block.footer}
              </p>
            ) : null}
          </div>
        </div>
      </div>
      <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
    </CardShell>
  );
}
