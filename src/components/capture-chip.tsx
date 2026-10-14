"use client";

import { ScanIcon, XIcon } from "lucide-react";

import type { AssistantCapture } from "../types";

/**
 * A part of the page the person pointed at, as it waits in the composer or sits on their message: a small picture
 * of it, what it is ("Members · 3 rows") and where ("Club"). The picture is for the person; the assistant reads
 * what is inside, not the pixels.
 */
export function CaptureChip({ capture, onRemove }: { capture: AssistantCapture; onRemove?: () => void }) {
  const where = capture.tab?.title || capture.page || "Selected on the page";
  return (
    <div
      className="relative flex max-w-64 items-center gap-2 rounded-xl border border-border bg-card p-1.5 pr-2 text-left shadow-[0_1px_2px_rgba(17,12,0,0.04)]"
      data-slot="assistant-capture-chip"
      title={capture.text ? capture.text.slice(0, 300) : capture.label}
    >
      <div className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
        {capture.thumbnail ? (
          <img alt="" className="size-full object-cover object-left-top" src={capture.thumbnail} />
        ) : (
          <ScanIcon aria-hidden className="size-4 animate-pulse text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-foreground text-xs">{capture.label}</p>
        <p className="truncate text-[11px] text-muted-foreground">{where}</p>
      </div>
      {onRemove ? (
        <button
          aria-label={`Remove ${capture.label}`}
          className="-mr-0.5 shrink-0 cursor-pointer rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={onRemove}
          type="button"
        >
          <XIcon aria-hidden className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
