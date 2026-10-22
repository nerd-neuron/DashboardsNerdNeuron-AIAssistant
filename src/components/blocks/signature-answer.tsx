"use client";

import { type CSSProperties, useCallback, useEffect, useId, useRef, useState } from "react";

import { prefersReducedMotion } from "../../motion";
import { nameMatches, nameStartsRight } from "../../signature";
import type { AssistantQuestion, SignatureSpec } from "../../types";
import { SIGNATURE_CSS } from "./signature-styles";

/** No further typing for this long, with the whole name written, and the scan begins (a trailing typo can still be fixed). */
export const SETTLE_MS = 400;
/** The scan's sweep. */
export const SCAN_MS = 1450;
/** The check mark draws, then the signature is sent. A person who asked for less motion gets the beat without the sweep. */
export const VERIFIED_MS = 450;
export const VERIFIED_REDUCED_MS = 600;
/** The pause after typing before a name that is not theirs is gently pointed at. */
export const HINT_MS = 1400;

type Phase = "idle" | "settling" | "scanning" | "verified" | "signing" | "signed" | "error";

export interface SignatureAnswerProps {
  question: AssistantQuestion;
  spec: SignatureSpec;
  /** What was signed, once it was (read from the saved answer, so a reload shows the receipt). */
  answer: string | null;
  /** When it was signed. */
  answeredAt?: string | null;
  /** The card was answered with "Not now" instead. */
  deferred?: boolean;
  /** The assistant is mid-turn, or the card is spent: nothing may be sent. */
  disabled?: boolean;
  /** Send the signature — the typed name. Resolves false when it did not go through, which unlocks the field. */
  onSign: (name: string) => Promise<boolean | void> | boolean | void;
  /** The quiet button: the same as the old "Not now" option. */
  onLater: (label: string) => void;
}

function whenSigned(iso: string | null | undefined): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
  } catch {
    return date.toISOString();
  }
}

function Ink({ text, animate }: { text: string; animate: boolean }) {
  return (
    <>
      {Array.from(text).map((char, index) => (
        // The index is the identity: a letter is inked once, where it is typed, and keeps its place.
        // biome-ignore lint/suspicious/noArrayIndexKey: characters have no other identity
        <span className="sig-ch" data-static={animate ? undefined : ""} key={index} style={animate ? undefined : { animation: "none" }}>
          {char}
        </span>
      ))}
    </>
  );
}

/**
 * "Sign with your name": a signing line instead of a field and a button. The expected name is a faint ghost on the
 * line; the person types it in a handwriting face, and when it is the whole of their name a soft scan sweeps across
 * the signature, a check draws itself and the signature is sent — nothing to press. Only a complete, matching name
 * ever starts any of it, and the send happens once.
 *
 * It signs through `onSign` and never decides anything itself: the backend compares the name with the account
 * holder's by the same rule (`signature.ts`) and records the signature. "Not now" is the old option, unchanged.
 */
export function SignatureAnswer({ question, spec, answer, answeredAt, deferred, disabled, onSign, onLater }: SignatureAnswerProps) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [phase, setPhase] = useState<Phase>(answer ? "signed" : "idle");
  const [focused, setFocused] = useState(false);
  const [hint, setHint] = useState(false);
  const [signedAt, setSignedAt] = useState<string | null>(answeredAt ?? null);
  // One send per name: the guard outlives the timers, which a remount (StrictMode) restarts.
  const sent = useRef(false);
  const reduced = useRef(false);

  const received = answer !== null;
  const done = received || deferred === true;
  const shown = received ? answer : typed;
  const matched = nameMatches(typed, spec.expected_name);
  const locked = done || (phase !== "idle" && phase !== "settling" && phase !== "error");

  useEffect(() => {
    reduced.current = prefersReducedMotion();
  }, []);

  // The whole name, then a moment of stillness: the scan.
  useEffect(() => {
    if (done || (phase !== "idle" && phase !== "settling")) return;
    if (!matched) {
      if (phase === "settling") setPhase("idle");
      return;
    }
    if (phase === "idle") setPhase("settling");
    const timer = setTimeout(() => setPhase(reduced.current ? "verified" : "scanning"), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [done, matched, phase, typed]);

  useEffect(() => {
    if (phase !== "scanning") return;
    const timer = setTimeout(() => setPhase("verified"), SCAN_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const send = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    setPhase("signing");
    let ok: boolean | void = false;
    try {
      ok = await onSign(typed.trim());
    } catch {
      ok = false;
    }
    if (ok === false) {
      sent.current = false;
      setPhase("error");
      return;
    }
    setSignedAt(new Date().toISOString());
    setPhase("signed");
  }, [onSign, typed]);

  // The check has drawn: sign. Held while the assistant is mid-turn (a send would be refused), and never twice.
  useEffect(() => {
    if (phase !== "verified" || disabled) return;
    const timer = setTimeout(() => void send(), reduced.current ? VERIFIED_REDUCED_MS : VERIFIED_MS);
    return () => clearTimeout(timer);
  }, [disabled, phase, send]);

  // A name that is not theirs is pointed at gently, after a pause — never in red, and never while they are mid-word.
  useEffect(() => {
    setHint(false);
    if (done || matched || typed.trim() === "" || phase !== "idle") return;
    const long = Array.from(typed.trim()).length >= Array.from(spec.expected_name.trim()).length - 1;
    if (!long && nameStartsRight(typed, spec.expected_name)) return;
    const timer = setTimeout(() => setHint(true), HINT_MS);
    return () => clearTimeout(timer);
  }, [done, matched, phase, spec.expected_name, typed]);

  const retry = () => {
    sent.current = false;
    // Edited since: the name has to be whole again before anything is scanned or sent.
    setPhase(!matched ? "idle" : reduced.current ? "verified" : "scanning");
  };

  const ghostRest = !done && nameStartsRight(typed, spec.expected_name) ? spec.expected_name.slice(typed.length) : "";
  const length = Math.max(spec.expected_name.length + 4, 14);
  const first = spec.first_name || spec.expected_name.split(" ")[0] || "";
  const state: Phase = received ? "signed" : phase;
  const later = question.options[0];

  let status = "";
  if (state === "scanning") status = "Checking your signature";
  else if (state === "verified") status = `Verified: ${spec.expected_name}`;
  else if (state === "signing") status = "Signing";
  else if (state === "signed") status = first ? `Signed. Thank you, ${first}.` : "Signed. Thank you.";
  else if (state === "error") status = "That didn’t go through. Your name is still here.";

  return (
    <div className="flex flex-col gap-2.5" data-slot="assistant-signature" data-state={state}>
      <style data-assistant-signature="">{SIGNATURE_CSS}</style>
      {spec.document || spec.detail ? (
        <div className="flex flex-col gap-0.5">
          {spec.document ? <p className="font-semibold text-[11px] text-muted-foreground uppercase tracking-widest">{spec.document}</p> : null}
          {spec.detail ? <p className="text-muted-foreground text-xs leading-snug">{spec.detail}</p> : null}
        </div>
      ) : null}
      <label className="text-balance font-medium text-foreground text-sm leading-snug" htmlFor={inputId}>
        {question.question}
      </label>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the field inside is the keyboard's way in */}
      <div
        className="sig-field"
        data-focus={focused ? "true" : undefined}
        data-ghost={done && !received ? "off" : undefined}
        data-locked={locked ? "true" : undefined}
        data-state={state}
        data-static={received ? "true" : undefined}
        data-typing={shown !== "" ? "true" : undefined}
        onClick={() => {
          if (!locked) input.current?.focus();
        }}
        style={{ "--sig-n": length } as CSSProperties}
      >
        <div className="sig-stage">
          <span aria-hidden className="sig-x">
            ✕
          </span>
          <span className="sig-line" />
          <div aria-hidden className="sig-text" data-slot="assistant-signature-ink">
            <Ink animate={!received} text={shown} />
            {ghostRest ? <span className="sig-ghost">{ghostRest}</span> : null}
            {shown === "" && !ghostRest ? <span className="sig-ghost">{spec.expected_name}</span> : null}
          </div>
          {state === "verified" || state === "signing" || state === "signed" ? (
            <svg aria-hidden className="sig-check" fill="none" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" transform="rotate(-90 12 12)" />
              <path d="M7.5 12.4l3 3 6-6.4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
            </svg>
          ) : null}
          {done ? null : (
            <input
              aria-describedby={`${inputId}-status`}
              autoCapitalize="words"
              autoComplete="off"
              autoCorrect="off"
              className="sig-input"
              enterKeyHint="done"
              id={inputId}
              inputMode="text"
              maxLength={spec.expected_name.length + 12}
              onBlur={() => setFocused(false)}
              onChange={(event) => setTyped(event.target.value.replace(/\s{2,}/g, " ").replace(/^\s+/, ""))}
              onFocus={() => setFocused(true)}
              readOnly={locked}
              ref={input}
              spellCheck={false}
              type="text"
              value={typed}
            />
          )}
        </div>
        {state === "scanning" ? (
          <div aria-hidden className="sig-band">
            <div className="sig-counter">
              <div className="sig-stage">
                <div className="sig-text">
                  <Ink animate={false} text={shown} />
                </div>
              </div>
            </div>
            {[18, 38, 55, 72, 30, 62].map((y, index) => (
              <i className="sig-spark" key={y} style={{ "--y": `${y}%`, "--k": index } as CSSProperties} />
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex min-h-5 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
        <span className="font-medium text-[11px] text-muted-foreground uppercase tracking-widest">
          {received ? "Signed" : "Sign here"}
          {state === "signed" && (received ? answeredAt : signedAt) ? <span className="ml-2 font-normal normal-case tracking-normal">{whenSigned(received ? answeredAt : signedAt)}</span> : null}
        </span>
        <span aria-live="polite" className="text-muted-foreground" data-slot="assistant-signature-status" id={`${inputId}-status`} role="status">
          {status ? (
            <span className="sig-status" key={state}>
              {status}
              {state === "scanning" || state === "signing" ? (
                <span aria-hidden className="sig-dots">
                  <span />
                  <span />
                  <span />
                </span>
              ) : null}
            </span>
          ) : null}
        </span>
      </div>
      {hint && !done ? (
        <p aria-live="polite" className="sig-status text-muted-foreground text-xs leading-snug" data-slot="assistant-signature-hint" role="status">
          This should match your name: <span className="font-medium text-foreground">{spec.expected_name}</span>
        </p>
      ) : null}
      {state === "error" ? (
        <div>
          <button
            className="cursor-pointer rounded-full border border-border px-3 py-1 font-medium text-foreground text-sm transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            data-slot="assistant-signature-retry"
            onClick={retry}
            type="button"
          >
            Try again
          </button>
        </div>
      ) : null}
      {deferred ? (
        <p className="text-muted-foreground text-xs leading-snug" data-slot="assistant-signature-deferred">
          Not signed yet. {spec.later_hint ?? "It waits for you."}
        </p>
      ) : null}
      {later && !done && (phase === "idle" || phase === "settling" || phase === "error") ? (
        <button
          className="w-fit cursor-pointer text-muted-foreground text-sm underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60"
          data-ada-item=""
          data-slot="assistant-question-option"
          disabled={disabled}
          onClick={() => onLater(later.label)}
          title={later.label}
          type="button"
        >
          {spec.later_hint || later.description || later.label}
        </button>
      ) : null}
    </div>
  );
}
