"use client";

import type React from "react";
import { Fragment, useId, useState } from "react";

import { ChatMessage, ChatMessageBubble, Markdown } from "@nerdneuron/ui-react";
import { CaptureChip } from "./capture-chip";
import { SparklesIcon } from "lucide-react";

import { useAssistant } from "../context";
import { messageClock, messageFull, replyDuration } from "../message-time";
import { AnimatedMarkdown } from "./animated-markdown";
import { CopyButton } from "./copy-button";
import { progressBlockOf } from "../progress";
import { isSystemEvent, isSystemLine } from "../state/messages";
import type {
  AssistantMessage,
  CardReply,
  ChecklistBlock,
  CuratorIntroBlock,
  DocumentBlock,
  EarningsBlock,
  FactsBlock,
  FocusSwitchBlock,
  HeroBlock,
  LinkBlock,
  OfferBlock,
  PeopleBlock,
  ProfileBlock,
  RepliesBlock,
  ResultNoticeBlock,
  QuestionsBlock,
  SmsBlock,
  TableBlock,
  UploadBlock,
  WorkingBlock,
} from "../types";
import { CardReplies } from "./blocks/card-replies";
import { EarningsCard } from "./blocks/earnings-card";
import { FactsCard } from "./blocks/facts-card";
import { FocusSwitchCard } from "./blocks/focus-switch-card";
import { HeroCard } from "./blocks/hero-card";
import { CuratorIntroCard } from "./blocks/curator-intro-card";
import { LinkCard } from "./blocks/link-card";
import { OfferCard } from "./blocks/offer-card";
import { PeopleCard } from "./blocks/people-card";
import { ProfileCard } from "./blocks/profile-card";
import { SmsCard } from "./blocks/sms-card";
import { WorkingCard } from "./blocks/working-card";
import { UploadCard } from "./blocks/upload-card";
import { ResultNoticeCard } from "./blocks/result-notice-card";
import { ProgressHeader } from "./blocks/progress-header";
import { QuestionCard } from "./blocks/question-card";
import { ChecklistResult, DocumentResult, TableResult } from "./blocks/result-blocks";
import { SystemEventBadge } from "./system-event";
import { DRAWN_AS_CARDS, ToolActivityList, ToolActivityPill, type ToolActivityItem } from "./tool-activity";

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
      className={`flex min-h-5 flex-wrap items-center gap-x-1.5 gap-y-0.5 whitespace-nowrap px-1 text-[11px] text-muted-foreground tabular-nums ${side === "user" ? "justify-end" : ""}`}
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
  reveal = false,
}: {
  message: AssistantMessage;
  /** The message just arrived (not history): its words ease in. */
  reveal?: boolean;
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
    // Something that happened on their computer is a badge in the middle — neither Ada's line nor theirs.
    if (isSystemEvent(message)) return <SystemEventBadge message={message} />;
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

  // A reply under a card is the person speaking: sent as their message, or — "Add a note" —
  // put in the composer for them to finish.
  const reply = (item: CardReply) => {
    if (item.action === "compose") {
      assistant.setDraft(item.text ?? "");
      assistant.focusComposer();
      return;
    }
    void assistant.send(item.text ?? item.label);
  };
  const cardProps = { disabled: assistant.busy, onReply: reply, settled };

  // What a message draws besides its words: a tool's result, or a card an assistant's line carries
  // (a scripted opening's next step). Blocks never reach the model; only the person sees them.
  const blocks = (message.blocks ?? []).map((block, index) => {
    const key = `${message.id}-${index}`;
    switch (block.type) {
      case "profile":
        return <ProfileCard block={block as ProfileBlock} key={key} {...cardProps} />;
      case "facts":
        return <FactsCard block={block as FactsBlock} key={key} {...cardProps} />;
      case "offer":
        return <OfferCard block={block as OfferBlock} key={key} {...cardProps} />;
      case "earnings":
        return <EarningsCard block={block as EarningsBlock} key={key} {...cardProps} />;
      case "people":
        return <PeopleCard block={block as PeopleBlock} key={key} {...cardProps} />;
      case "curator_intro":
        return <CuratorIntroCard block={block as CuratorIntroBlock} key={key} {...cardProps} />;
      case "hero":
        return <HeroCard block={block as HeroBlock} key={key} {...cardProps} />;
      case "sms":
        return <SmsCard block={block as SmsBlock} key={key} {...cardProps} />;
      case "link":
        // Only a way to a page: it takes no replies, so it can never speak for the person.
        return <LinkCard block={block as LinkBlock} key={key} />;
      case "upload":
        return (
          <UploadCard
            block={block as UploadBlock}
            key={key}
            onFiles={(files) => void assistant.send(`Here is ${files.map((file) => file.name).join(", ")}.`, { files })}
            {...cardProps}
          />
        );
      case "working":
        return <WorkingCard block={block as WorkingBlock} key={key} {...cardProps} />;
      case "replies":
        return <CardReplies key={key} replies={block as RepliesBlock} {...cardProps} />;
      case "table":
        return <TableResult block={block as TableBlock} key={key} />;
      case "document":
        return <DocumentResult block={block as DocumentBlock} key={key} />;
      case "tasks":
        return <ChecklistResult block={block as ChecklistBlock} key={key} />;
      case "progress":
        // Drawn above the message's words (`progress` below), never in the cards after them — nor by the host.
        return null;
      case "questions":
        return (
          <QuestionCard
            block={block as QuestionsBlock}
            disabled={assistant.busy}
            key={key}
            onAnswer={(answers, text) =>
              assistant.answer(message, (block as QuestionsBlock).request_id, answers, text)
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
              await config.onFocusSwitch?.({
                id: item.to.id,
                title: item.to.title,
                confirmationRequestId: item.request_id,
              });
              if (item.then_message) await assistant.send(item.then_message);
            }}
            onStay={(item) => void assistant.send(`Stay on ${item.from?.title ?? "this event"}.`)}
            settled={settled}
          />
        );
      default: {
        const own = config.renderBlock?.(block, {
          messageId: message.id,
          disabled: assistant.busy,
          settled,
          send: (text) => assistant.send(text),
        });
        return own ? <Fragment key={key}>{own}</Fragment> : null;
      }
    }
  });

  // Where the setup is: a slim header over her words (the first progress block, should one message carry two).
  const progressBlock = progressBlockOf(message);
  const progress = progressBlock ? <ProgressHeader block={progressBlock} past={settled} /> : null;

  if (message.role === "user") {
    return (
      <ChatMessage from="user">
        {message.captures?.length ? (
          <div className="mb-1 flex flex-wrap justify-end gap-1.5" data-slot="assistant-message-captures">
            {message.captures.map((capture) => (
              <CaptureChip capture={capture} key={capture.id} />
            ))}
          </div>
        ) : null}
        <ChatMessageBubble className="whitespace-pre-wrap" from="user">
          {message.content}
        </ChatMessageBubble>
        {!message.failed && !unanswered ? (
          <Meta side="user">
            {message.client_key ? (
              <span>Sending…</span>
            ) : (
              <>
                {message.content ? <CopyButton text={message.content} /> : null}
                <time dateTime={message.created_at} title={messageFull(message.created_at)}>
                  {messageClock(message.created_at)}
                </time>
              </>
            )}
          </Meta>
        ) : null}
        {message.failed ? (
          <button
            className="cursor-pointer text-destructive-foreground text-xs underline-offset-2 hover:underline"
            // The same bubble goes again under its own key — never a second copy of it (production, 2026-10-25: "Let's
            // start" twice, and the second without the card's answer).
            onClick={() => void assistant.resend(message)}
            type="button"
          >
            Not sent — try again
          </button>
        ) : unanswered ? (
          <p className="flex items-center gap-2 text-muted-foreground text-xs" data-slot="assistant-unanswered">
            No answer yet.
            <button
              className="cursor-pointer font-medium text-foreground underline-offset-2 hover:underline"
              onClick={() => void assistant.resend(message)}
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
    return (
      <AssistantLine
        askedAt={askedAt}
        blocks={message.blocks?.length ? blocks : null}
        progress={progress}
        finishedCalls={finishedCalls}
        message={message}
        reveal={reveal}
      />
    );
  }

  // A tool's result: only what it draws. Its raw text is the model's, not the person's.
  return (
    <>
      {progress}
      {blocks}
    </>
  );
}

/**
 * One of Ada's messages: the bubble, its time line — the time, how long the answer took, and one
 * pill counting the tools she used — and, when the pill is opened, the list of those tools above
 * the bubble.
 */
function AssistantLine({
  message,
  askedAt,
  finishedCalls,
  blocks,
  progress = null,
  reveal = false,
}: {
  message: AssistantMessage;
  askedAt?: string;
  finishedCalls?: Set<string>;
  blocks: React.ReactNode;
  /** The setup's progress header, drawn above her words. */
  progress?: React.ReactNode;
  /** The message just arrived: its words ease in. History never does. */
  reveal?: boolean;
}) {
  const { config } = useAssistant();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const items: ToolActivityItem[] = (message.tool_calls ?? [])
    .filter((call) => call.name && !DRAWN_AS_CARDS.has(call.name))
    .map((call, index) => ({
      id: call.id ?? String(index),
      label: config.describeTool?.(call.name as string, call.arguments ?? {}) ?? humanToolName(call.name as string),
      running: finishedCalls ? !finishedCalls.has(call.id ?? "") : false,
    }));
  const took = replyDuration(askedAt, message.created_at);
  return (
    <>
      {progress}
      {message.content ? (
        <ChatMessage from="assistant">
          {open && items.length ? <ToolActivityList id={listId} items={items} /> : null}
          <ChatMessageBubble className="min-w-0 max-w-full bg-card ring-1 ring-border" from="assistant">
            {/* A table wider than the bubble scrolls inside it: on a phone its last column was cut to "Re / $1". */}
            <div className="min-w-0 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap" data-slot="assistant-markdown">
              {reveal ? <AnimatedMarkdown>{message.content}</AnimatedMarkdown> : <Markdown>{message.content}</Markdown>}
            </div>
          </ChatMessageBubble>
          <Meta side="assistant">
            <time dateTime={message.created_at} title={messageFull(message.created_at)}>
              {messageClock(message.created_at)}
            </time>
            {took ? (
              <>
                <span aria-hidden>·</span>
                <span title="How long the answer took">{took}</span>
              </>
            ) : null}
            {items.length ? (
              <>
                <span aria-hidden>·</span>
                <ToolActivityPill controls={listId} items={items} onToggle={() => setOpen((value) => !value)} open={open} />
              </>
            ) : null}
            <CopyButton text={message.content} />
          </Meta>
        </ChatMessage>
      ) : null}
      {blocks}
    </>
  );
}
