"use client";

import { UploadIcon } from "lucide-react";
import { useRef, useState } from "react";

import type { CardReply, UploadBlock } from "../../types";
import { ACCENT_TEXT } from "./accent-classes";
import { CardReplies } from "./card-replies";
import { CardShell, CheckList } from "./card-shell";

export interface UploadCardProps {
  block: UploadBlock;
  /** The person chose files: send them as their message. */
  onFiles: (files: File[]) => void;
  onReply: (reply: CardReply) => void;
  settled?: boolean;
  disabled?: boolean;
}

/**
 * A request for a file — the demo's "Drop your member list here": a drop zone, what is enough
 * and what is better, and the assurances. Choosing a file sends it as the person's message.
 */
export function UploadCard({ block, onFiles, onReply, settled, disabled }: UploadCardProps) {
  const input = useRef<HTMLInputElement>(null);
  const [sent, setSent] = useState<string | null>(null);
  const spent = settled || sent !== null;

  const take = (files: FileList | null) => {
    const list = Array.from(files ?? []);
    if (!list.length || spent) return;
    setSent(list.map((file) => file.name).join(", "));
    onFiles(list);
  };

  return (
    <CardShell slot="assistant-upload">
      {spent ? (
        <p className="text-muted-foreground text-sm" data-slot="assistant-upload-done">
          {/* "Sent", not "Uploaded": a file sent may still be refused, and the answer is the next line. */}
          {sent ? `Sent ${sent}.` : block.title}
        </p>
      ) : (
        <button
          className="flex w-full cursor-pointer flex-col items-center gap-1 rounded-xl border border-border border-dashed bg-secondary/40 px-4 py-5 text-center transition-colors hover:border-primary/40 hover:bg-secondary/70 disabled:pointer-events-none disabled:opacity-50"
          data-slot="assistant-upload-zone"
          disabled={disabled}
          onClick={() => input.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            take(event.dataTransfer.files);
          }}
          type="button"
        >
          <UploadIcon aria-hidden className={`size-6 ${ACCENT_TEXT}`} />
          <span className="text-balance font-semibold text-foreground text-sm">{block.title}</span>
          {block.hint ? <span className="text-pretty text-muted-foreground text-xs">{block.hint}</span> : null}
          <span className="mt-1 rounded-full border border-border bg-background px-3 py-1 text-foreground text-xs">Choose a file</span>
        </button>
      )}
      <input accept={block.accept} aria-hidden className="hidden" multiple onChange={(event) => take(event.target.files)} ref={input} tabIndex={-1} type="file" />
      {block.enough || block.better ? (
        <div className="grid gap-2 sm:grid-cols-2" data-slot="assistant-upload-needs">
          {block.enough ? (
            <div className="rounded-xl border border-border px-3 py-2">
              <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Enough</p>
              <p className="font-medium text-foreground text-sm">{block.enough}</p>
            </div>
          ) : null}
          {block.better ? (
            <div className="rounded-xl border border-border px-3 py-2">
              <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Even better</p>
              <p className="font-medium text-foreground text-sm">{block.better}</p>
            </div>
          ) : null}
        </div>
      ) : null}
      <CheckList items={(block.assurances ?? []).map((title) => ({ title }))} />
      <CardReplies disabled={disabled} onReply={onReply} replies={block.replies} settled={settled} />
    </CardShell>
  );
}
