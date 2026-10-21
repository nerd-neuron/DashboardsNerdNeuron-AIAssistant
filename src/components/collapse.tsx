"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

export const COLLAPSE_MS = 260;

/**
 * A slot that opens and closes without a jump: its height eases between 0 and its content's (a grid track, so
 * nothing is measured), the content fades, and on the way out the LAST content stays drawn until it has gone — a
 * bar that unmounts in one frame is what made the composer tick when dictation stopped.
 */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  const last = useRef<ReactNode>(children);
  if (open) last.current = children;
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      // One frame at 0 first, so the opening has something to transition from.
      const frame = window.requestAnimationFrame(() => setExpanded(true));
      return () => window.cancelAnimationFrame(frame);
    }
    setExpanded(false);
    const timer = window.setTimeout(() => setMounted(false), COLLAPSE_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!mounted && !open) return null;
  return (
    <div
      aria-hidden={!open}
      data-ada-collapse={expanded && open ? "open" : "closed"}
      style={{ display: "grid", gridTemplateRows: expanded && open ? "1fr" : "0fr" }}
    >
      <div className="min-h-0 overflow-hidden">{last.current}</div>
    </div>
  );
}
