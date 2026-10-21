"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Puts text on the clipboard: the async API where the page may use it, a hidden textarea where it may not. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the textarea route
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * A message's Copy action: a small icon under the bubble — shown on hover or keyboard focus, always on touch — that
 * turns into a tick with a "Copied" note for a moment. A real button with a name, so it is reachable by keyboard
 * and read by a screen reader (the note is a live region).
 */
export function CopyButton({ text, label = "Copy message" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  return (
    <span className="relative inline-flex" data-ada-copy="" data-copied={copied ? "" : undefined}>
      <button
        aria-label={label}
        className="inline-flex size-5 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        onClick={async () => {
          if (!(await copyText(text))) return;
          setCopied(true);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), 1600);
        }}
        type="button"
      >
        <span className="relative size-3.5">
          <CopyIcon aria-hidden className="ada-swap absolute inset-0 size-3.5" data-on={copied ? undefined : ""} />
          <CheckIcon aria-hidden className="ada-swap absolute inset-0 size-3.5 text-emerald-600" data-on={copied ? "" : undefined} />
        </span>
      </button>
      <span aria-live="polite" className="sr-only" role="status">
        {copied ? "Copied" : ""}
      </span>
      {copied ? (
        <span
          aria-hidden
          className="ada-note pointer-events-none absolute right-0 bottom-full mb-1 rounded-md bg-foreground px-1.5 py-0.5 text-[10px] text-background"
          data-slot="assistant-copied"
        >
          Copied
        </span>
      ) : null}
    </span>
  );
}
