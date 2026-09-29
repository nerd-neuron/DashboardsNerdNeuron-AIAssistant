"use client";

import { cn } from "@momentumworld/ui-react";

import { useAssistant } from "../context";

export interface AssistantMobileSwitchProps {
  /** What the other half shows — the tab's title. */
  pageTitle: string;
  /** Which half is on screen. */
  view: "page" | "assistant";
  onViewChange: (view: "page" | "assistant") => void;
  className?: string;
}

/**
 * On a phone there is no room for two columns, so the page and the assistant share the screen
 * as two tabs — the assistant is always one tap away, never closed.
 */
export function AssistantMobileSwitch({ pageTitle, view, onViewChange, className }: AssistantMobileSwitchProps) {
  const { config, busy, tasks } = useAssistant();
  const name = config.persona?.name ?? "Ada";
  const waiting = tasks?.counts.open_person ?? 0;
  const tab = (key: "page" | "assistant", label: string, extra?: string) => (
    <button
      aria-selected={view === key}
      className={cn(
        "relative flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 truncate px-3 text-sm transition-colors",
        view === key ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
      onClick={() => onViewChange(key)}
      role="tab"
      type="button"
    >
      <span className="truncate">{label}</span>
      {extra ? <span className="text-muted-foreground text-xs">{extra}</span> : null}
      {view === key ? <span aria-hidden className="absolute inset-x-6 bottom-0 h-0.5 rounded-full bg-foreground" /> : null}
    </button>
  );
  return (
    <div
      aria-label="Page or assistant"
      className={cn("flex shrink-0 border-border border-b bg-background", className)}
      data-slot="assistant-mobile-switch"
      role="tablist"
    >
      {tab("page", pageTitle)}
      {tab("assistant", name, busy ? "· working" : waiting ? `· ${waiting} for you` : "· continue")}
    </div>
  );
}
