"use client";

import type React from "react";

import { ChatMessage, ChatMessageBubble, ChatToolChip, Markdown } from "@momentumworld/ui-react";
import { CheckIcon, LoaderCircleIcon, SparklesIcon } from "lucide-react";

import { useAssistant } from "../context";
import { messageClock, replyDuration } from "../message-time";
import { isSystemLine } from "../state/messages";
import type {
  AssistantMessage,
  ChecklistBlock,
  DocumentBlock,
  FocusSwitchBlock,
  ResultNoticeBlock,
  QuestionsBlock,
  TableBlock,
} from "../types";
import { FocusSwitchCard } from "./blocks/focus-switch-card";
import { ResultNoticeCard } from "./blocks/result-notice-card";
import { QuestionCard } from "./blocks/question-card";
import { ChecklistResult, DocumentResult, TableResult } from "./blocks/result-blocks";

/** A tool's name as the person would say it, when the host gave no label. */
export function humanToolName(name: string): string {
  const words = name
    .replace(/^(hosts|business|office|conference)_/, "")
    .replace(/_/g, " ")
    .trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Working";
}

/** "Scheduled task due: “Send reminders” (task_id …)" → "Send reminders". */
function systemTitle(content: string): string | null {
  const match = /“([^”]+)”/.exec(content);
  return match ? match[1] : null;
}

/** The small line under a bubble: its time, and what it is waiting on or how long it took. */
function Meta({ side, children }: { side: "user" | "assistant"; children: React.ReactNode }) {
  return (
    <div
      className={`flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground tabular-nums ${side === "user" ? "justify-end" : ""}`}
      data-slot="assistant-meta"
    >
      {children}
    </div>
  );
}

export function MessageView({
  message,
  settled,
  unanswered = false,
  askedAt,
  finishedCalls,
}: {
  message: AssistantMessage;
  /** Something the person said came after this message (its cards are answered). */
  settled: boolean;
  /** The person's last message, and nothing answered it: offer to ask again. */
  unanswered?: boolean;
  /** When the question this answers was asked — for "answered in 8.4 s". */
  askedAt?: string;
  /** Tool calls that already have their result: their chips stop spinning. */
  finishedCalls?: Set<string>;
}) {
  const assistant = useAssistant();
  const { config } = assistant;

  if (message.deleted) return null;

  if (isSystemLine(message)) {
    // Coming back, picking up a message that went unanswered, and the entry turn after a link
    // (the person sees the assistant's first words, not why she spoke) say nothing worth reading;
    // a scheduled task coming due does.
    const reason = message.sender?.reason;
    if (reason === "resume" || reason === "unanswered" || reason === "entry") return null;
    if (/came back to Country Club|never got an answer/.test(message.content)) return null;
    const title = systemTitle(message.content);
    return (
      <div className="flex items-center justify-center gap-1.5 py-1 text-muted-foreground text-xs" data-slot="assistant-system-line">
        <SparklesIcon aria-hidden className="size-3.5" />
        <span>{title ? `${config.persona?.name ?? "Ada"} picked up: ${title}` : "A scheduled task came due"}</span>
      </div>
    );
  }

  // What a message draws besides its words: a tool's result, or a card an assistant's line carries
  // (a scripted opening's next step). Blocks never reach the model; only the person sees them.
  const blocks = (message.blocks ?? []).map((block, index) => {
    const key = `${message.id}-${index}`;
    switch (block.type) {
      case "table":
        return <TableResult block={block as TableBlock} key={key} />;
      case "document":
        return <DocumentResult block={block as DocumentBlock} key={key} />;
      case "tasks":
        return <ChecklistResult block={block as ChecklistBlock} key={key} />;
      case "questions":
        return (
          <QuestionCard
            block={block as QuestionsBlock}
            disabled={assistant.busy}
            key={key}
            onAnswer={(answers, text) =>
              void assistant.answer(message, (block as QuestionsBlock).request_id, answers, text)
            }
          />
        );
      case "result_notice":
        return (
          <ResultNoticeCard
            block={block as ResultNoticeBlock}
            disabled={assistant.busy}
            key={key}
            onLater={() => void assistant.refreshTasks()}
            onLook={async (item) => {
              await assistant.lookTask(item.task_id);
              if (item.thread) await config.onFocusSwitch?.({ id: item.thread.id, title: item.thread.title });
              if (item.then_message) await assistant.send(item.then_message);
            }}
            settled={settled}
          />
        );
      case "focus_switch":
        return (
          <FocusSwitchCard
            block={block as FocusSwitchBlock}
            disabled={assistant.busy}
            key={key}
            onOpen={async (item) => {
              await config.onFocusSwitch?.({ id: item.to.id, title: item.to.title });
              if (item.then_message) await assistant.send(item.then_message);
            }}
            onStay={(item) => void assistant.send(`Stay on ${item.from?.title ?? "this event"}.`)}
            settled={settled}
          />
        );
      default:
        return null;
    }
  });

  if (message.role === "user") {
    return (
      <ChatMessage from="user">
        <ChatMessageBubble className="whitespace-pre-wrap" from="user">
          {message.content}
        </ChatMessageBubble>
        {!message.failed && !unanswered ? (
          <Meta side="user">
            {message.client_key ? <span>Sending…</span> : <time dateTime={message.created_at}>{messageClock(message.created_at)}</time>}
          </Meta>
        ) : null}
        {message.failed ? (
          <button
            className="cursor-pointer text-destructive-foreground text-xs underline-offset-2 hover:underline"
            onClick={() => void assistant.send(message.content)}
            type="button"
          >
            Not sent — try again
          </button>
        ) : unanswered ? (
          <p className="flex items-center gap-2 text-muted-foreground text-xs" data-slot="assistant-unanswered">
            No answer yet.
            <button
              className="cursor-pointer font-medium text-foreground underline-offset-2 hover:underline"
              onClick={() => void assistant.send(message.content)}
              type="button"
            >
              Ask again
            </button>
          </p>
        ) : null}
      </ChatMessage>
    );
  }

  if (message.role === "assistant") {
    const calls = (message.tool_calls ?? []).filter((call) => call.name);
    return (
      <>
        {message.content ? (
          <ChatMessage from="assistant">
            <ChatMessageBubble className="bg-card ring-1 ring-border" from="assistant">
              <Markdown>{message.content}</Markdown>
            </ChatMessageBubble>
            <Meta side="assistant">
              <time dateTime={message.created_at}>{messageClock(message.created_at)}</time>
              {replyDuration(askedAt, message.created_at) ? (
                <>
                  <span aria-hidden>·</span>
                  <span title="How long the answer took">{replyDuration(askedAt, message.created_at)}</span>
                </>
              ) : null}
        {calls.length ? (
          <div className="flex flex-wrap gap-1.5" data-slot="assistant-activity">
            {calls.map((call, index) => {
              const label = config.describeTool?.(call.name as string, call.arguments ?? {}) ?? humanToolName(call.name as string);
              const running = finishedCalls ? !finishedCalls.has(call.id ?? "") : false;
              return (
                <ChatToolChip
                  data-ada-chip=""
                  data-running={running ? "" : undefined}
                  icon={
                    running ? (
                      <LoaderCircleIcon aria-hidden className="size-3 animate-spin" />
                    ) : (
                      <CheckIcon aria-hidden className="size-3" />
                    )
                  }
                  key={call.id ?? index}
                  style={{ "--ada-i": index } as React.CSSProperties}
                >
                  {label}
                </ChatToolChip>
              );
            })}
          </div>
        ) : null}
            </Meta>
          </ChatMessage>
        ) : null}
        {message.blocks?.length ? blocks : null}
      </>
    );
  }

  // A tool's result: only what it draws. Its raw text is the model's, not the person's.
  return <>{blocks}</>;
}
