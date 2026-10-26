"use client";

import { type MutableRefObject, useCallback, useEffect, useRef, useState } from "react";

import { useOptionalAssistant } from "../context";
import { MIC_DENIED, claimVoice, releaseVoice } from "../voice";
import { useDictation } from "./use-dictation";
import { type LiveDictationState, useLiveDictation } from "./use-live-dictation";

export interface VoiceInput {
  /** Dictation can be offered here: the host allows it and the browser can do one of the two kinds. */
  supported: boolean;
  /** On from the press until it is stopped: while getting ready and while listening. */
  listening: boolean;
  state: LiveDictationState;
  /** Live voice (the waveform has a real level to draw), not the browser's own recognition. */
  live: boolean;
  levelRef: MutableRefObject<number>;
  seconds: number;
  start: () => void;
  stop: () => void;
  /** Why the last dictation could not start or had to stop, in words for the person; null when nothing went wrong. */
  problem: string | null;
}

/**
 * The one dictation every text field in the pane uses — the composer and every field inside a card. Live voice where
 * the backend offers it; the browser's own recognition when live voice cannot start (switched to once, on the same
 * press, so the person's tap is not lost). Only one is ever open: starting one stops any other in the pane.
 *
 * `onText` receives everything heard in this dictation so far, each time it grows — where it goes is the caller's.
 */
export function useVoiceInput(onText: (text: string) => void): VoiceInput {
  const assistant = useOptionalAssistant();
  const allowed = assistant?.config.dictation !== false;
  const browser = useDictation(onText);
  const live = useLiveDictation(assistant?.api ?? null, onText);
  const [liveFailed, setLiveFailed] = useState(false);
  const useLive = live.supported && !liveFailed;

  // Live voice could not start (no voice for this agent, a refused session, a socket that would not open): fall back to
  // the browser's recognition, once, for this very press. A refused microphone is not a reason — the browser's would
  // be refused too. This runs when the error appears, never on a re-render (it used to re-run on every render, which
  // restarted the browser's recognition over and over).
  const browserRef = useRef(browser);
  browserRef.current = browser;
  useEffect(() => {
    if (!live.error || live.error === MIC_DENIED) return;
    setLiveFailed(true);
    if (browserRef.current.supported) browserRef.current.start();
  }, [live.error]);

  const liveRef = useRef(live);
  liveRef.current = live;
  const useLiveRef = useRef(useLive);
  useLiveRef.current = useLive;

  // Stable, so the pane-wide "one microphone" rule can tell this dictation from another.
  const stop = useCallback(() => {
    releaseVoice(stop);
    if (useLiveRef.current) liveRef.current.stop();
    else browserRef.current.stop();
  }, []);

  const start = useCallback(() => {
    claimVoice(stop);
    if (useLiveRef.current) void liveRef.current.start();
    else browserRef.current.start();
  }, [stop]);

  const state: LiveDictationState = useLive ? live.state : browser.listening ? "listening" : "idle";

  // The browser's recognition has no clock of its own: the bar's time is kept here.
  const [browserSeconds, setBrowserSeconds] = useState(0);
  const browserOn = !useLive && browser.listening;
  useEffect(() => {
    setBrowserSeconds(0);
    if (!browserOn) return;
    const started = Date.now();
    const tick = setInterval(() => setBrowserSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(tick);
  }, [browserOn]);

  // Let go of the pane's microphone when this one stops by itself, and when it unmounts.
  useEffect(() => {
    if (state === "idle") releaseVoice(stop);
  }, [state, stop]);
  useEffect(() => () => releaseVoice(stop), [stop]);

  return {
    supported: allowed && (useLive || browser.supported),
    listening: state !== "idle",
    state,
    live: useLive,
    levelRef: live.levelRef,
    seconds: useLive ? live.seconds : browserSeconds,
    start,
    stop,
    // A refused microphone, or a stop that was not asked for; or live voice failing where there is nothing to fall back on.
    problem:
      (live.error === MIC_DENIED || (live.error && !browser.supported) ? live.error : null) ??
      live.stopReason ??
      browser.stopReason ??
      null,
  };
}
