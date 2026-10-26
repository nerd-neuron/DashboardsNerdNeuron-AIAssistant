"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { DICTATION_LIMIT, MAX_DICTATION_SECONDS, MIC_DENIED, MIC_LOST, VOICE_DROPPED, VOICE_KEEPS_STOPPING } from "../voice";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
}

type RecognitionCtor = new () => SpeechRecognitionLike;

/** A session that ends sooner than this after it started counts as a failed restart, not a pause. */
export const QUICK_END_MS = 1500;
/** That many failed restarts in a row and it stops, saying why. */
export const MAX_QUICK_ENDS = 4;

function recognitionClass(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

function join(a: string, b: string): string {
  const left = a.trim();
  const right = b.trim();
  return left && right ? `${left} ${right}` : left || right;
}

/**
 * Dictation through the browser's own speech recognition, when it has one (the fallback when live voice cannot start):
 * the words land in the field as they are heard, for the person to read before sending. Nothing is recorded or
 * uploaded by this library.
 *
 * It listens until the person stops it. The browser ends a recognition session on its own — after the first pause
 * when `continuous` is off (that was the "stops after two seconds" bug), and after a silence or about a minute even
 * when it is on — so every session that ends while the person still wants to talk is restarted at once, and the words
 * of the sessions before are kept. A silence is never a reason to stop. It stops by itself only at the cap
 * (`MAX_DICTATION_SECONDS`), when the microphone is refused, or when restarting keeps failing (another app holding the
 * microphone) — and then `stopReason` says why.
 */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const [stopReason, setStopReason] = useState<string | null>(null);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const wanted = useRef(false);
  // The words of the sessions that already ended, and of the one running now.
  const committed = useRef("");
  const session = useRef("");
  const sessionStarted = useRef(0);
  const quickEnds = useRef(0);
  // Why the last session ended badly, if the browser said: the reason given when restarting gives up.
  const problem = useRef<string | null>(null);
  const fatal = useRef<string | null>(null);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restart = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setSupported(recognitionClass() !== null), []);

  const emit = useCallback(() => onTextRef.current(join(committed.current, session.current)), []);

  const clearTimers = useCallback(() => {
    if (limit.current) clearTimeout(limit.current);
    if (restart.current) clearTimeout(restart.current);
    limit.current = null;
    restart.current = null;
  }, []);

  const finish = useCallback(
    (reason: string | null) => {
      wanted.current = false;
      clearTimers();
      try {
        recognition.current?.stop();
      } catch {
        // already ended
      }
      setListening(false);
      setStopReason(reason);
    },
    [clearTimers],
  );

  const open = useCallback(() => {
    const Recognition = recognitionClass();
    if (!Recognition || !wanted.current) return;
    const instance = new Recognition();
    instance.lang = typeof navigator !== "undefined" ? navigator.language : "en-US";
    instance.interimResults = true;
    instance.continuous = true;
    instance.onresult = (event) => {
      if (recognition.current !== instance) return;
      session.current = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? "")
        .join("");
      emit();
    };
    instance.onerror = (event) => {
      if (recognition.current !== instance) return;
      const code = event?.error;
      // "no-speech" is a silence and "aborted" is our own stop: neither is a problem, the session just ends.
      if (code === "not-allowed" || code === "service-not-allowed") fatal.current = MIC_DENIED;
      else if (code === "audio-capture") problem.current = MIC_LOST;
      else if (code === "network") problem.current = VOICE_DROPPED;
    };
    instance.onend = () => {
      if (recognition.current !== instance) return;
      // What this session heard is kept, whatever happens next.
      committed.current = join(committed.current, session.current);
      session.current = "";
      if (!wanted.current) return;
      if (fatal.current) {
        finish(fatal.current);
        return;
      }
      if (Date.now() - sessionStarted.current < QUICK_END_MS) quickEnds.current += 1;
      else {
        quickEnds.current = 0;
        problem.current = null;
      }
      if (quickEnds.current >= MAX_QUICK_ENDS) {
        finish(problem.current ?? VOICE_KEEPS_STOPPING);
        return;
      }
      // A pause ended it: straight back. A session that died at once: a short, growing wait first.
      restart.current = setTimeout(open, quickEnds.current ? 250 * quickEnds.current : 0);
    };
    recognition.current = instance;
    sessionStarted.current = Date.now();
    try {
      instance.start();
    } catch {
      finish(VOICE_KEEPS_STOPPING);
    }
  }, [emit, finish]);

  const stop = useCallback(() => finish(null), [finish]);

  const start = useCallback(() => {
    if (!recognitionClass()) return;
    clearTimers();
    committed.current = "";
    session.current = "";
    quickEnds.current = 0;
    problem.current = null;
    fatal.current = null;
    wanted.current = true;
    setStopReason(null);
    setListening(true);
    limit.current = setTimeout(() => finish(DICTATION_LIMIT), MAX_DICTATION_SECONDS * 1000);
    open();
  }, [clearTimers, finish, open]);

  useEffect(
    () => () => {
      wanted.current = false;
      clearTimers();
      try {
        recognition.current?.stop();
      } catch {
        // already ended
      }
    },
    [clearTimers],
  );

  return { supported, listening, start, stop, stopReason };
}
