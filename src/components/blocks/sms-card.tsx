"use client";

import { ChatMessageBubble } from "@momentumworld/ui-react";
import { MessageCircleIcon } from "lucide-react";

import type { CardReply, SmsBlock } from "../../types";
import { CardReplies } from "./card-replies";
import { CardShell } from "./card-shell";

export interface SmsCardProps {
  block: SmsBlock;
  onReply: (reply: CardReply) => void;
  settled?: boolean;
  disabled?: boolean;
}

/**
 * A text message the person was just sent, drawn as their phone shows it — who it is from and their number, when,
 * and the thread: theirs on the left, the person's own on the right — so "Reply YES to my text" has something to
 * point at. Plain text only, its line breaks kept.
 */
export function SmsCard({ block, onReply, settled, disabled }: SmsCardProps) {
  const messages = (block.messages ?? []).filter((message) => message?.text);
  const initial = /[\p{L}\p{N}]/u.exec(block.sender ?? "")?.[0]?.toUpperCase();
  const isCountryClub = /^\s*country\s*club\s*$/i.test(block.sender ?? "");
  return (
    <CardShell slot="assistant-sms">
      <div className="mx-auto flex w-full max-w-xs flex-col rounded-[1.75rem] border-[6px] border-[var(--assistant-accent,var(--primary))] bg-background p-3" data-slot="assistant-sms-phone">
        <div className="flex flex-col items-center border-border border-b pb-2.5 text-center" data-slot="assistant-sms-from">
          {isCountryClub ? (
            <img alt="Country Club" className="mb-1.5 h-8 w-auto dark:invert" data-slot="assistant-sms-logo" src="/branding/LogoType.svg" />
          ) : (
            <span aria-hidden className="mb-1.5 flex size-9 items-center justify-center rounded-full bg-[var(--assistant-accent,var(--primary))] font-serif text-base text-[var(--assistant-accent-foreground,var(--primary-foreground))]">
              {initial ?? <MessageCircleIcon className="size-4" />}
            </span>
          )}
          <p className="font-semibold text-foreground text-sm">{block.sender}</p>
          {block.number ? <p className="text-muted-foreground text-xs tabular-nums">{block.number}</p> : null}
        </div>
        <p className="py-2 text-center text-[11px] text-muted-foreground">{["Text message", block.time].filter(Boolean).join(" · ")}</p>
        <div className="flex flex-col gap-1.5">
          {messages.map((message, index) => (
            <div
              className={`flex ${message.from === "me" ? "justify-end" : "justify-start"}`}
              data-from={message.from}
              data-slot="assistant-sms-message"
              // biome-ignore lint/suspicious/noArrayIndexKey: the thread's lines, in order
              key={index}
            >
              <ChatMessageBubble className="whitespace-pre-wrap" from={message.from === "me" ? "user" : "assistant"}>
                {message.text}
              </ChatMessageBubble>
            </div>
          ))}
        </div>
      </div>
      {block.note ? <p className="text-pretty text-center text-muted-foreground text-xs leading-relaxed">{block.note}</p> : null}
      <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
    </CardShell>
  );
}
