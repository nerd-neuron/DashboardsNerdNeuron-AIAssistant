"use client";

import { ChatReplies, ChatReply } from "@nerdneuron/ui-react";
import { CircleCheckBigIcon } from "lucide-react";
import { useState } from "react";

import type { ResultNoticeBlock } from "../../types";

export interface ResultNoticeCardProps {
  block: ResultNoticeBlock;
  /** "Look now": the result is seen; the page opens the task's thread and the assistant continues from it. */
  onLook: (block: ResultNoticeBlock) => Promise<void> | void;
  /** "Later": it stays marked ready in Tasks; the assistant brings it up at the next pause. */
  onLater: (block: ResultNoticeBlock) => void;
  settled?: boolean;
  disabled?: boolean;
}

/**
 * A background task finished: "Ready: your guest pool · Sponsor Ana's dinner · 240 people".
 * It never changes the subject — the person chooses to look now or later. "Look now" opens the
 * task's thread and asks the assistant to continue from it; "Later" leaves it in Tasks.
 */
export function ResultNoticeCard({ block, onLook, onLater, settled, disabled }: ResultNoticeCardProps) {
  const [choice, setChoice] = useState<"look" | "later" | null>(null);
  const done = settled || choice !== null;
  return (
    <div className="flex w-full flex-col gap-3 rounded-3xl border border-border bg-card p-4 shadow-soft" data-slot="assistant-result-notice">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
          <CircleCheckBigIcon aria-hidden className="size-4" />
        </span>
        <div className="min-w-0 text-sm">
          <p className="text-foreground">
            Ready: <span className="font-medium">{block.title}</span>
          </p>
          {block.thread ? <p className="mt-0.5 text-muted-foreground text-xs">{block.thread.title}</p> : null}
          {block.result ? <p className="mt-1 text-pretty text-muted-foreground">{block.result}</p> : null}
        </div>
      </div>
      {done ? (
        <p className="text-muted-foreground text-xs">{choice === "later" ? "Kept in Tasks for later." : "Opened."}</p>
      ) : (
        <ChatReplies>
          <ChatReply
            disabled={disabled}
            onClick={async () => {
              setChoice("look");
              await onLook(block);
            }}
            variant="primary"
          >
            Look now
          </ChatReply>
          <ChatReply
            disabled={disabled}
            onClick={() => {
              setChoice("later");
              onLater(block);
            }}
          >
            Later
          </ChatReply>
        </ChatReplies>
      )}
    </div>
  );
}
