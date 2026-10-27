"use client";

import { ListChecksIcon } from "lucide-react";

import { useAssistant } from "../context";

/**
 * The person's way into the plan's two task lists, above the composer: "Tasks", with a count
 * of what waits on them and a quiet dot while the assistant has work running.
 */
export function TasksPill() {
  const { tasks, openTasks, config } = useAssistant();
  const waiting = (tasks?.counts.open_person ?? 0) + (tasks?.counts.results_ready ?? 0);
  const running = tasks?.counts.ada_in_progress ?? 0;
  const name = config.persona?.name ?? "Ada";
  const described = [
    waiting ? `${waiting} waiting on you` : null,
    running ? `${name} is working on ${running}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <button
      aria-label={described ? `Tasks — ${described}` : "Tasks"}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 font-medium text-foreground text-xs shadow-xs transition-colors hover:bg-accent"
      data-slot="assistant-tasks-pill"
      onClick={openTasks}
      type="button"
    >
      <ListChecksIcon aria-hidden className="size-3.5 text-muted-foreground" />
      <span>Tasks</span>
      {waiting ? (
        <span className="min-w-4 rounded-full bg-[var(--assistant-accent,var(--primary))] px-1.5 text-center text-[10px] text-[var(--assistant-accent-foreground,var(--primary-foreground))] tabular-nums">
          {waiting}
        </span>
      ) : null}
      {running ? (
        <span aria-hidden className="size-1.5 rounded-full bg-success-foreground motion-safe:animate-pulse" />
      ) : null}
    </button>
  );
}
