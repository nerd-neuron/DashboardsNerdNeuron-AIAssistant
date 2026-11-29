"use client";

import { ChatReplies, ChatRepliesRow, ChatReply } from "@nerdneuron/ui-react";
import { ArrowLeftRightIcon } from "lucide-react";
import { useState } from "react";

import type { FocusSwitchBlock } from "../../types";

export interface FocusSwitchCardProps {
  block: FocusSwitchBlock;
  /** The person accepted: move there, then send the request they made. */
  onOpen: (block: FocusSwitchBlock) => Promise<void> | void;
  /** They meant the event on their screen. */
  onStay: (block: FocusSwitchBlock) => void;
  /** Answered already (a later message followed it). */
  settled?: boolean;
  disabled?: boolean;
}

function when(block: FocusSwitchBlock): string {
  const parts: string[] = [];
  if (block.to.date) {
    const date = new Date(`${block.to.date}T12:00:00`);
    if (!Number.isNaN(date.getTime())) {
      parts.push(date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }));
    }
  }
  if (block.to.city) parts.push(block.to.city);
  return parts.join(" · ");
}

/**
 * "You're on A — this is about B." The assistant never acts on an event the person is not
 * looking at; it asks, and the page moves only on their yes. Then the request they made goes
 * again from B, so the answer is about the right dinner.
 */
export function FocusSwitchCard({ block, onOpen, onStay, settled, disabled }: FocusSwitchCardProps) {
  const [choice, setChoice] = useState<"open" | "stay" | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = settled || choice !== null;
  const detail = when(block);
  return (
    <div className="flex w-full flex-col gap-3 rounded-3xl border border-border bg-card p-4 shadow-soft" data-slot="assistant-focus-switch">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <ArrowLeftRightIcon aria-hidden className="size-4" />
        </span>
        <div className="min-w-0 text-sm">
          <p className="text-foreground">
            {block.from ? (
              <>
                You're on <span className="font-medium">{block.from.title}</span> — this is about{" "}
                <span className="font-medium">{block.to.title}</span>.
              </>
            ) : (
              <>
                This is about <span className="font-medium">{block.to.title}</span>.
              </>
            )}
          </p>
          {block.reason ? <p className="mt-1 text-pretty text-muted-foreground">{block.reason}</p> : null}
          {detail ? <p className="mt-1 text-muted-foreground text-xs">{detail}</p> : null}
        </div>
      </div>
      {error ? <p role="alert" className="text-destructive text-sm">{error}</p> : null}
      {done ? (
        <p className="text-muted-foreground text-xs">{choice === "stay" ? "Staying here." : `Opened ${block.to.title}.`}</p>
      ) : (
        <ChatReplies>
          <ChatReply
            disabled={disabled || pending}
            onClick={async () => {
              setPending(true);
              setError(null);
              try {
                await onOpen(block);
                setChoice("open");
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : "The switch could not be confirmed. Try again.");
              } finally {
                setPending(false);
              }
            }}
            variant="primary"
          >
            Open {block.to.title}
          </ChatReply>
          {block.from ? (
            <ChatRepliesRow>
              <ChatReply
                disabled={disabled || pending}
                index={1}
                onClick={() => {
                  setChoice("stay");
                  onStay(block);
                }}
              >
                Stay on {block.from.title}
              </ChatReply>
            </ChatRepliesRow>
          ) : null}
        </ChatReplies>
      )}
    </div>
  );
}
