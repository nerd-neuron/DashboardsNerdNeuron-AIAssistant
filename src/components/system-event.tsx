"use client";

import { Badge, cn } from "@momentumworld/ui-react";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";

import { messageClock } from "../message-time";
import type { AssistantMessage } from "../types";

/**
 * Something that happened on the person's computer — "Password set", "LinkedIn connected" — said by neither of them, so
 * neither on Ada's side nor on theirs: a badge in the middle of the conversation, a check in a calm green when it is
 * done and an alert in amber when it needs them, its time beside it. Ada's answer to it is an ordinary line after it.
 */
export function SystemEventBadge({ message }: { message: AssistantMessage }) {
  const label = message.content.trim();
  if (!label) return null;
  const attention = message.sender?.tone === "attention";
  const Icon = attention ? CircleAlertIcon : CircleCheckIcon;
  const clock = messageClock(message.created_at);
  return (
    <div
      className="flex min-w-0 items-center justify-center gap-1.5 py-1"
      data-slot="assistant-system-event"
      data-tone={attention ? "attention" : "done"}
    >
      <Badge
        aria-label={label}
        className={cn("min-w-0 max-w-full", attention ? "border-warning/32" : "border-success/32")}
        role="status"
        shape="pill"
        size="lg"
        variant={attention ? "warning" : "success"}
      >
        <Icon aria-hidden className="size-3.5" />
        <span className="min-w-0 truncate">{label}</span>
      </Badge>
      {clock ? (
        <time className="shrink-0 text-[11px] text-muted-foreground tabular-nums" dateTime={message.created_at}>
          {clock}
        </time>
      ) : null}
    </div>
  );
}
