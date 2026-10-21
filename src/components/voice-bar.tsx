"use client";

import { type MutableRefObject, useEffect, useRef } from "react";

import type { LiveDictationState } from "../hooks/use-live-dictation";

const BARS = 36;

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * The strip above the composer's text box while the person dictates: a live waveform that moves with their voice
 * and the time. It has NO stop button of its own — the one Stop is the composer's microphone button, which turns
 * into a square where it stands, so stopping never moves anything. It never stops by itself: silence is a quiet
 * waveform.
 */
export function VoiceBar({
  state,
  seconds,
  levelRef,
}: {
  state: LiveDictationState;
  seconds: number;
  levelRef: MutableRefObject<number>;
}) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const history = useRef<number[]>(Array(BARS).fill(0));

  useEffect(() => {
    if (state !== "listening") return;
    let raf = 0;
    let last = 0;
    const tick = (time: number) => {
      if (time - last > 45) {
        last = time;
        history.current.push(levelRef.current);
        history.current.shift();
        history.current.forEach((level, index) => {
          const bar = bars.current[index];
          if (bar) bar.style.transform = `scaleY(${0.12 + level * 0.88})`;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state, levelRef]);

  // Leaving: the bars settle flat instead of freezing mid-wave.
  useEffect(() => {
    if (state === "listening") return;
    history.current = Array(BARS).fill(0);
    for (const bar of bars.current) if (bar) bar.style.transform = "scaleY(0.12)";
  }, [state]);

  const label = state === "connecting" ? "Getting ready…" : state === "finishing" ? "Finishing…" : "Listening";

  return (
    <div
      aria-live="polite"
      className="mb-1.5 flex h-11 items-center gap-3 rounded-xl border border-border/70 bg-secondary/50 px-3"
      data-slot="assistant-voice-bar"
      data-state={state}
    >
      <span aria-hidden className="relative flex size-2.5 shrink-0">
        <span className="ada-rec absolute inline-flex size-full rounded-full bg-red-500" />
        <span className="relative inline-flex size-2.5 rounded-full bg-red-500" />
      </span>
      <span className="w-[5.5rem] shrink-0 font-medium text-xs">{label}</span>
      <div aria-hidden className="flex h-7 min-w-0 flex-1 items-center justify-center gap-[3px]">
        {Array.from({ length: BARS }, (_, index) => (
          <span
            className="h-full w-[3px] origin-center rounded-full bg-foreground/60 transition-transform duration-75"
            key={index}
            ref={(node) => {
              bars.current[index] = node;
            }}
            style={{ transform: "scaleY(0.12)" }}
          />
        ))}
      </div>
      <span className="w-10 shrink-0 text-right font-mono text-muted-foreground text-xs tabular-nums">{clock(seconds)}</span>
    </div>
  );
}
