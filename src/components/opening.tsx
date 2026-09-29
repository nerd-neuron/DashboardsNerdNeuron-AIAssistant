"use client";

import { ChatMessage, ChatMessageBubble, ChatReplies, ChatRepliesRow, ChatReply, Markdown } from "@momentumworld/ui-react";

import { useAssistant } from "../context";
import type { AssistantOpening } from "../types";

function readOpening(opening: AssistantOpening | (() => AssistantOpening | null | undefined) | undefined) {
  if (typeof opening !== "function") return opening ?? null;
  try {
    return opening() ?? null;
  } catch (error) {
    console.error("[assistant-react] opening threw; showing the greeting instead.", error);
    return null;
  }
}

/**
 * The assistant speaks first. With nothing said yet it opens with the host's `opening` — a
 * message, an optional card (who it thinks the person is) and replies to tap — or else a
 * greeting of its own. It is not a message; the first reply the person taps is.
 */
export function AssistantOpeningView() {
  const assistant = useAssistant();
  const { config, busy } = assistant;
  const opening =
    readOpening(config.opening) ?? {
      message: `Hi, I'm ${config.persona?.name ?? "Ada"}. Tell me what you're working toward — I'll plan it with you and do the work.`,
      replies: [],
    };
  const [first, ...rest] = opening.replies ?? [];
  return (
    <div className="flex flex-col gap-3" data-slot="assistant-opening">
      <ChatMessage from="assistant">
        <ChatMessageBubble className="bg-card ring-1 ring-border" from="assistant">
          <Markdown>{opening.message}</Markdown>
        </ChatMessageBubble>
      </ChatMessage>
      {opening.card ? <div className="max-w-[85%]">{opening.card}</div> : null}
      {first ? (
        <ChatReplies>
          <ChatReply disabled={busy} onClick={() => void assistant.send(first.message)} variant="primary">
            {first.label}
          </ChatReply>
          {rest.length ? (
            <ChatRepliesRow>
              {rest.map((reply, index) => (
                <ChatReply disabled={busy} index={index + 1} key={reply.label} onClick={() => void assistant.send(reply.message)}>
                  {reply.label}
                </ChatReply>
              ))}
            </ChatRepliesRow>
          ) : null}
        </ChatReplies>
      ) : null}
    </div>
  );
}
