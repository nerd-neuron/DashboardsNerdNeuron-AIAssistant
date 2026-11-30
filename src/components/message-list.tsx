"use client";

import { ChatMessage, ChatMessageBubble, ChatMessages, Markdown, ThinkingOrb, cn } from "@nerdneuron/ui-react";
import { ArrowDownIcon } from "lucide-react";
import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useAssistant } from "../context";
import { useSendFlight } from "../hooks/use-send-flight";
import { useSmoothText, useStickToBottom } from "../motion";
import { currentProgress } from "../progress";
import { isSystemEvent, isSystemLine, unansweredIndex } from "../state/messages";
import type { AssistantMessage, ProgressBlock } from "../types";
import { AnimatedMarkdown } from "./animated-markdown";
import { ProgressHeader } from "./blocks/progress-header";
import { AssistantOpeningView } from "./opening";
import { CHROME_REACH } from "./chrome-backdrop";
import { MessageView, humanToolName } from "./message-view";
import { TranscriptSkeleton } from "./transcript-skeleton";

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

/**
 * The conversation fades out where it passes under the floating chrome, to nothing: wholly gone behind Ada's portrait
 * and the composer (`--ada-head`, `--ada-foot`), whole again `CHROME_REACH` past them — exactly where its first and
 * newest lines rest. A fade of the content itself, not a blur over it: a dark bubble, a black button or the hero's
 * dark band blurred under the header into a grey smear (production, 2026-10-18), where a fade only grows lighter.
 * The mask belongs to the scroller's box, so it stays put while the conversation scrolls through it.
 */
const EDGE_FADE = [
  "linear-gradient(to bottom",
  "transparent var(--ada-head, 8rem)",
  `black calc(var(--ada-head, 8rem) + ${CHROME_REACH})`,
  `black calc(100% - var(--ada-foot, 7rem) - ${CHROME_REACH})`,
  "transparent calc(100% - var(--ada-foot, 7rem)))",
].join(", ");

/** A row that would draw nothing at all: a tool's result with no card, a turn's step with no words. */
function drawsNothing(message: AssistantMessage): boolean {
  if (message.blocks?.length) return false;
  if (message.role === "tool") return true;
  return message.role === "assistant" && !message.content;
}

/** A message that asks something itself: buttons under it, or a question card still open. */
function asks(message: AssistantMessage): boolean {
  if (message.role === "user") return false;
  return (message.blocks ?? []).some((block) => {
    const shape = block as {
      type?: string;
      answers?: unknown;
      primary?: { label?: string } | null;
      replies?: { primary?: { label?: string } | null } | null;
    };
    if (shape.type === "questions") return !shape.answers;
    if (shape.type === "replies") return Boolean(shape.primary?.label);
    return Boolean(shape.replies?.primary?.label);
  });
}

/**
 * For each message: are its buttons spent? They are once the person said something after it, or once a newer message
 * asks something of its own — only the newest question is answerable. A system line is not the person speaking: a task
 * coming due, or "LinkedIn connected" landing under a card, leaves its buttons as they were. But what the setup says
 * next because of something that happened outside the chat — "We're connected" after a YES by text, the date card after
 * LinkedIn connected — retires the card before it: its "I replied YES / I didn't get it" stayed live above the new
 * question (production, 2026-10-19), because no line of theirs ever came in between.
 */
export function settledFlags(messages: AssistantMessage[]): boolean[] {
  const flags = new Array<boolean>(messages.length).fill(false);
  let later = false;
  let newer = false;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    flags[index] = later || newer;
    if (message.role === "user" && !isSystemLine(message)) later = true;
    else if (asks(message)) newer = true;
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

/**
 * Whether a message is hers for the person to notice when it arrives: her words or a card she sends — never the
 * person's own, a line from the system ("LinkedIn connected"), or a row that draws nothing.
 */
export function isAssistantArrival(message: AssistantMessage): boolean {
  if (message.role === "user" || isSystemLine(message) || drawsNothing(message)) return false;
  return message.role === "assistant" || message.role === "tool";
}

/**
 * Her newest message that arrived while the conversation was open — the key it is drawn under — or null. History never
 * counts: what was there when the conversation opened, what "Earlier messages" adds above, and a whole read of the
 * conversation (`loads`). Unlike an entrance, the answer that was streamed counts: it is a new message all the same.
 * Pass the messages as drawn — a held message (`holdMessage`) arrives when it is shown.
 */
export function useLatestArrival(messages: AssistantMessage[], ready: boolean, loads: number): string | null {
  const known = useRef<Set<string> | null>(null);
  const lastLoads = useRef(loads);
  const latest = useRef<string | null>(null);
  if (ready && known.current === null) known.current = new Set(messages.map(keyOf));
  if (known.current && loads !== lastLoads.current) {
    lastLoads.current = loads;
    for (const message of messages) known.current.add(keyOf(message));
  }
  const seen = known.current;
  if (seen) {
    // "Earlier messages" come above everything known; a held message let go comes between known ones and is news.
    const firstKnown = messages.findIndex((message) => seen.has(keyOf(message)));
    // The light stays on the newest: a message let go late, above one already lit, does not take it back.
    let lit = latest.current ? messages.findIndex((message) => keyOf(message) === latest.current) : -1;
    messages.forEach((message, index) => {
      const key = keyOf(message);
      if (seen.has(key)) return;
      seen.add(key);
      if (firstKnown >= 0 && index < firstKnown) return; // older history, loaded above
      if (isAssistantArrival(message) && index > lit) {
        latest.current = key;
        lit = index;
      }
    });
  }
  return latest.current;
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
          <ChatMessageBubble from="assistant">
            <AnimatedMarkdown>{text}</AnimatedMarkdown>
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
            {/* Its room is kept from the start and the count fades in: appearing at two seconds, it widened the
                bubble with a jump (2026-10-15). */}
            <span
              aria-hidden={seconds < 2}
              className={cn(
                "min-w-[3ch] text-right text-muted-foreground text-xs tabular-nums transition-opacity duration-300",
                seconds >= 2 ? "opacity-100" : "opacity-0",
              )}
            >
              {seconds >= 2 ? `${seconds}s` : ""}
            </span>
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

/** The longest a message may ask to be held back. */
const HOLD_MAX_MS = 8000;
/** A message created further from now than this is history: it is never held. */
const HOLD_LIVE_WINDOW_MS = 60_000;

/** How long a message asks to wait before it is shown (`reveal_after_ms` on one of its blocks), else 0. */
function holdOf(message: AssistantMessage): number {
  for (const block of message.blocks ?? []) {
    const ms = (block as { reveal_after_ms?: unknown }).reveal_after_ms;
    if (typeof ms === "number" && ms > 0) return Math.min(ms, HOLD_MAX_MS);
  }
  return 0;
}

/**
 * The longest the host may hold a message back (`holdMessage`), counted from when this page first saw it. The host
 * releases it itself (a dashboard holds Ada's next question while the tab it opened is built); this is only the net,
 * so a host that never says "now" can never hide a message for good. 20 s: a hand-off and two tabs built one after the
 * other (a Club Founder's Your club, then Computer) take up to ~12 s on a slow machine, and the net must not cut the
 * second build's message short.
 */
export const HOST_HOLD_MAX_MS = 20_000;

/** Whether a message was made just now: only such a message is ever held — history never is. */
function isLive(message: AssistantMessage, now: number): boolean {
  const created = Date.parse(message.created_at);
  return Number.isFinite(created) && Math.abs(now - created) <= HOLD_LIVE_WINDOW_MS;
}

/**
 * Messages held back a moment after they arrive: the setup's question asked again after a side answer waits a few
 * seconds, so the answer is read before the question returns (it came back at once, 2026-10-15). Counted from when
 * this page first saw the message — whichever channel brought it — and only for a message just made; history is
 * never held.
 *
 * `holdMessage` is the host's own hold: a message it says to keep back stays out of the list (not drawn, not
 * answerable) until the host lets it go, or `HOST_HOLD_MAX_MS` after it first arrived, whichever is sooner. Only an
 * assistant's message just made can be held this way.
 */
export function useHeld(messages: AssistantMessage[], holdMessage?: (message: AssistantMessage) => boolean): Set<string> {
  const firstSeen = useRef(new Map<string, number>());
  const [, setTick] = useState(0);
  const now = Date.now();
  const held = new Set<string>();
  let next = Number.POSITIVE_INFINITY;
  for (const message of messages) {
    const hold = holdOf(message);
    const hostHolds = message.role === "assistant" && Boolean(holdMessage?.(message));
    if (!hold && !hostHolds) continue;
    if (!isLive(message, now)) continue;
    const key = keyOf(message);
    if (!firstSeen.current.has(key)) firstSeen.current.set(key, now);
    const seen = firstSeen.current.get(key) ?? now;
    const at = seen + hold;
    if (hold && at > now) {
      held.add(key);
      next = Math.min(next, at);
    }
    const until = seen + HOST_HOLD_MAX_MS;
    if (hostHolds && until > now) {
      held.add(key);
      next = Math.min(next, until);
    }
  }
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setTick((tick) => tick + 1), Math.max(0, next - Date.now()) + 16);
    return () => window.clearTimeout(timer);
  }, [next]);
  return held;
}

/** A length custom property of the pane (`--ada-head`), in pixels, or the fallback while it is unmeasured. */
function cssPixels(element: Element, name: string, fallback: number): number {
  const value = Number.parseFloat(getComputedStyle(element).getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Whether the newest message's own progress header is on screen — clear of the floating portrait above and the composer
 * below. While it is, the pinned copy steps aside: two bars saying the same thing, one over the other, read as a
 * mistake. Where there is no IntersectionObserver (or no header to watch), it is never "in view", so the pin shows.
 */
function useProgressInView(
  scroller: RefObject<HTMLElement | null>,
  content: RefObject<HTMLDivElement | null>,
  rowKey: string | null,
): boolean {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const root = scroller.current;
    const row = rowKey
      ? [...(content.current?.querySelectorAll<HTMLElement>("[data-row-key]") ?? [])].find((node) => node.dataset.rowKey === rowKey)
      : undefined;
    const target = row?.querySelector('[data-slot="assistant-progress"]');
    if (!root || !target || typeof IntersectionObserver === "undefined") {
      setInView(false);
      return;
    }
    // The conversation is whole only below the portrait plus its fade, and above the composer.
    const head = cssPixels(root, "--ada-head", 128) + 32;
    const foot = cssPixels(root, "--ada-foot", 112);
    const observer = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting) && (entry?.intersectionRatio ?? 0) > 0.98), {
      root,
      rootMargin: `-${Math.round(head)}px 0px -${Math.round(foot)}px 0px`,
      threshold: [0, 0.99, 1],
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [scroller, content, rowKey]);
  return inView;
}

/**
 * The setup's progress, pinned at the top of the conversation just under the portrait: one quiet line and the bar, on
 * the pane's own colour so the conversation scrolls under it. Out of the way (and out of the accessibility tree) while
 * the newest message's own header is in view.
 */
function PinnedProgress({ block, centered, hidden }: { block: ProgressBlock; centered: boolean; hidden: boolean }) {
  return (
    <div
      aria-hidden={hidden || undefined}
      className={cn(
        "pointer-events-none absolute inset-x-0 z-[21] transition-opacity duration-200 motion-reduce:transition-none",
        hidden ? "opacity-0" : "opacity-100",
      )}
      data-hidden={hidden ? "" : undefined}
      data-slot="assistant-progress-pin"
      style={{ top: "var(--ada-head, 8rem)" }}
    >
      <div className="bg-page-bg">
        <div className={cn("pt-1.5 pb-1.5", centered ? "mx-auto w-full max-w-[42rem] px-4 sm:px-6" : "px-4")}>
          <ProgressHeader block={block} compact />
        </div>
      </div>
      <div aria-hidden className="h-4 bg-linear-to-b from-page-bg to-transparent" />
    </div>
  );
}

export function MessageList({
  centered = false,
  highlight = null,
  holdMessage,
  holdStreaming = false,
  onArrival,
}: {
  centered?: boolean;
  highlight?: string | null;
  /** Called with the key of each new message of hers as it is drawn (`useLatestArrival`) — never for history. */
  onArrival?: (key: string) => void;
  /** The host's hold (`AssistantPane`'s `holdMessage`): true keeps a message just made out of the list for now. */
  holdMessage?: (message: AssistantMessage) => boolean;
  /** The host's hold on an answer being written (`AssistantPane`'s `holdStreaming`): only "Thinking…" is drawn. */
  holdStreaming?: boolean;
}) {
  const assistant = useAssistant();
  const { busy, hasMore, ready, loadFailed } = assistant;
  const streaming = holdStreaming ? "" : assistant.streaming;
  const held = useHeld(assistant.messages, holdMessage);
  const messages = useMemo(
    () => (held.size ? assistant.messages.filter((message) => !held.has(keyOf(message))) : assistant.messages),
    [assistant.messages, held],
  );
  const settled = useMemo(() => settledFlags(messages), [messages]);
  // Not loaded is not empty: a returning person must never be greeted as somebody new.
  // Nothing said yet — and nothing on its way: while a first turn runs (an arrival's opening, a
  // resume) the greeting would flash and vanish under it.
  const empty = ready && !loadFailed && messages.length === 0 && !streaming && !busy;
  // Only once nothing is on its way: a turn in flight is an answer coming, not a silence.
  // Nor while the server holds the answer for the page to release (`answer_held`): "No answer yet — Ask again" there sent
  // "Let's start" a second time (production, 2026-10-25).
  // Nor while the answer is here and held back on the page (`holdMessage`, `reveal_after_ms`): the person's Continue was
  // answered, its answer waits for a tab's build, and "Ask again" there would send Continue twice (2026-10-26).
  const unanswered =
    ready && !busy && !assistant.streaming && !assistant.answerHeld && held.size === 0 ? unansweredIndex(messages) : -1;
  const entering = useEntrances(messages, ready, streaming, assistant.loads);
  const arrival = useLatestArrival(messages, ready, assistant.loads);
  const arrived = useRef(onArrival);
  arrived.current = onArrival;
  useEffect(() => {
    if (arrival) arrived.current?.(arrival);
  }, [arrival]);
  const activity = streaming ? null : runningActivity(messages, assistant.config.describeTool);
  const finishedCalls = useMemo(
    () => new Set(messages.filter((m) => m.role === "tool" && m.tool_call_id).map((m) => m.tool_call_id as string)),
    [messages],
  );
  // For each message, when the person last spoke before it — or something last happened on their computer, which is
  // what her next words answer — what an answer's time is counted from.
  const askedAt = useMemo(() => {
    let last: string | undefined;
    return messages.map((message) => {
      const asked = last;
      if ((message.role === "user" && !isSystemLine(message)) || isSystemEvent(message)) last = message.created_at;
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
  // The setup's step, pinned while her newest message carries one.
  const pinned = useMemo(() => currentProgress(messages), [messages]);
  const progressInView = useProgressInView(scroller, content, pinned ? keyOf(pinned.message) : null);

  // Open at the bottom, at once — never a scroll through the whole history.
  const opened = useRef(false);
  useLayoutEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    toBottom(false, true);
  }, [ready, toBottom]);

  // The person's own message always brings them back to the bottom, wherever they had scrolled.
  const lastOwn = [...messages].reverse().find((message) => message.client_key)?.client_key;
  useLayoutEffect(() => {
    if (lastOwn) toBottom();
  }, [lastOwn, toBottom]);
  // After the scroll above, so the bubble is measured where it will actually rest.
  useSendFlight(messages, content, keyOf);

  // The day chip goes where the day changes among the rows actually drawn.
  let lastDay = "";
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <ChatMessages
        aria-busy={busy}
        aria-live="polite"
        autoScroll={false}
        className="scroll-auto gap-0 p-0"
        role="log"
        style={{ maskImage: EDGE_FADE, WebkitMaskImage: EDGE_FADE }}
      >
        <div
          className={cn("flex flex-col", centered ? "mx-auto w-full max-w-[42rem] gap-4 px-4 sm:px-6" : "gap-3.5 px-4")}
          ref={setContent}
          // The pane's portrait and composer float over the conversation (`--ada-head`,
          // `--ada-foot`, measured by the pane). Room for each plus their blur's reach, so the
          // first and newest lines rest clear and only what scrolls past an edge softens.
          style={{
            paddingTop: `calc(var(--ada-head, 8rem) + ${CHROME_REACH})`,
            paddingBottom: `calc(var(--ada-foot, 7rem) + ${CHROME_REACH})`,
          }}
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
          {!ready && !loadFailed && messages.length === 0 ? <TranscriptSkeleton /> : null}
          {messages.map((message, index) => {
            // A tool's result with nothing to draw, or a turn's silent step, takes no room: as an
            // empty row it still took the list's gap, and three searches left a hole under the reply.
            if (drawsNothing(message)) return null;
            const key = keyOf(message);
            const day = dayOf(message.created_at);
            const showDay = day && day !== lastDay;
            lastDay = day || lastDay;
            return (
              <div
                className="flex flex-col gap-2"
                data-ada-enter={entering.get(key)}
                data-ada-row=""
                data-ada-role={message.role}
                data-row-key={key}
                data-ada-pending={message.client_key && !message.failed ? "" : undefined}
                data-ada-new={highlight && (key === highlight || message.id === highlight) ? "" : undefined}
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
                  reveal={entering.get(key) === "assistant"}
                  settled={settled[index]}
                  unanswered={index === unanswered}
                />
              </div>
            );
          })}
          {/* Once her answer is on screen and nothing runs, the turn is only closing: no bubble drawn under it. */}
          {streaming || (busy && (activity || !assistant.answered)) ? (
            <LiveBubble activity={activity} streaming={streaming} />
          ) : null}
        </div>
      </ChatMessages>
      {pinned ? <PinnedProgress block={pinned.block} centered={centered} hidden={progressInView} /> : null}
      {behind ? (
        <button
          // Just above the floating composer, not behind it.
          style={{ bottom: "calc(var(--ada-foot, 7rem) + 0.75rem)" }}
          className="absolute left-1/2 z-30 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-popover px-3 py-1.5 text-xs shadow-md transition-colors hover:bg-accent"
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
