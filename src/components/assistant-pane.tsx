"use client";

import { ChatStage, cn } from "@momentumworld/ui-react";
import { XIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { useAssistant } from "../context";
import type { AssistantMessage } from "../types";
import { AssistantMotionStyles } from "../motion";
import { type AssistantTheme, assistantThemeVariables } from "../theme";
import { ApprovalCard } from "./blocks/approval-card";
import { humanToolName } from "./message-view";
import { AssistantHeader } from "./assistant-header";
import { CHROME_REACH, ChromeBackdrop } from "./chrome-backdrop";
import { Composer } from "./composer";
import { MessageList } from "./message-list";
import { useMessageAttention } from "../hooks/use-message-attention";
import {
  type NewMessageCue,
  NewMessageBadge,
  useArrivalCue,
  useCuedMessageInView,
  useNewMessageCueClearing,
} from "./new-message-cue";
import { AssistantTasksPanel } from "./tasks-panel";

export interface AssistantPaneProps {
  /**
   * `docked` — the column beside the dashboard. `stage` — the whole screen, the conversation
   * centred with a larger portrait: how a person's first visit opens. The same element either
   * way, so moving from one to the other reloads nothing.
   */
  variant?: "docked" | "stage";
  className?: string;
  /**
   * Drawn in place of the conversation and the composer while set, under the same portrait: a
   * host's scripted opening, which asks its questions itself and writes what was said into the
   * conversation when it is done. The pane, its motion and its tasks stay mounted around it.
   */
  replace?: ReactNode;
  /** The Tasks pill and panel; off where the chat has no tasks of its own (a club's invitation page). */
  tasks?: boolean;
  /**
   * Draws attention to one message the person has not noticed (a "New message" pill, a pulsing ring on its bubble) and
   * calls `onSeen` on the first interaction anywhere in the pane. The host owns what "seen" means and remembers it.
   */
  newMessageCue?: NewMessageCue;
  /**
   * Every new message of hers — her words or a card, as it is drawn — gets the same cue on its own: the light around
   * its frame (and the pill while it is out of sight), until the person touches the pane. One at a time: a newer
   * message takes the light, and from `newMessageCue`'s message too. Never history, the person's own words or a line
   * from the system; a held message (`holdMessage`) gets it when it is shown. Only while the pane is `docked` — the host
   * turns it on where something else is open beside her, so a message arriving while the person looks elsewhere is seen.
   */
  attentionOnNewMessages?: boolean;
  /**
   * Keep a message the assistant has just written out of the conversation for now — not drawn, so not answerable —
   * while this returns true for it. The host calls it on every render and releases the message by returning false
   * (re-render the pane when that changes); a message is never held longer than `HOST_HOLD_MAX_MS` after it first
   * arrived, and history is never held. Released, it enters like any new message. The dashboard holds Ada's next
   * question while the tab it opened is still being built.
   */
  holdMessage?: (message: AssistantMessage) => boolean;
  /**
   * While true, an answer being written is not shown word by word — only that she is working ("Thinking…") — so the
   * host can hold what she is saying, as `holdMessage` holds a finished message. The dashboard sets it while a tab is
   * being built in front of the person.
   */
  holdStreaming?: boolean;
  /**
   * While set, the person can type but not send: Send or Enter shows this reason in a small note above the Send button,
   * and the draft stays. Cleared, the note goes and Send works again. The dashboard sets it while a tab is being built.
   */
  sendBlockedReason?: string | null;
  /**
   * The brand's colours for this pane (`AssistantTheme`), set as `--assistant-*` variables on it. Unset, the pane reads
   * whatever the page sets (or the kit's tokens). The Tasks panel opens outside the pane, so a host serving several
   * brands sets the variables on `:root` instead (`assistantThemeCss`) and passes nothing here.
   */
  theme?: AssistantTheme;
}

/**
 * How tall the floating chrome is, as two CSS variables on the pane — `--ada-head` (the
 * portrait, the name, the work line) and `--ada-foot` (alerts, approvals, the Tasks pill and
 * the composer). The conversation pads itself by them, so its first and last lines rest clear
 * of the chrome and only what scrolls past an edge goes under it. Re-measured whenever either
 * changes height: a work line appearing, an approval arriving, the text box growing.
 */
const NARROW = "(max-width: 640px)";

function subscribeNarrow(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** A phone: the portrait and the composer shrink, so the conversation keeps most of the screen. */
function useNarrow(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => typeof window !== "undefined" && Boolean(window.matchMedia?.(NARROW).matches),
    () => false,
  );
}

function useChromeHeights(replaced: boolean) {
  const head = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<{ head: number; foot: number } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the footer comes and goes with `replaced`
  useLayoutEffect(() => {
    const measure = () => {
      const next = { head: head.current?.offsetHeight ?? 0, foot: foot.current?.offsetHeight ?? 0 };
      setHeights((last) => (last && last.head === next.head && last.foot === next.foot ? last : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    if (head.current) observer.observe(head.current);
    if (foot.current) observer.observe(foot.current);
    return () => observer.disconnect();
  }, [replaced]);
  const style = heights
    ? ({ "--ada-head": `${heights.head}px`, "--ada-foot": `${heights.foot}px` } as CSSProperties)
    : undefined;
  return { head, foot, style };
}

/**
 * The assistant. It fills its parent — the host decides where it sits — and it has no close,
 * hide or minimise control: the assistant is always open, because the page is worked through
 * it. What waits for the person's yes sits above the composer until they decide.
 *
 * The conversation fills the whole pane. Ada's portrait and the composer float over it, each
 * with a deepening blur and a wash of the page colour behind it, so a message passing under
 * either softens away instead of being cut off by a line.
 */
export function AssistantPane({
  variant = "docked",
  className,
  replace,
  tasks = true,
  newMessageCue,
  attentionOnNewMessages = false,
  holdMessage,
  holdStreaming = false,
  sendBlockedReason = null,
  theme,
}: AssistantPaneProps) {
  const assistant = useAssistant();
  const { approvals, busy, error, config } = assistant;
  const stage = variant === "stage";
  const narrow = useNarrow();
  const replaced = replace != null;
  const chrome = useChromeHeights(replaced);
  // A message the person has not noticed: the pill, the ring on its bubble, and any touch of the pane clears them.
  const root = useRef<HTMLDivElement>(null);
  const { cue, onArrival } = useArrivalCue(newMessageCue, attentionOnNewMessages && !stage && !replaced);
  useNewMessageCueClearing(root, cue);
  const cued = cue?.messageId ?? null;
  const cueInView = useCuedMessageInView(root, cued);
  // And a light running around its frame once it is drawn, so the eye goes to her, not the page.
  useMessageAttention(root, cued);
  const showCue = () => {
    const node = root.current?.querySelector<HTMLElement>("[data-ada-new]");
    node?.scrollIntoView({ block: "center", behavior: "smooth" });
    if (cued) cue?.onSeen(cued);
  };
  return (
    <div className="contents" ref={root}>
    <ChatStage
      aria-label={`Conversation with ${config.persona?.name ?? "Ada"}`}
      className={cn("h-full", className)}
      data-new-message={cued ? "" : undefined}
      data-slot="assistant-pane"
      data-variant={variant}
      role="region"
      style={theme ? ({ ...assistantThemeVariables(theme), ...chrome.style } as CSSProperties) : chrome.style}
    >
      <AssistantMotionStyles />
      {cued && !cueInView ? <NewMessageBadge onPress={showCue} /> : null}
      {replaced ? (
        <div
          className="absolute inset-0 flex min-h-0 flex-col"
          data-slot="assistant-replaced"
          // Below the portrait and below its blur's reach (`ChromeBackdrop`), as the conversation is.
          style={{ paddingTop: `calc(var(--ada-head, 8rem) + ${CHROME_REACH})` }}
        >
          {replace}
        </div>
      ) : null}
      <div className={cn("absolute inset-0 flex min-h-0 flex-col", replaced && "hidden")}>
        <MessageList
          centered={stage}
          highlight={cued}
          holdMessage={holdMessage}
          holdStreaming={holdStreaming}
          onArrival={onArrival}
        />
      </div>
      <div className="absolute inset-x-0 top-0 z-20" data-slot="assistant-head" ref={chrome.head}>
        <ChromeBackdrop side="top" />
        {/* On a phone the large portrait, the pills and the composer took 40% of the screen (2026-10-14). */}
        <AssistantHeader size={narrow ? "sm" : stage ? "lg" : "default"} />
      </div>
      {replaced ? null : (
        <div className="absolute inset-x-0 bottom-0 z-20" data-slot="assistant-foot" ref={chrome.foot}>
          <ChromeBackdrop side="bottom" />
          {error || assistant.loadFailed ? (
            <div
              className={cn(
                "relative mx-3 mb-2 flex items-start gap-2 rounded-xl border border-destructive/24 bg-destructive/8 px-3 py-2 text-destructive-foreground text-sm",
                stage && "mx-auto w-full max-w-[42rem]",
              )}
              data-ada-enter="quiet"
              role="alert"
            >
              <span className="min-w-0 flex-1">
                {assistant.loadFailed ? "Your conversation didn't load." : error}
              </span>
              {assistant.loadFailed ? (
                <button className="cursor-pointer font-medium underline underline-offset-2" onClick={assistant.retry} type="button">
                  Try again
                </button>
              ) : (
                <button aria-label="Dismiss" className="cursor-pointer" onClick={assistant.dismissError} type="button">
                  <XIcon aria-hidden className="size-4" />
                </button>
              )}
            </div>
          ) : null}
          {approvals.length ? (
            <div className={cn("relative flex flex-col gap-2 px-3 pb-2", stage && "mx-auto w-full max-w-[42rem] px-4 sm:px-6")}>
              {approvals.map((approval) => {
                const described = config.describeApproval?.(approval);
                return (
                  <div data-ada-enter="card" key={approval.id}>
                    <ApprovalCard
                      approval={approval}
                      described={Boolean(described)}
                      disabled={busy}
                      label={described || humanToolName(approval.tool_name)}
                      onResolve={(approve) => void assistant.resolveApproval(approval.id, approve)}
                    />
                  </div>
                );
              })}
            </div>
          ) : null}
          <Composer centered={stage} sendBlockedReason={sendBlockedReason} tasks={tasks} />
        </div>
      )}
      {tasks ? <AssistantTasksPanel /> : null}
    </ChatStage>
    </div>
  );
}
