"use client";

import { ChatMessage, ChatMessageBubble, ChatMessages, ChatTypingIndicator, Markdown } from "@momentumworld/ui-react";
import { Fragment, useMemo } from "react";

import { useAssistant } from "../context";
import { isSystemLine, unansweredIndex } from "../state/messages";
import type { AssistantMessage } from "../types";
import { AssistantOpeningView } from "./opening";
import { MessageView } from "./message-view";

function dayOf(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "long" });
}

/** For each message: is there a later line from the person? (Its cards are answered.) */
function settledFlags(messages: AssistantMessage[]): boolean[] {
  const flags = new Array<boolean>(messages.length).fill(false);
  let later = false;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    flags[index] = later;
    if (messages[index].role === "user" && !isSystemLine(messages[index])) later = true;
  }
  return flags;
}

export function MessageList({ centered = false }: { centered?: boolean }) {
  const assistant = useAssistant();
  const { messages, streaming, busy, hasMore, ready, loadFailed } = assistant;
  const settled = useMemo(() => settledFlags(messages), [messages]);
  // Not loaded is not empty: a returning person must never be greeted as somebody new.
  const empty = ready && !loadFailed && messages.length === 0 && !streaming;
  // Only once nothing is on its way: a turn in flight is an answer coming, not a silence.
  const unanswered = ready && !busy && !streaming ? unansweredIndex(messages) : -1;

  return (
    <ChatMessages
      aria-busy={busy}
      aria-live="polite"
      className={centered ? "mx-auto w-full max-w-[42rem] gap-4 px-4 pt-2 pb-6 sm:px-6" : "gap-3.5 px-4 pt-2 pb-4"}
      role="log"
    >
      {hasMore ? (
        <button
          className="mx-auto cursor-pointer rounded-full px-3 py-1 text-muted-foreground text-xs hover:bg-accent"
          onClick={() => void assistant.loadOlder()}
          type="button"
        >
          Earlier messages
        </button>
      ) : null}
      {empty ? <AssistantOpeningView /> : null}
      {messages.map((message, index) => {
        const day = dayOf(message.created_at);
        const showDay = day && (index === 0 || dayOf(messages[index - 1].created_at) !== day);
        return (
          <Fragment key={message.id}>
            {showDay ? (
              <div className="flex justify-center py-1" data-slot="assistant-day">
                <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-muted-foreground text-xs">
                  {day}
                </span>
              </div>
            ) : null}
            <MessageView message={message} settled={settled[index]} unanswered={index === unanswered} />
          </Fragment>
        );
      })}
      {streaming ? (
        <ChatMessage from="assistant">
          <ChatMessageBubble className="bg-card ring-1 ring-border" from="assistant">
            <Markdown>{streaming}</Markdown>
          </ChatMessageBubble>
        </ChatMessage>
      ) : busy ? (
        <ChatMessage from="assistant">
          <ChatTypingIndicator aria-label="The assistant is working" />
        </ChatMessage>
      ) : null}
    </ChatMessages>
  );
}
