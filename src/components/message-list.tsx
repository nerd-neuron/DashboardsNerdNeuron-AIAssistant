"use client";

import { ChatMessage, ChatMessageBubble, ChatMessages, Markdown, ThinkingOrb, cn } from "@momentumworld/ui-react";
import { ArrowDownIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useAssistant } from "../context";
import { useSmoothText, useStickToBottom } from "../motion";
import { isSystemLine, unansweredIndex } from "../state/messages";
import type { AssistantMessage } from "../types";
import { AssistantOpeningView } from "./opening";
import { GradualBlur } from "./gradual-blur";
import { MessageView, humanToolName } from "./message-view";

type Enter = "user" | "assistant" | "card" | "quiet";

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

/** The key a message is drawn under — the optimistic bubble's, once it is confirmed. */
export function keyOf(message: AssistantMessage): string {
  return message.render_key ?? message.id;
}

function enterKind(message: AssistantMessage): Enter {
  if (isSystemLine(message)) return "quiet";
  if (message.role === "user") return "user";
  if (message.role === "assistant") return "assistant";
  return "card";
}

/**
 * Which messages ease in. History — what was there when the conversation opened, and what
 * "Earlier messages" adds above it — never does; a message that arrives at the end does, once.
 * The answer that was being streamed does not either: it is already on screen, in the live
 * bubble it replaces.
 */
function useEntrances(messages: AssistantMessage[], ready: boolean, streaming: string, loads: number) {
  const known = useRef<Set<string> | null>(null);
  const entering = useRef(new Map<string, Enter>());
  const lastStream = useRef("");
  const lastLoads = useRef(loads);
  if (streaming) lastStream.current = streaming;

  if (ready && known.current === null) known.current = new Set(messages.map(keyOf));
  // A whole read (a reload after the host wrote into the conversation) brings history, not news.
  if (known.current && loads !== lastLoads.current) {
    lastLoads.current = loads;
    for (const message of messages) known.current.add(keyOf(message));
  }
  const seen = known.current;
  if (seen) {
    let lastKnown = -1;
    messages.forEach((message, index) => {
      if (seen.has(keyOf(message))) lastKnown = index;
    });
    messages.forEach((message, index) => {
      const key = keyOf(message);
      if (seen.has(key)) return;
      seen.add(key);
      if (index < lastKnown) return; // older history, loaded above
      const streamed = lastStream.current.trim();
      if (message.role === "assistant" && streamed && message.content.trim().startsWith(streamed.slice(0, 32))) {
        lastStream.current = "";
        return;
      }
      entering.current.set(key, enterKind(message));
    });
  }
  return entering.current;
}

/** Whole seconds since `since` (ms), ticking — "how long has she been at it". */
function useElapsed(since: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since == null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [since]);
  return since == null ? 0 : Math.max(0, Math.floor((now - since) / 1000));
}

/**
 * The answer on its way, as ONE bubble that changes as she does: thinking (an orb solving, a
 * shimmer, the seconds once they matter), using a tool (the orb searching, the tool said in
 * words), then her words arriving one by one. A ten-second wait reads as work, not a freeze.
 */
function LiveBubble({ streaming, activity }: { streaming: string; activity: string | null }) {
  const text = useSmoothText(streaming);
  const [since] = useState(() => Date.now());
  const seconds = useElapsed(text ? null : since);
  return (
    <div data-ada-enter="assistant" data-ada-live="">
      <ChatMessage from="assistant">
        {text ? (
          <ChatMessageBubble className="bg-card ring-1 ring-border" from="assistant">
            <Markdown>{text}</Markdown>
          </ChatMessageBubble>
        ) : (
          <div
            aria-label={activity ?? "Thinking"}
            className="flex w-fit items-center gap-2.5 rounded-2xl rounded-bl-md bg-card py-2 pr-3.5 pl-2.5 ring-1 ring-border"
            data-slot="assistant-thinking"
            role="status"
          >
            <ThinkingOrb aria-hidden className="shrink-0" size={20} speed={1} state={activity ? "searching" : "solving"} />
            <span className="ada-shimmer text-sm" key={activity ?? "thinking"} data-ada-chip="">
              {activity ? `${activity}…` : "Thinking…"}
            </span>
            {seconds >= 2 ? <span className="text-muted-foreground text-xs tabular-nums">{seconds}s</span> : null}
          </div>
        )}
      </ChatMessage>
    </div>
  );
}

/** The tool she is running right now, in words — the last call of this turn still without its result. */
function runningActivity(
  messages: AssistantMessage[],
  describe: ((name: string, args: Record<string, unknown>) => string | null | undefined) | undefined,
): string | null {
  const answered = new Set(messages.filter((m) => m.role === "tool" && m.tool_call_id).map((m) => m.tool_call_id));
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "user") return null;
    if (message.role !== "assistant") continue;
    const pending = (message.tool_calls ?? []).filter((call) => call.name && !answered.has(call.id ?? ""));
    if (!pending.length) return null;
    const call = pending[pending.length - 1];
    return describe?.(call.name as string, call.arguments ?? {}) ?? humanToolName(call.name as string);
  }
  return null;
}

export function MessageList({ centered = false }: { centered?: boolean }) {
  const assistant = useAssistant();
  const { messages, streaming, busy, hasMore, ready, loadFailed } = assistant;
  const settled = useMemo(() => settledFlags(messages), [messages]);
  // Not loaded is not empty: a returning person must never be greeted as somebody new.
  const empty = ready && !loadFailed && messages.length === 0 && !streaming;
  // Only once nothing is on its way: a turn in flight is an answer coming, not a silence.
  const unanswered = ready && !busy && !streaming ? unansweredIndex(messages) : -1;
  const entering = useEntrances(messages, ready, streaming, assistant.loads);
  const finishedCalls = useMemo(
    () => new Set(messages.filter((m) => m.role === "tool" && m.tool_call_id).map((m) => m.tool_call_id as string)),
    [messages],
  );
  // For each message, when the person last spoke before it — what an answer's time is counted from.
  const askedAt = useMemo(() => {
    let last: string | undefined;
    return messages.map((message) => {
      const asked = last;
      if (message.role === "user" && !isSystemLine(message)) last = message.created_at;
      return asked;
    });
  }, [messages]);

  const scroller = useRef<HTMLElement | null>(null);
  const content = useRef<HTMLDivElement | null>(null);
  // The kit's list is the scroller; this wrapper is what grows inside it.
  const setContent = useCallback((node: HTMLDivElement | null) => {
    content.current = node;
    scroller.current = node?.parentElement ?? null;
  }, []);
  const { behind, toBottom } = useStickToBottom(scroller, content);

  // Open at the bottom, at once — never a scroll through the whole history.
  const opened = useRef(false);
  useLayoutEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    toBottom();
  }, [ready, toBottom]);

  // The person's own message always brings them back to the bottom, wherever they had scrolled.
  const lastOwn = [...messages].reverse().find((message) => message.client_key)?.client_key;
  useLayoutEffect(() => {
    if (lastOwn) toBottom();
  }, [lastOwn, toBottom]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <ChatMessages aria-busy={busy} aria-live="polite" autoScroll={false} className="scroll-auto gap-0 p-0" role="log">
        <div
          className={cn(
            "flex flex-col",
            // As much room at each end as its blur is tall: the newest line always sits clear of the
            // composer's blur, and only what scrolls past an edge softens.
            centered ? "mx-auto w-full max-w-[42rem] gap-4 px-4 pt-12 pb-16 sm:px-6" : "gap-3.5 px-4 pt-12 pb-16",
          )}
          ref={setContent}
        >
          {hasMore ? (
            <button
              className="mx-auto cursor-pointer rounded-full px-3 py-1 text-muted-foreground text-xs transition-colors hover:bg-accent"
              onClick={() => void assistant.loadOlder()}
              type="button"
            >
              Earlier messages
            </button>
          ) : null}
          {empty ? <AssistantOpeningView /> : null}
          {messages.map((message, index) => {
            const key = keyOf(message);
            const day = dayOf(message.created_at);
            const showDay = day && (index === 0 || dayOf(messages[index - 1].created_at) !== day);
            return (
              <div
                className="flex flex-col gap-2"
                data-ada-enter={entering.get(key)}
                data-ada-pending={message.client_key && !message.failed ? "" : undefined}
                key={key}
              >
                {showDay ? (
                  <div className="flex justify-center py-1" data-slot="assistant-day">
                    <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-muted-foreground text-xs">
                      {day}
                    </span>
                  </div>
                ) : null}
                <MessageView
                  askedAt={askedAt[index]}
                  finishedCalls={finishedCalls}
                  message={message}
                  settled={settled[index]}
                  unanswered={index === unanswered}
                />
              </div>
            );
          })}
          {streaming || busy ? (
            <LiveBubble activity={streaming ? null : runningActivity(messages, assistant.config.describeTool)} streaming={streaming} />
          ) : null}
        </div>
      </ChatMessages>
      {/* The thread softens as it passes under the portrait and under the composer. */}
      <GradualBlur curve="bezier" divCount={5} height="2.75rem" position="top" strength={1.6} zIndex={5} />
      <GradualBlur curve="bezier" divCount={5} height="3.25rem" position="bottom" strength={1.8} zIndex={5} />
      {behind ? (
        <button
          className="absolute bottom-4 left-1/2 z-20 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-popover px-3 py-1.5 text-xs shadow-md transition-colors hover:bg-accent"
          data-ada-latest=""
          onClick={() => toBottom(true)}
          type="button"
        >
          <ArrowDownIcon aria-hidden className="size-3.5" />
          Latest
        </button>
      ) : null}
    </div>
  );
}
