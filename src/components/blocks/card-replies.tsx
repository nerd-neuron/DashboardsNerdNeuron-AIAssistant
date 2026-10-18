"use client";

import { ChatReplies, ChatRepliesRow, ChatReply } from "@momentumworld/ui-react";
import { useState } from "react";

import { useAppNavigate } from "../../hooks/use-app-navigate";
import type { CardReplies as CardRepliesShape, CardReply } from "../../types";
import { safeUrl } from "./card-shell";

export interface CardRepliesProps {
  replies?: CardRepliesShape | null;
  /** The person tapped one: send its text, or open the composer with it. */
  onReply: (reply: CardReply) => void;
  /** Something the person said came after the card: the replies are spent. */
  settled?: boolean;
  disabled?: boolean;
}

/**
 * The replies under a card — the demo's primary button ("Yes, that's me", "Continue") with
 * the secondary chips beside it ("That's not quite me", "Add a note"). Where the person's own
 * message would appear, because tapping one is them speaking. A reply that composes rather
 * than sends ("Add a note"), or only goes to a page, spends nothing: the card stays answerable.
 */
export function CardReplies({ replies, onReply, settled, disabled }: CardRepliesProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const navigate = useAppNavigate();
  if (!replies?.primary?.label) return null;
  // Once their own bubble follows, it is the answer: a caption of the pressed label above it said everything twice
  // ("Let's start", then "Let's start" — production, 2026-10-18). The caption only bridges the moment before it lands.
  if (settled) return null;
  if (picked) {
    return (
      <p className="text-muted-foreground text-xs" data-slot="assistant-card-replied">
        {picked}
      </p>
    );
  }
  const act = (reply: CardReply) => {
    if (reply.action === "open") {
      // A page in a new tab; the card stays answerable for when they come back ("Done").
      const href = safeUrl(reply.url);
      if (href) window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    if (reply.action === "navigate") {
      // A page of this app, beside the conversation; nothing is said, so the card stays answerable too.
      navigate(reply.href);
      return;
    }
    if (reply.action === "compose") {
      onReply(reply);
      return;
    }
    setPicked(reply.label);
    onReply(reply);
  };
  const secondary = (replies.secondary ?? []).filter((reply) => reply?.label);
  return (
    <ChatReplies className="items-stretch sm:items-end" data-slot="assistant-card-replies">
      {/* Full width on a phone: its label sits in the middle, not pushed to the left under right-aligned chips. */}
      <ChatReply className="justify-center" disabled={disabled} onClick={() => act(replies.primary)} variant="primary">
        {replies.primary.label}
      </ChatReply>
      {secondary.length ? (
        <ChatRepliesRow>
          {secondary.map((reply, index) => (
            <ChatReply disabled={disabled} index={index + 1} key={reply.label} onClick={() => act(reply)}>
              {reply.label}
            </ChatReply>
          ))}
        </ChatRepliesRow>
      ) : null}
    </ChatReplies>
  );
}
