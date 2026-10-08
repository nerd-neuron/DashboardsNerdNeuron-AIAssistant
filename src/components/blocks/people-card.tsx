"use client";

import type { CardReply, PeopleBlock } from "../../types";
import { CardReplies } from "./card-replies";
import { CardShell, Chips, PersonLine } from "./card-shell";

export interface PeopleCardProps {
  block: PeopleBlock;
  onReply: (reply: CardReply) => void;
  settled?: boolean;
  disabled?: boolean;
}

/**
 * A few people as name, title and company — the demo's profiles from an uploaded member list,
 * with the counts by role under them. Privacy is the shape: no contact detail has a place here.
 */
export function PeopleCard({ block, onReply, settled, disabled }: PeopleCardProps) {
  const people = (block.people ?? []).filter((person) => person?.name);
  return (
    <CardShell label={block.label} note={block.note} slot="assistant-people">
      <div className="grid gap-2.5 sm:grid-cols-2">
        {people.map((person) => (
          <PersonLine key={`${person.name}-${person.company ?? ""}`} person={person} size="sm" />
        ))}
      </div>
      {block.more ? <p className="text-muted-foreground text-xs">+{block.more} more</p> : null}
      <Chips chips={block.counts} />
      <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
    </CardShell>
  );
}
