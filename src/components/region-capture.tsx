"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { captureLabel, readRegion } from "../capture/read-region";
import { thumbnailOf } from "../capture/thumbnail";
import type { AssistantCapture, CaptureConfig, CaptureRegion } from "../types";

/** A drag shorter than this either way is a click, not a selection. */
const MIN_SIZE = 12;
/** How long the "Cancelled" / "Added" note stays by the pointer. */
const NOTE_MS = 1400;

type Drag = { x0: number; y0: number; x: number; y: number };
type Note = { x: number; y: number; text: string };

const editable = (target: EventTarget | null) =>
  target instanceof Element && Boolean(target.closest("input, textarea, select, [contenteditable=''], [contenteditable=true]"));

function regionOf(drag: Drag): CaptureRegion {
  return {
    x: Math.min(drag.x0, drag.x),
    y: Math.min(drag.y0, drag.y),
    width: Math.abs(drag.x - drag.x0),
    height: Math.abs(drag.y - drag.y0),
  };
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `c-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Pointing at the page. Hold the right mouse button over it and drag: a box follows the pointer, with the page
 * dimmed around it and, by the pointer, what releasing does and how to cancel. Releasing adds what is inside —
 * read from the page as the page describes it, with a small picture of it — to the composer, unsent. A left
 * click while dragging, or Esc, cancels. Inputs keep their own menu; the assistant's pane is never pointed at.
 */
export function RegionCapture({
  config,
  onCapture,
  onThumbnail,
}: {
  config: CaptureConfig;
  onCapture: (capture: AssistantCapture) => void;
  onThumbnail: (id: string, thumbnail: string) => void;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const dragRef = useRef<Drag | null>(null);
  // Windows opens the menu on release: the release that ended a drag must not open it.
  const quietUntil = useRef(0);
  const configRef = useRef(config);
  configRef.current = config;
  const handlers = useRef({ onCapture, onThumbnail });
  handlers.current = { onCapture, onThumbnail };

  useEffect(() => {
    if (config.enabled === false) return;
    const rootOf = () => configRef.current.root();
    const inside = (target: EventTarget | null) => {
      const root = rootOf();
      return Boolean(root && target instanceof Node && root.contains(target) && !(target instanceof Element && target.closest("[data-slot=assistant-pane]")));
    };
    const say = (x: number, y: number, text: string) => {
      setNote({ x, y, text });
      window.setTimeout(() => setNote((current) => (current?.text === text ? null : current)), NOTE_MS);
    };
    const stop = () => {
      dragRef.current = null;
      setDrag(null);
      quietUntil.current = Date.now() + 600;
    };
    const cancel = (x: number, y: number) => {
      stop();
      say(x, y, "Selection cancelled");
    };

    const onContextMenu = (event: MouseEvent) => {
      if (dragRef.current || Date.now() < quietUntil.current || (inside(event.target) && !editable(event.target))) {
        event.preventDefault();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 2 || event.pointerType !== "mouse" || !inside(event.target) || editable(event.target)) return;
      event.preventDefault();
      const start = { x0: event.clientX, y0: event.clientY, x: event.clientX, y: event.clientY };
      dragRef.current = start;
      setDrag(start);
    };
    const onPointerMove = (event: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      // The left button pressed while the right is held arrives as a move with its bit set, not as a press.
      if (event.buttons & 1) return cancel(event.clientX, event.clientY);
      if (!(event.buttons & 2)) return stop();
      const next = { ...current, x: event.clientX, y: event.clientY };
      dragRef.current = next;
      setDrag(next);
    };
    const onMouseDown = (event: MouseEvent) => {
      if (!dragRef.current || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      cancel(event.clientX, event.clientY);
    };
    const onPointerUp = (event: PointerEvent) => {
      const current = dragRef.current;
      if (!current || event.button !== 2) return;
      const region = regionOf({ ...current, x: event.clientX, y: event.clientY });
      stop();
      if (region.width < MIN_SIZE || region.height < MIN_SIZE) return;
      const root = rootOf();
      if (!root) return;
      const where = configRef.current.context?.() ?? null;
      const fallback = where?.tab?.title || where?.page || "This page";
      const { sections, text } = readRegion(root, region, { fallbackTitle: fallback });
      const capture: AssistantCapture = {
        id: newId(),
        label: captureLabel(sections, fallback),
        page: where?.page,
        tab: where?.tab ?? null,
        sections,
        text,
        region,
        thumbnail: null,
        taken_at: new Date().toISOString(),
      };
      handlers.current.onCapture(capture);
      say(event.clientX, event.clientY, "Added to your message");
      // After the box is gone, so the picture is of the page and not of the dimming.
      window.requestAnimationFrame(() => {
        void thumbnailOf(root, region).then((thumbnail) => {
          if (thumbnail) handlers.current.onThumbnail(capture.id, thumbnail);
        });
      });
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && dragRef.current) {
        const current = dragRef.current;
        cancel(current.x, current.y);
      }
    };
    const onBlur = () => {
      if (dragRef.current) stop();
    };

    window.addEventListener("contextmenu", onContextMenu, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointermove", onPointerMove, true);
    window.addEventListener("mousedown", onMouseDown, true);
    window.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("contextmenu", onContextMenu, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("pointermove", onPointerMove, true);
      window.removeEventListener("mousedown", onMouseDown, true);
      window.removeEventListener("pointerup", onPointerUp, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [config.enabled]);

  if (typeof document === "undefined" || (!drag && !note)) return null;
  const region = drag ? regionOf(drag) : null;
  const small = region ? region.width < MIN_SIZE || region.height < MIN_SIZE : false;
  const pointer = drag ? { x: drag.x, y: drag.y } : note;
  const hint = drag ? (small ? "Drag to select an area" : "Release to add it to your message") : note?.text;
  return createPortal(
    <div aria-live="polite" className="pointer-events-none fixed inset-0 z-[9999]" data-slot="assistant-capture-layer">
      {region && !small ? (
        <div
          // White against the dimmed page, with a dark hairline so it reads over a white card too.
          className="absolute rounded-md border-2 border-white bg-white/5 shadow-[0_0_0_1px_rgba(17,12,0,0.55),0_0_0_9999px_rgba(17,12,0,0.32)]"
          data-slot="assistant-capture-box"
          style={{ left: region.x, top: region.y, width: region.width, height: region.height }}
        />
      ) : null}
      {pointer && hint ? <CaptureHint dragging={Boolean(drag)} text={hint} x={pointer.x} y={pointer.y} /> : null}
    </div>,
    document.body,
  );
}

/** By the pointer: what releasing does and how to cancel — or, after, what happened. Kept inside the window. */
function CaptureHint({ x, y, text, dragging }: { x: number; y: number; text: string; dragging: boolean }) {
  const width = 248;
  const left = Math.min(x + 16, window.innerWidth - width - 8);
  const top = Math.min(y + 18, window.innerHeight - (dragging ? 64 : 40));
  return (
    <div
      className="absolute rounded-xl bg-neutral-900/92 px-3 py-2 text-white shadow-lg backdrop-blur-sm"
      data-slot="assistant-capture-hint"
      style={{ left, top, maxWidth: width }}
    >
      <p className="font-medium text-xs leading-snug">{text}</p>
      {dragging ? <p className="mt-0.5 text-[11px] text-white/70 leading-snug">Left-click or Esc to cancel</p> : null}
    </div>
  );
}
