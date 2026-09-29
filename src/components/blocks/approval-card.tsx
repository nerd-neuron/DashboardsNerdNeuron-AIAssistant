"use client";

import { Button, ChatToolCard, ChatToolCardActions, ChatToolCardHeader } from "@momentumworld/ui-react";
import { ShieldCheckIcon } from "lucide-react";

import type { PendingApproval } from "../../types";

export interface ApprovalCardProps {
  approval: PendingApproval;
  label: string;
  onResolve: (approve: boolean) => void;
  disabled?: boolean;
}

function summary(args: Record<string, unknown>): string[] {
  return Object.entries(args)
    .filter(([key, value]) => !key.endsWith("_id") && value !== null && value !== "" && typeof value !== "object")
    .slice(0, 5)
    .map(([key, value]) => `${key.replace(/_/g, " ")}: ${String(value)}`);
}

/**
 * Nothing leaves without a yes: the assistant proposed something that reaches a person,
 * spends money or changes the plan for the team, and it waits here until the person decides.
 * A yes covers exactly this.
 */
export function ApprovalCard({ approval, label, onResolve, disabled }: ApprovalCardProps) {
  const lines = summary(approval.arguments ?? {});
  return (
    <ChatToolCard data-slot="assistant-approval">
      <ChatToolCardHeader>
        <ShieldCheckIcon aria-hidden className="size-4 text-muted-foreground" />
        <span>{label}</span>
      </ChatToolCardHeader>
      {lines.length ? (
        <ul className="mt-2 flex flex-col gap-0.5 text-muted-foreground text-xs">
          {lines.map((line) => (
            <li className="truncate" key={line}>
              {line}
            </li>
          ))}
        </ul>
      ) : null}
      <ChatToolCardActions>
        <Button disabled={disabled} onClick={() => onResolve(false)} size="sm" variant="ghost">
          Not now
        </Button>
        <Button disabled={disabled} onClick={() => onResolve(true)} size="sm">
          Approve
        </Button>
      </ChatToolCardActions>
    </ChatToolCard>
  );
}
