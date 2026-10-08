"use client";

import { cn } from "@momentumworld/ui-react";
import { CheckIcon, ChevronDownIcon, LoaderCircleIcon } from "lucide-react";

/**
 * Tools whose whole result is a card in the conversation: the question card, the "open the other
 * dinner?" card. The card is what she did; counting it as "1 tool" on the line above says it twice.
 */
export const DRAWN_AS_CARDS = new Set([
  "ask_user_question",
  "propose_event_switch",
  "open_thread",
  "show_profile",
  "show_facts",
  "show_offer",
  "show_earnings",
  "show_people",
  "request_upload",
  "offer_replies",
]);

export interface ToolActivityItem {
  id: string;
  label: string;
  running: boolean;
}

/** One row per distinct label, with how many times it ran: three identical searches are one line. */
export function groupActivity(items: ToolActivityItem[]): { label: string; count: number; running: boolean }[] {
  const groups = new Map<string, { label: string; count: number; running: boolean }>();
  for (const item of items) {
    const group = groups.get(item.label);
    if (group) {
      group.count += 1;
      group.running ||= item.running;
    } else {
      groups.set(item.label, { label: item.label, count: 1, running: item.running });
    }
  }
  return [...groups.values()];
}

/**
 * What Ada used to write a message, as one quiet pill on its time line — "3 tools", or a spinner
 * while any is still running — instead of a chip per call. A turn that searched three times
 * read as three identical chips that pushed the time and the duration onto two lines; the
 * count says the same thing in one word, and the list is there for whoever wants it.
 */
export function ToolActivityPill({
  items,
  open,
  onToggle,
  controls,
}: {
  items: ToolActivityItem[];
  open: boolean;
  onToggle: () => void;
  controls: string;
}) {
  const running = items.some((item) => item.running);
  const count = items.length;
  return (
    <button
      aria-controls={controls}
      aria-expanded={open}
      className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      data-running={running ? "" : undefined}
      data-slot="assistant-tools-pill"
      onClick={onToggle}
      title={open ? "Hide what Ada used" : "Show what Ada used"}
      type="button"
    >
      {running ? (
        <LoaderCircleIcon aria-hidden className="size-3 animate-spin" />
      ) : (
        <CheckIcon aria-hidden className="size-3" />
      )}
      <span>
        {count} {count === 1 ? "tool" : "tools"}
      </span>
      <ChevronDownIcon aria-hidden className={cn("size-3 transition-transform duration-200", open && "rotate-180")} />
    </button>
  );
}

/** The list the pill opens, drawn above the message it belongs to. */
export function ToolActivityList({ items, id }: { items: ToolActivityItem[]; id: string }) {
  return (
    <ul
      className="fade-in-0 slide-in-from-bottom-1 flex w-fit max-w-[85%] animate-in flex-col gap-1 rounded-xl border border-border/72 bg-card/72 px-3 py-2 text-muted-foreground text-xs duration-200"
      data-slot="assistant-tools-list"
      id={id}
    >
      {groupActivity(items).map((group) => (
        <li className="flex items-center gap-2" key={group.label}>
          {group.running ? (
            <LoaderCircleIcon aria-hidden className="size-3 shrink-0 animate-spin" />
          ) : (
            <CheckIcon aria-hidden className="size-3 shrink-0" />
          )}
          <span className="min-w-0 truncate text-foreground/80">{group.label}</span>
          {group.count > 1 ? <span className="shrink-0 tabular-nums">×{group.count}</span> : null}
        </li>
      ))}
    </ul>
  );
}
