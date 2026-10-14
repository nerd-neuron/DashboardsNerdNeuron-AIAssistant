"use client";

import type { ReactNode } from "react";

import { Avatar } from "@momentumworld/ui-react";

import type { CardPerson } from "../../types";

/** The frame every display card shares: an eyebrow label with a small note beside it, then the body. */
export function CardShell({
  label,
  note,
  slot,
  children,
}: {
  label?: string;
  note?: string;
  slot: string;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full flex-col gap-3 rounded-2xl border border-border bg-card p-4" data-slot={slot}>
      {label || note ? (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          {label ? (
            <span className="font-medium text-[11px] text-primary uppercase tracking-wider" data-slot="assistant-card-label">
              {label}
            </span>
          ) : null}
          {note ? <span className="text-muted-foreground text-xs">{note}</span> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Up to two initials, from words that start with a letter or a digit: "StartX (test)" is "S", never "S(". */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+/u, ""))
    .filter((word) => /^[\p{L}\p{N}]/u.test(word) && !/^(test|inc|llc|ltd)\b/i.test(word))
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

/** A person as the demo draws one: the face, the name, the title and company, one line of detail. */
export function PersonLine({ person, size = "md" }: { person: CardPerson; size?: "sm" | "md" | "lg" }) {
  const subtitle = [person.title, person.company].filter(Boolean).join(", ");
  return (
    <div className="flex items-center gap-3" data-slot="assistant-card-person">
      <Avatar alt={person.name} initials={initialsOf(person.name)} size={size} src={person.avatar_url ?? undefined} />
      <div className="min-w-0">
        <p className={`truncate font-semibold text-foreground ${size === "lg" ? "text-base" : "text-sm"}`}>{person.name}</p>
        {subtitle ? <p className="truncate text-foreground/80 text-sm">{subtitle}</p> : null}
        {person.detail ? <p className="truncate text-muted-foreground text-xs">{person.detail}</p> : null}
      </div>
    </div>
  );
}

/** Small chips, the demo's `.chip-row`. */
export function Chips({ chips }: { chips?: string[] }) {
  if (!chips?.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5" data-slot="assistant-card-chips">
      {chips.map((chip) => (
        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-secondary-foreground text-xs" key={chip}>
          {chip}
        </span>
      ))}
    </div>
  );
}

/** A list with a check before each line, the demo's `.secure-list` and `.checks`. */
export function CheckList({ items }: { items?: { title: string; text?: string }[] }) {
  if (!items?.length) return null;
  return (
    <ul className="flex flex-col gap-1.5" data-slot="assistant-card-checks">
      {items.map((item) => (
        <li className="flex items-start gap-2 text-sm" key={item.title}>
          <svg aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
            <path d="m5 12 4 4L19 6" />
          </svg>
          <span className="min-w-0">
            <span className="font-medium text-foreground">{item.title}</span>
            {item.text ? <span className="text-muted-foreground"> — {item.text}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The demo's `.earn-strip`: a few amounts joined by + and =, the total set apart. */
export function AmountStrip({
  items,
  total,
}: {
  items: { label: string; value: string }[];
  total?: { label: string; value: string } | null;
}) {
  if (!items.length && !total) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-secondary/60 px-3 py-2.5" data-slot="assistant-card-strip">
      {items.map((item, index) => (
        <div className="flex items-center gap-2" key={item.label}>
          {index > 0 ? <span className="text-muted-foreground">+</span> : null}
          <div className="min-w-0">
            <span className="block text-[11px] text-muted-foreground">{item.label}</span>
            <span className="block whitespace-nowrap font-semibold text-foreground text-sm">{item.value}</span>
          </div>
        </div>
      ))}
      {total ? (
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">=</span>
          <div className="min-w-0">
            <span className="block text-[11px] text-muted-foreground">{total.label}</span>
            <span className="block whitespace-nowrap font-semibold text-primary">{total.value}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
