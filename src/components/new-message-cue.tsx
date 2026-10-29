"use client";

import { BellDotIcon } from "lucide-react";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * A message the person has not yet noticed. The host names it (`messageId`, the message's `render_key ?? id`) and is
 * told when it was noticed (`onSeen`) — the library keeps no memory of its own, so "seen" survives a refresh exactly as
 * long as the host keeps it.
 */
export interface NewMessageCue {
  /** The message to draw attention to, or null when there is nothing to notice. */
  messageId: string | null;
  /** The person noticed it: they moved over, focused, scrolled, touched or pressed anywhere in the pane. */
  onSeen: (messageId: string) => void;
  /**
   * How long the cue must have been on screen before an interaction counts (ms). A pointer already resting on the pane
   * when the message lands is not "noticing" it. Default 700.
   */
  minVisibleMs?: number;
}

/**
 * The cue the pane draws: the host's (`newMessageCue`), or — while `enabled` — her newest message as it arrives
 * (`onArrival`, from the list). One at a time: whichever came last wins, so a message arriving after the host's cue
 * takes the light from it; noticing that one counts as noticing the host's too, or the host's would light again.
 * Turned off, what it had is dropped: a message that arrived meanwhile is never lit later.
 */
export function useArrivalCue(
  host: NewMessageCue | undefined,
  enabled: boolean,
): { cue: NewMessageCue | undefined; onArrival: (key: string) => void } {
  const [arrived, setArrived] = useState<{ key: string; at: number } | null>(null);
  const order = useRef(0);
  const hostId = host?.messageId ?? null;
  const hostAt = useRef<{ id: string | null; at: number }>({ id: null, at: 0 });
  if (hostId !== hostAt.current.id) {
    order.current += 1;
    hostAt.current = { id: hostId, at: order.current };
  }
  const on = useRef(enabled);
  on.current = enabled;
  useEffect(() => {
    if (!enabled) setArrived(null);
  }, [enabled]);
  const onArrival = useCallback((key: string) => {
    if (!on.current) return;
    order.current += 1;
    setArrived({ key, at: order.current });
  }, []);
  const hostSeen = useRef(host?.onSeen);
  hostSeen.current = host?.onSeen;
  const own = arrived && (!hostId || arrived.at > hostAt.current.at) ? arrived.key : null;
  const minVisibleMs = host?.minVisibleMs;
  const ownCue = useMemo<NewMessageCue | undefined>(
    () =>
      own
        ? {
            messageId: own,
            minVisibleMs,
            onSeen: () => {
              setArrived(null);
              if (hostId) hostSeen.current?.(hostId);
            },
          }
        : undefined,
    [own, hostId, minVisibleMs],
  );
  return { cue: ownCue ?? host, onArrival };
}

const EVENTS = ["pointermove", "pointerdown", "focusin", "wheel", "touchstart", "keydown", "click"] as const;
export const DEFAULT_MIN_VISIBLE_MS = 700;

/**
 * Clears the cue on any interaction inside the pane — including its empty areas — once the cue has been visible for
 * `minVisibleMs`. Listens on the pane's root (capture), plus `scroll` which does not bubble.
 */
export function useNewMessageCueClearing(root: RefObject<HTMLElement | null>, cue: NewMessageCue | undefined): void {
  const messageId = cue?.messageId ?? null;
  const onSeen = cue?.onSeen;
  const minVisible = cue?.minVisibleMs ?? DEFAULT_MIN_VISIBLE_MS;
  useEffect(() => {
    const node = root.current;
    if (!node || !messageId || !onSeen) return;
    const shownAt = Date.now();
    let done = false;
    const seen = () => {
      if (done || Date.now() - shownAt < minVisible) return;
      done = true;
      onSeen(messageId);
    };
    for (const name of EVENTS) node.addEventListener(name, seen, { capture: true, passive: true });
    node.addEventListener("scroll", seen, { capture: true, passive: true });
    return () => {
      for (const name of EVENTS) node.removeEventListener(name, seen, { capture: true });
      node.removeEventListener("scroll", seen, { capture: true });
    };
  }, [root, messageId, onSeen, minVisible]);
}

/**
 * Whether the cued message is already in view. The pill says "there is something you have not seen" — so with the
 * message on screen (a chat resting at the bottom, where the newest message is) it says nothing true and is hidden;
 * it shows only while the message is out of sight. Unknown (no IntersectionObserver, message not drawn yet) counts as
 * out of sight, so the pill is never lost to an environment that cannot measure.
 */
export function useCuedMessageInView(root: RefObject<HTMLElement | null>, messageId: string | null): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    setInView(false);
    const node = root.current;
    if (!node || !messageId || typeof IntersectionObserver === "undefined") return;
    let io: IntersectionObserver | null = null;
    let watched: Element | null = null;
    const attach = () => {
      const el = node.querySelector("[data-ada-new]");
      if (el === watched) return;
      io?.disconnect();
      watched = el;
      if (!el) return setInView(false);
      io = new IntersectionObserver((entries) => {
        const last = entries[entries.length - 1];
        if (last) setInView(last.isIntersecting && last.intersectionRatio >= 0.5);
      }, { threshold: [0, 0.5, 1] });
      io.observe(el);
    };
    attach();
    const mo = typeof MutationObserver === "undefined" ? null : new MutationObserver(attach);
    mo?.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-ada-new"] });
    return () => {
      mo?.disconnect();
      io?.disconnect();
    };
  }, [root, messageId]);
  return inView;
}

/** The pill over the pane: a gentle pulse and "New message"; pressing it brings the message into view. */
export function NewMessageBadge({ onPress }: { onPress: () => void }) {
  return (
    <button
      aria-label="New message from the assistant"
      className="absolute top-3 right-3 z-30 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-popover px-2.5 py-1 font-medium text-foreground text-xs shadow-md"
      data-ada-enter="quiet"
      data-slot="assistant-new-message"
      onClick={onPress}
      type="button"
    >
      <span className="relative flex size-2" aria-hidden>
        <span className="ada-cue-ping absolute inline-flex size-full rounded-full bg-[var(--assistant-accent,var(--primary))] opacity-60" />
        <span className="relative inline-flex size-2 rounded-full bg-[var(--assistant-accent,var(--primary))]" />
      </span>
      <BellDotIcon aria-hidden className="size-3.5" />
      New message
    </button>
  );
}
