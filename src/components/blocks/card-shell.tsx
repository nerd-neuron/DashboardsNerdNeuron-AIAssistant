"use client";

import type { ReactNode } from "react";

import { Avatar } from "@nerdneuron/ui-react";

import { ExternalLinkIcon } from "lucide-react";

import type { CardLink as CardLinkShape, CardPerson } from "../../types";
import { ACCENT_TEXT, LINK_TEXT } from "./accent-classes";

/** Only web pages open from a card: anything else (javascript:, data:) is drawn as plain text. */
export function safeUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

const APP_ORIGIN = "https://app.invalid";

/**
 * A page of this app — a path from its root ("/club?tab=members") — or null for anything that would leave it:
 * "//elsewhere.example" and "/\elsewhere.example" start with a slash, yet a browser reads both as another site.
 */
export function appPath(href: string | undefined | null): string | null {
  if (!href?.startsWith("/")) return null;
  try {
    const parsed = new URL(href, APP_ORIGIN);
    return parsed.origin === APP_ORIGIN ? `${parsed.pathname}${parsed.search}${parsed.hash}` : null;
  } catch {
    return null;
  }
}

/** A button that opens a page in a new tab — "Add to Chrome", "Connect your bank". A link written as text was
 *  neither clickable nor kept inside the card (2026-10-15). */
export function CardLinkButton({ link }: { link: CardLinkShape }) {
  const href = safeUrl(link.url);
  if (!href) return null;
  return (
    <a
      className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 font-medium text-primary-foreground text-sm transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      data-slot="assistant-card-link"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      {link.label}
      <ExternalLinkIcon aria-hidden className="size-3.5" />
    </a>
  );
}

const URL_IN_TEXT = /(https?:\/\/[^\s<>"')\]]+)/g;

/** Words with any web address in them made a link that opens in a new tab, and allowed to wrap anywhere. */
export function Linkified({ text }: { text: string }) {
  const parts = text.split(URL_IN_TEXT);
  return (
    <>
      {parts.map((part, index) => {
        const href = index % 2 === 1 ? safeUrl(part) : null;
        return href ? (
          <a
            className={`break-all font-medium ${LINK_TEXT} underline underline-offset-2`}
            href={href}
            // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one string, in order
            key={index}
            rel="noopener noreferrer"
            target="_blank"
          >
            {part}
          </a>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one string, in order
          <span key={index}>{part}</span>
        );
      })}
    </>
  );
}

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
    <div className="flex w-full flex-col gap-3 rounded-3xl border border-border bg-card p-4 shadow-soft" data-ada-card="" data-slot={slot}>
      {label || note ? (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          {label ? (
            <span className={`text-balance font-medium text-[11px] ${ACCENT_TEXT} uppercase tracking-wider`} data-slot="assistant-card-label">
              {label}
            </span>
          ) : null}
          {note ? <span className="text-pretty text-muted-foreground text-xs">{note}</span> : null}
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
        <p className={`truncate font-semibold text-foreground ${size === "lg" ? "text-base" : "text-sm"}`} title={person.name}>
          {person.name}
        </p>
        {/* The title and the reason are the point of the row: two lines each, the whole text on hover (QA 2026-10-23). */}
        {subtitle ? (
          <p className="line-clamp-2 break-words text-foreground/80 text-sm leading-snug" title={subtitle}>
            {subtitle}
          </p>
        ) : null}
        {person.detail ? (
          <p className="line-clamp-2 break-words text-muted-foreground text-xs leading-snug" title={person.detail}>
            {person.detail}
          </p>
        ) : null}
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

/** The check before a line; its colour is the caller's, since a dark band needs another than a card. */
export function CheckMark({ className }: { className: string }) {
  return (
    <svg aria-hidden className={className} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
      <path d="m5 12 4 4L19 6" />
    </svg>
  );
}

/** A list with a check before each line, the demo's `.secure-list` and `.checks`. */
export function CheckList({ items }: { items?: { title: string; text?: string }[] }) {
  if (!items?.length) return null;
  return (
    <ul className="flex flex-col gap-1.5" data-slot="assistant-card-checks">
      {items.map((item) => (
        <li className="flex items-start gap-2 text-sm" key={item.title}>
          <CheckMark className={`mt-0.5 size-4 shrink-0 ${ACCENT_TEXT}`} />
          <span className="min-w-0 text-pretty">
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
            <span className={`block whitespace-nowrap font-semibold ${ACCENT_TEXT}`}>{total.value}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
