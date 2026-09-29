"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@momentumworld/ui-react";
import { CheckIcon, CircleIcon, DownloadIcon, FileTextIcon, LoaderIcon } from "lucide-react";

import type { ChecklistBlock, DocumentBlock, TableBlock } from "../../types";

/** In chat a list stays short (the wiki: at most ten rows, then totals); the rest lives in a tab. */
const CHAT_ROW_LIMIT = 10;

function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return Array.isArray(value) ? value.map(cell).join(", ") : JSON.stringify(value);
  return String(value);
}

export function TableResult({ block }: { block: TableBlock }) {
  const rows = block.rows.slice(0, CHAT_ROW_LIMIT);
  const more = Math.max((block.row_count || block.rows.length) - rows.length, 0);
  return (
    <div className="w-full overflow-hidden rounded-2xl border border-border bg-card" data-slot="assistant-table">
      <div className="max-h-80 overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {block.columns.map((column) => (
                <TableHead className="whitespace-nowrap capitalize" key={column}>
                  {column.replace(/_/g, " ")}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows carry no stable key of their own
              <TableRow key={index}>
                {block.columns.map((column) => (
                  <TableCell className="max-w-56 truncate" key={column}>
                    {cell(row[column])}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {more ? <p className="border-border border-t px-3 py-2 text-muted-foreground text-xs">+{more} more</p> : null}
    </div>
  );
}

export function DocumentResult({ block }: { block: DocumentBlock }) {
  const title = block.title || block.filename;
  const body = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
        <FileTextIcon aria-hidden className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-foreground text-sm">{title}</span>
        <span className="block text-muted-foreground text-xs uppercase">{block.format}</span>
      </span>
      {block.download_url ? <DownloadIcon aria-hidden className="size-4 text-muted-foreground" /> : null}
    </>
  );
  return block.download_url ? (
    <a
      className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 transition-colors hover:bg-accent"
      data-slot="assistant-document"
      download={block.filename}
      href={block.download_url}
      rel="noreferrer"
      target="_blank"
    >
      {body}
    </a>
  ) : (
    <div className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3" data-slot="assistant-document">
      {body}
    </div>
  );
}

/** The steps of the work in front of the person right now — the turn's own checklist. */
export function ChecklistResult({ block }: { block: ChecklistBlock }) {
  return (
    <ul className="flex w-full flex-col gap-1.5 rounded-2xl border border-border bg-card p-3" data-slot="assistant-checklist">
      {block.tasks.map((task) => (
        <li className="flex items-center gap-2 text-sm" key={task.title}>
          {task.status === "done" ? (
            <CheckIcon aria-label="Done" className="size-4 text-success-foreground" />
          ) : task.status === "in_progress" ? (
            <LoaderIcon aria-label="In progress" className="size-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
          ) : (
            <CircleIcon aria-label="To do" className="size-4 text-muted-foreground/60" />
          )}
          <span className={task.status === "done" ? "text-muted-foreground line-through" : "text-foreground"}>
            {task.title}
          </span>
        </li>
      ))}
    </ul>
  );
}
