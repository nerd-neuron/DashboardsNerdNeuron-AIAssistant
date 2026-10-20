"use client";

import { Button } from "@momentumworld/ui-react";
import { SquareIcon } from "lucide-react";
import { type MutableRefObject, useEffect, useRef } from "react";

import type { LiveDictationState } from "../hooks/use-live-dictation";

const BARS = 36;

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * The strip that replaces the composer's toolbar while the person dictates: a live waveform that moves with
 * their voice, the time, and a Stop button. It never stops on its own — silence is just a quiet waveform.
 */
export function VoiceBar({
  state,
  seconds,
  levelRef,
  onStop,
}: {
  state: LiveDictationState;
  seconds: number;
  levelRef: MutableRefObject<number>;
  onStop: () => void;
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

  const label = state === "connecting" ? "Getting ready…" : state === "finishing" ? "Finishing…" : "Listening";

  return (
    <div
      aria-live="polite"
      className="mb-2 flex items-center gap-3 rounded-2xl border border-border bg-secondary/60 px-3 py-2 shadow-sm backdrop-blur"
      data-slot="assistant-voice-bar"
      data-state={state}
    >
      <span className="relative flex size-2.5 shrink-0" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-60" />
        <span className="relative inline-flex size-2.5 rounded-full bg-red-500" />
      </span>
      <span className="w-[4.5rem] shrink-0 font-medium text-xs">{label}</span>
      <div className="flex h-8 min-w-0 flex-1 items-center justify-center gap-[3px]" aria-hidden>
        {Array.from({ length: BARS }, (_, index) => (
          <span
            className="h-full w-[3px] origin-center rounded-full bg-foreground/70 transition-transform duration-75"
            key={index}
            ref={(node) => {
              bars.current[index] = node;
            }}
            style={{ transform: "scaleY(0.12)" }}
          />
        ))}
      </div>
      <span className="w-10 shrink-0 text-right font-mono text-muted-foreground text-xs tabular-nums">{clock(seconds)}</span>
      <Button
        aria-label="Stop dictation"
        className="shrink-0 rounded-full"
        disabled={state === "finishing"}
        onClick={onStop}
        size="sm"
        type="button"
      >
        <SquareIcon className="fill-current" />
        Stop
      </Button>
    </div>
  );
}
