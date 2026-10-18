"use client";

import { Avatar, Timeline, TimelineContent, TimelineDot, TimelineItem, TimelineTime, TimelineTitle } from "@momentumworld/ui-react";

import type { CardReply, ProfileBlock } from "../../types";
import { CardReplies } from "./card-replies";
import { CardShell, PersonLine, initialsOf } from "./card-shell";

export interface ProfileCardProps {
  block: ProfileBlock;
  onReply: (reply: CardReply) => void;
  settled?: boolean;
  disabled?: boolean;
}

/**
 * "What we know" — the demo's opening card: the person's face, name, title and company, their
 * organization when one matters (StartX), and where they were before as a short timeline. The
 * assistant shows it and asks "Is it right?"; the replies carry the answer.
 */
export function ProfileCard({ block, onReply, settled, disabled }: ProfileCardProps) {
  const career = (block.career ?? []).filter((step) => step?.title);
  return (
    <CardShell label={block.label ?? "What we know"} note={block.note} slot="assistant-profile">
      <PersonLine person={block.person} size="lg" />
      {block.organization?.name ? (
        <div className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5" data-slot="assistant-profile-org">
          <Avatar
            alt={block.organization.name}
            className="rounded-lg"
            initials={initialsOf(block.organization.name)}
            size="sm"
            src={block.organization.logo_url ?? undefined}
          />
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground text-sm">{block.organization.name}</p>
            {block.organization.about ? <p className="text-pretty text-foreground/80 text-xs">{block.organization.about}</p> : null}
            {block.organization.detail ? <p className="text-muted-foreground text-xs">{block.organization.detail}</p> : null}
          </div>
        </div>
      ) : null}
      {career.length ? (
        <div>
          <p className="mb-2 text-[11px] text-muted-foreground uppercase tracking-wider">Before that</p>
          <Timeline>
            {career.map((step) => (
              <TimelineItem className="gap-3" key={`${step.title}-${step.company ?? ""}`}>
                <TimelineDot className="mt-1 size-2.5" />
                <TimelineContent className="flex min-w-0 flex-1 flex-row items-start justify-between gap-3 pb-2">
                  <div className="min-w-0">
                    <TimelineTitle className="text-sm">{step.title}</TimelineTitle>
                    {step.company ? <p className="text-muted-foreground text-xs">{step.company}</p> : null}
                  </div>
                  {step.years ? <TimelineTime className="shrink-0 text-muted-foreground text-xs tabular-nums">{step.years}</TimelineTime> : null}
                </TimelineContent>
              </TimelineItem>
            ))}
          </Timeline>
        </div>
      ) : null}
      <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
    </CardShell>
  );
}
