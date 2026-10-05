"use client";

import { ChatStage, cn } from "@momentumworld/ui-react";
import { XIcon } from "lucide-react";

import { useAssistant } from "../context";
import { AssistantMotionStyles } from "../motion";
import { ApprovalCard } from "./blocks/approval-card";
import { humanToolName } from "./message-view";
import { AssistantHeader } from "./assistant-header";
import { Composer } from "./composer";
import { MessageList } from "./message-list";
import { AssistantTasksPanel } from "./tasks-panel";

export interface AssistantPaneProps {
  /**
   * `docked` — the column beside the dashboard. `stage` — the whole screen, the conversation
   * centred with a larger portrait: how a person's first visit opens. The same element either
   * way, so moving from one to the other reloads nothing.
   */
  variant?: "docked" | "stage";
  className?: string;
}

/**
 * The assistant. It fills its parent — the host decides where it sits — and it has no close,
 * hide or minimise control: the assistant is always open, because the page is worked through
 * it. What waits for the person's yes sits above the composer until they decide.
 */
export function AssistantPane({ variant = "docked", className }: AssistantPaneProps) {
  const assistant = useAssistant();
  const { approvals, busy, error, config } = assistant;
  const stage = variant === "stage";
  return (
    <ChatStage
      aria-label={`Conversation with ${config.persona?.name ?? "Ada"}`}
      className={cn("h-full", className)}
      data-slot="assistant-pane"
      data-variant={variant}
      role="region"
    >
      <AssistantMotionStyles />
      <AssistantHeader size={stage ? "lg" : "default"} />
      <MessageList centered={stage} />
      {error || assistant.loadFailed ? (
        <div
          className={cn(
            "relative z-20 mx-3 mb-2 flex items-start gap-2 rounded-xl border border-destructive/24 bg-destructive/8 px-3 py-2 text-destructive-foreground text-sm",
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
        <div className={cn("relative z-20 flex flex-col gap-2 px-3 pb-2", stage && "mx-auto w-full max-w-[42rem] px-4 sm:px-6")}>
          {approvals.map((approval) => (
            <div data-ada-enter="card" key={approval.id}>
            <ApprovalCard
              approval={approval}
              disabled={busy}
              label={config.describeApproval?.(approval) ?? humanToolName(approval.tool_name)}
              onResolve={(approve) => void assistant.resolveApproval(approval.id, approve)}
            />
            </div>
          ))}
        </div>
      ) : null}
      <Composer centered={stage} />
      <AssistantTasksPanel />
    </ChatStage>
  );
}
