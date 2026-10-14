"use client";

import { Button, ChatToolCard, ChatToolCardActions, ChatToolCardHeader } from "@momentumworld/ui-react";
import { ShieldCheckIcon } from "lucide-react";

import type { PendingApproval } from "../../types";

export interface ApprovalCardProps {
  approval: PendingApproval;
  label: string;
  /** The page described this action in its own words: the label says it all, and the raw fields are not shown. */
  described?: boolean;
  onResolve: (approve: boolean) => void;
  disabled?: boolean;
}

/** Keys that are plumbing — ids, slugs, the page's own context — never what a person is approving. */
const PLUMBING = /(^|_)(id|ids|uuid|slug|token|key|event|thread|conversation|page|request|focus|source)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function shown(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return value.toLocaleString("en-US");
  if (typeof value === "string") return UUID.test(value.trim()) ? null : value.trim();
  if (Array.isArray(value)) {
    const items = value.map(shown).filter((item): item is string => Boolean(item));
    return items.length ? items.join(", ") : null;
  }
  return null; // an object is the tool's own structure, not a line a person reads
}

/** What is being approved, as a person reads it: "Name: VIP guests", never "tag_type: invitation" or an id. */
export function approvalLines(args: Record<string, unknown>): string[] {
  return Object.entries(args)
    .filter(([key]) => !PLUMBING.test(key.toLowerCase()))
    .map(([key, value]) => {
      const text = shown(value);
      if (!text) return null;
      const name = key.replace(/[_-]+/g, " ").trim();
      return `${name.charAt(0).toUpperCase()}${name.slice(1)}: ${text.length > 120 ? `${text.slice(0, 119)}…` : text}`;
    })
    .filter((line): line is string => Boolean(line))
    .slice(0, 5);
}

/**
 * Nothing leaves without a yes: the assistant proposed something that reaches a person,
 * spends money or changes the plan for the team, and it waits here until the person decides.
 * A yes covers exactly this.
 */
export function ApprovalCard({ approval, label, described = false, onResolve, disabled }: ApprovalCardProps) {
  const lines = described ? [] : approvalLines(approval.arguments ?? {});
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
