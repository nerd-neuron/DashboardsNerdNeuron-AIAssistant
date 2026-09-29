"use client";

import {
  Badge,
  Button,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
} from "@momentumworld/ui-react";
import { useState } from "react";

import { useAssistant } from "../context";
import type { AssistantTask } from "../types";

type Filter = "all" | "you" | "others" | "running" | "done";

const STATUS: Record<string, { label: string; variant: "info" | "warning" | "success" | "secondary" | "outline" }> = {
  in_progress: { label: "Running", variant: "info" },
  scheduled: { label: "Scheduled", variant: "secondary" },
  waiting: { label: "Waiting", variant: "warning" },
  blocked: { label: "Blocked", variant: "warning" },
  open: { label: "For you", variant: "info" },
  done: { label: "Done", variant: "success" },
  skipped: { label: "Skipped", variant: "outline" },
};

function formatWhen(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function matches(task: AssistantTask, filter: Filter): boolean {
  switch (filter) {
    case "you":
      return task.owner === "person" && task.status === "open";
    case "others":
      return task.owner === "ada" && (task.status === "waiting" || task.status === "blocked");
    case "running":
      return task.owner === "ada" && (task.status === "in_progress" || task.status === "scheduled");
    case "done":
      return task.status === "done" || task.status === "skipped";
    default:
      return true;
  }
}

function TaskRow({ task, onDone }: { task: AssistantTask; onDone?: () => void }) {
  const status = STATUS[task.status] ?? { label: task.status, variant: "outline" as const };
  const when = formatWhen(task.status === "scheduled" ? task.run_at : task.due_at);
  const detail = task.owner === "person" ? task.how_to || task.why : task.waiting_on ? `Waiting on ${task.waiting_on}` : task.done_when;
  return (
    <li className="flex items-start justify-between gap-3 py-3" data-slot="assistant-task">
      <div className="min-w-0">
        <p className={task.status === "done" ? "text-muted-foreground text-sm line-through" : "text-foreground text-sm"}>
          {task.title}
        </p>
        {detail ? <p className="mt-0.5 text-muted-foreground text-xs">{detail}</p> : null}
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-muted-foreground text-xs">
          <Badge size="sm" variant={status.variant}>
            {status.label}
          </Badge>
          {when ? <span>{task.status === "scheduled" ? `Runs ${when}` : `Due ${when}`}</span> : null}
          {task.event_title ? <span>· {task.event_title}</span> : null}
        </p>
      </div>
      {onDone ? (
        <Button onClick={onDone} size="xs" variant="outline">
          Mark done
        </Button>
      ) : null}
    </li>
  );
}

/**
 * Both lists of the plan, side by side as the wiki asks: what the assistant is doing — running,
 * scheduled, waiting, done — and what only the person can do. The person can tick their own;
 * everything else changes by talking to the assistant.
 */
export function AssistantTasksPanel() {
  const { tasks, tasksOpen, setTasksOpen, completeTask, config } = useAssistant();
  const [filter, setFilter] = useState<Filter>("all");
  const name = config.persona?.name ?? "Ada";
  const all = [...(tasks?.person ?? []), ...(tasks?.ada ?? [])];
  const count = (value: Filter) => all.filter((task) => matches(task, value)).length;
  const tiles: { key: Filter; label: string }[] = [
    { key: "you", label: "Waiting on you" },
    { key: "others", label: "Waiting on others" },
    { key: "running", label: `${name} is on it` },
    { key: "done", label: "Done" },
  ];
  const person = (tasks?.person ?? []).filter((task) => matches(task, filter));
  const ada = (tasks?.ada ?? []).filter((task) => matches(task, filter));

  return (
    <Sheet onOpenChange={setTasksOpen} open={tasksOpen}>
      <SheetPopup side="right">
        <SheetHeader>
          <SheetTitle>Tasks</SheetTitle>
          <SheetDescription>What {name} is doing, and what only you can do.</SheetDescription>
        </SheetHeader>
        <SheetPanel className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Filter tasks">
            {tiles.map((tile) => (
              <button
                aria-pressed={filter === tile.key}
                className="flex cursor-pointer flex-col items-start rounded-xl border border-border px-3 py-2 text-left transition-colors hover:bg-accent aria-pressed:border-primary aria-pressed:bg-accent"
                key={tile.key}
                onClick={() => setFilter(filter === tile.key ? "all" : tile.key)}
                type="button"
              >
                <span className="font-semibold text-foreground text-lg tabular-nums">{count(tile.key)}</span>
                <span className="text-muted-foreground text-xs">{tile.label}</span>
              </button>
            ))}
          </div>
          <section>
            <h3 className="font-semibold text-foreground text-sm">For you</h3>
            {person.length ? (
              <ul className="divide-y divide-border">
                {person.map((task) => (
                  <TaskRow
                    key={task.id}
                    onDone={task.status === "open" ? () => void completeTask(task.id) : undefined}
                    task={task}
                  />
                ))}
              </ul>
            ) : (
              <p className="py-3 text-muted-foreground text-sm">Nothing waits on you.</p>
            )}
          </section>
          <section>
            <h3 className="font-semibold text-foreground text-sm">{name} is doing</h3>
            {ada.length ? (
              <ul className="divide-y divide-border">
                {ada.map((task) => (
                  <TaskRow key={task.id} task={task} />
                ))}
              </ul>
            ) : (
              <p className="py-3 text-muted-foreground text-sm">Nothing running right now.</p>
            )}
          </section>
        </SheetPanel>
      </SheetPopup>
    </Sheet>
  );
}
