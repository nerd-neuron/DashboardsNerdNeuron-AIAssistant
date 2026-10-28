"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@momentumworld/ui-react";

import type { CardReply, HeroBlock } from "../../types";
import { CardReplies } from "./card-replies";
import { ACCENT_BG, ACCENT_BG_80, HIGHLIGHT_TEXT, ON_ACCENT, ON_ACCENT_60, ON_ACCENT_70, ON_ACCENT_85, ON_ACCENT_BG_10 } from "./accent-classes";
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
      <Avatar className={`absolute inset-0 size-full rounded-none ${ON_ACCENT_BG_10}`}>
        {person.avatar_url ? <AvatarImage alt={person.name} className="object-[center_25%]" src={person.avatar_url} /> : null}
        <AvatarFallback className={`bg-transparent pb-10 font-serif text-4xl ${ON_ACCENT_70}`}>{initialsOf(person.name)}</AvatarFallback>
      </Avatar>
      {/* The chip may grow to the photo's width (never past it). The label stays on ONE line and is never cut: on the
          narrow side-by-side portrait it gets less padding and tighter tracking so "CLUB FOUNDER" fits (it read "CLUB FOUND…"). */}
      <div
        className={`absolute bottom-1.5 left-1.5 max-w-[calc(100%-0.75rem)] rounded-lg ${ACCENT_BG_80} px-2 py-1.5 backdrop-blur-sm @sm:bottom-2 @sm:left-2 @sm:max-w-[calc(100%-1rem)] @sm:px-2.5`}
      >
        {/* Up to two lines: her own name, on the card about her name, was cut to "Test Maya Found…" (2026-10-18). */}
        <p className={`line-clamp-2 break-words font-serif ${ON_ACCENT} text-sm leading-snug`}>{person.name}</p>
        {person.caption ? (
          <p className={`whitespace-nowrap font-medium text-[10px] ${HIGHLIGHT_TEXT} uppercase tracking-wide @sm:tracking-wider`}>{person.caption}</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The opening of a flow — the dinner club's "Your name on the door": the person it is for, large, beside what it
 * promises, on the dark band the offer card's dinner sits on. The band is the assistant's accent and its gold is the
 * highlight (`src/theme.ts`): with no theme, the kit's `primary` and `brand`, which are made for exactly that inverted
 * surface; a brand whose primary IS its accent colour sets its own pair. Side by side down to a phone's width, as the
 * design has it; only a narrower pane puts the portrait above the words.
 */
export function HeroCard({ block, onReply, settled, disabled }: HeroCardProps) {
  const points = (block.points ?? []).filter(Boolean);
  return (
    <CardShell slot="assistant-hero">
      <div className="@container">
        <div className={`flex flex-col overflow-hidden rounded-xl ${ACCENT_BG} ${ON_ACCENT} @xs:flex-row`} data-slot="assistant-hero-band">
          {block.person?.name ? <Portrait person={block.person} /> : null}
          <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 @sm:p-5">
            {block.kicker ? <p className={`text-balance font-medium text-[11px] ${HIGHLIGHT_TEXT} uppercase tracking-wider`}>{block.kicker}</p> : null}
            {/* Balanced, so a phone breaks "Your name / on the door." rather than leaving "door." alone on a line. */}
            <h3 className="whitespace-pre-line text-balance font-serif text-xl leading-snug @md:text-2xl">{block.headline}</h3>
            {points.length ? (
              <ul className="flex flex-col gap-1.5" data-slot="assistant-hero-points">
                {points.map((point) => (
                  <li className={`flex items-start gap-2 ${ON_ACCENT_85} text-sm`} key={point}>
                    <CheckMark className={`mt-0.5 size-4 shrink-0 ${HIGHLIGHT_TEXT}`} />
                    <span className="min-w-0 text-pretty">{point}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {block.footer ? (
              <p className={`mt-auto ${ON_ACCENT_60} text-xs`} data-slot="assistant-hero-footer">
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
