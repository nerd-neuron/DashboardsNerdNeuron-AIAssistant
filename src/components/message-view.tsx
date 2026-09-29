"use client";

import { ChatMessage, ChatMessageBubble, ChatToolChip, Markdown } from "@momentumworld/ui-react";
import { CheckIcon, SparklesIcon } from "lucide-react";

import { useAssistant } from "../context";
import { isSystemLine } from "../state/messages";
import type {
  AssistantMessage,
  ChecklistBlock,
  DocumentBlock,
  FocusSwitchBlock,
  QuestionsBlock,
  TableBlock,
} from "../types";
import { FocusSwitchCard } from "./blocks/focus-switch-card";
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

export function MessageView({
  message,
  settled,
  unanswered = false,
}: {
  message: AssistantMessage;
  /** Something the person said came after this message (its cards are answered). */
  settled: boolean;
  /** The person's last message, and nothing answered it: offer to ask again. */
  unanswered?: boolean;
}) {
  const assistant = useAssistant();
  const { config } = assistant;

  if (message.deleted) return null;

  if (isSystemLine(message)) {
    // Coming back, and picking up a message that went unanswered, say nothing worth reading;
    // a scheduled task coming due does.
    const reason = message.sender?.reason;
    if (reason === "resume" || reason === "unanswered") return null;
    if (/came back to Country Club|never got an answer/.test(message.content)) return null;
    const title = systemTitle(message.content);
    return (
      <div className="flex items-center justify-center gap-1.5 py-1 text-muted-foreground text-xs" data-slot="assistant-system-line">
        <SparklesIcon aria-hidden className="size-3.5" />
        <span>{title ? `${config.persona?.name ?? "Ada"} picked up: ${title}` : "A scheduled task came due"}</span>
      </div>
    );
  }

  if (message.role === "user") {
    return (
      <ChatMessage from="user">
        <ChatMessageBubble className="whitespace-pre-wrap" from="user">
          {message.content}
        </ChatMessageBubble>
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
          </ChatMessage>
        ) : null}
        {calls.length ? (
          <div className="flex flex-wrap gap-1.5" data-slot="assistant-activity">
            {calls.map((call, index) => {
              const label = config.describeTool?.(call.name as string, call.arguments ?? {}) ?? humanToolName(call.name as string);
              return (
                <ChatToolChip icon={<CheckIcon aria-hidden className="size-3" />} key={call.id ?? index}>
                  {label}
                </ChatToolChip>
              );
            })}
          </div>
        ) : null}
      </>
    );
  }

  // A tool's result: only what it draws. Its raw text is the model's, not the person's.
  return (
    <>
      {(message.blocks ?? []).map((block, index) => {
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
      })}
    </>
  );
}
