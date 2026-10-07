"use client";

import { useEffect, useState } from "react";

import { useAssistant } from "../context";
import type { AssistantTask } from "../types";

/** "about 12 min" / "under a minute" / "any moment now" — from seconds left. */
export function remainingLabel(seconds: number | null): string {
  if (seconds === null) return "";
  if (seconds <= 0) return "any moment now";
  if (seconds < 60) return "under a minute";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `about ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `about ${hours} h ${rest} min` : `about ${hours} h`;
}

/** Seconds left on a task's estimate, counted from its `expected_at` on the page's own clock. */
export function secondsLeft(task: AssistantTask, now: number): number | null {
  if (!task.expected_at) return task.remaining_seconds;
  const expected = new Date(task.expected_at).getTime();
  if (Number.isNaN(expected)) return task.remaining_seconds;
  return Math.max(0, Math.round((expected - now) / 1000));
}

/** A clock that ticks once a second while something is being timed, and not at all otherwise. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

/**
 * The quiet line under the assistant's name while she has work running in the background:
 * what it is and how long is left, counting down on the page's own clock — and, once a result
 * is in, that it is ready to look at. Nothing when nothing runs: the tagline stands.
 */
export function WorkLine({ onOpen }: { onOpen?: () => void }) {
  const { tasks } = useAssistant();
  const running = tasks?.running ?? [];
  const ready = tasks?.ready ?? [];
  const now = useNow(running.length > 0);
  if (!running.length && !ready.length) return null;
  const first = running[0];
  const left = first ? secondsLeft(first, now) : null;
  const more = running.length - 1;
  let text: string;
  if (first) {
    const when = remainingLabel(left);
    text = `${first.progress_note || first.title}${when ? ` · ${when}` : ""}${more > 0 ? ` · +${more} more` : ""}`;
  } else {
    text = ready.length === 1 ? `Ready: ${ready[0].title}` : `${ready.length} results ready`;
  }
  return (
    <button
      aria-label={first ? `Working: ${text}. Open tasks.` : `${text}. Open tasks.`}
      className="mx-auto mt-1 flex max-w-full cursor-pointer items-center gap-1.5 rounded-full px-2 py-0.5 text-muted-foreground text-xs transition-colors hover:bg-accent hover:text-foreground"
      data-slot="assistant-work-line"
      onClick={onOpen}
      type="button"
    >
      <span
        aria-hidden
        className={first ? "size-1.5 shrink-0 rounded-full bg-success-foreground motion-safe:animate-pulse" : "size-1.5 shrink-0 rounded-full bg-success-foreground"}
      />
      <span className="truncate">{text}</span>
    </button>
  );
}
