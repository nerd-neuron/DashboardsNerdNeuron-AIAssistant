"use client";

import { ChatReply } from "@momentumworld/ui-react";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";

import { useFieldDictation } from "../../hooks/use-field-dictation";
import { useRotatingExample } from "../../hooks/use-rotating-example";
import { FieldVoiceStatus } from "../field-voice-status";
import { VoiceButton } from "../voice-button";
import { prefersReducedMotion } from "../../motion";
import { nearLimit, textAreaReady, textAreaSettings } from "../../text-area";
import type { AssistantQuestion, TextAreaSpec } from "../../types";
import { TEXT_AREA_CSS } from "./text-area-styles";

export interface TextAreaCardProps {
  question: AssistantQuestion;
  spec: TextAreaSpec;
  /** What is typed (the card owns it, so a card of several questions can send them together). */
  value: string;
  onChange: (value: string) => void;
  /** The card's only question: the field has its own button, and Cmd/Ctrl+Enter sends. Otherwise the card's Continue does. */
  alone: boolean;
  /** Send the trimmed text. With an optional field left empty, `""`. */
  onSend: (text: string) => void;
  /** The quiet link. */
  onSkip: (label: string) => void;
  /** What was answered, once it was: the card collapses to it and nothing can be changed or runs. */
  answer: string | null;
  /** The card was answered with the skip link (or, for an optional field, left empty). */
  skipped?: boolean;
  /** Nothing may be sent: the assistant is mid-turn, or the answer is on its way. */
  locked: boolean;
}

/** The card is read-only motion too: the reduced-motion choice is read once per mount, the way the rest of the pane does. */
function useReduced(): boolean {
  const [reduced, setReduced] = useState(() => prefersReducedMotion());
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query?.addEventListener) return;
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * A longer answer typed into a real field — two lines, growing to three, then scrolling — with a different example
 * in it every few seconds: the current one blurs and settles down as the next comes from above. The examples are an
 * overlay, not the native placeholder (which cannot move); the field's own `placeholder` is the first example, drawn
 * transparent, for assistive technology.
 *
 * The overlay is there only while the field is empty — typing hides it at once and clearing brings it back — and the
 * rotation ticks only while it is, the tab is visible and the card is open. The field is as tall as its tallest
 * example needs (up to the row cap), so changing examples never moves anything.
 *
 * Enter is a new line; Cmd/Ctrl+Enter sends. Sending is the parent's, through `onSend`.
 */
export function TextAreaCard({ question, spec, value, onChange, alone, onSend, onSkip, answer, skipped, locked }: TextAreaCardProps) {
  const id = useId();
  const settings = textAreaSettings(spec);
  const reduced = useReduced();
  const answered = answer !== null || Boolean(skipped);
  const empty = value === "";
  const [everTyped, setEverTyped] = useState(false);
  const rotation = useRotatingExample(settings.examples.length, settings.rotateMs, !answered && !locked && empty);

  useEffect(() => {
    if (!empty) setEverTyped(true);
  }, [empty]);

  // Dictation into this field: the words go in at the caret, never sent; the person reads, edits, then Continues.
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const voice = useFieldDictation({
    value,
    onChange: (next) => onChange(next.slice(0, settings.maxChars)),
    field: fieldRef,
    disabled: answered || locked,
  });

  if (answered) {
    return (
      <div className="flex flex-col gap-2" data-slot="assistant-textarea" data-state="answered">
        <style data-assistant-textarea="">{TEXT_AREA_CSS}</style>
        <p className="text-balance font-medium text-foreground text-sm leading-snug">{question.question}</p>
        {answer ? (
          <div className="ta-answer" data-slot="assistant-textarea-answer">
            {answer}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">{skipped ? (settings.skipLabel ?? "Skipped") : ""}</p>
        )}
      </div>
    );
  }

  const ready = textAreaReady(value, settings.required);
  const send = () => {
    if (!alone || locked || !ready) return;
    onSend(value.trim());
  };
  const examples = settings.examples;
  const showOverlay = empty && examples.length > 0;
  const enter = rotation.count > 0 || everTyped;

  return (
    <div
      className="flex min-w-0 flex-col gap-2"
      data-reduced={reduced ? "true" : undefined}
      data-slot="assistant-textarea"
      data-state={locked ? "sending" : "open"}
      style={{ "--ta-min": settings.minRows, "--ta-max": settings.maxRows } as CSSProperties}
    >
      <style data-assistant-textarea="">{TEXT_AREA_CSS}</style>
      <label className="text-balance font-medium text-foreground text-sm leading-snug" htmlFor={`${id}-field`}>
        {question.question}
      </label>
      <span className="ta-frame" data-locked={locked ? "true" : undefined}>
        <span className="ta-stack block">
          <span aria-hidden className="ta-mirrors" data-slot="assistant-textarea-sizer">
            <div className="ta-text">{`${value}​`}</div>
            {examples.map((example) => (
              <div className="ta-text" key={example}>
                {example}
              </div>
            ))}
          </span>
          <textarea
            aria-describedby={settings.required ? undefined : `${id}-optional`}
            autoComplete="off"
            className="ta-input"
            data-slot="assistant-textarea-field"
            enterKeyHint="enter"
            id={`${id}-field`}
            maxLength={settings.maxChars}
            onChange={(event) => onChange(event.target.value.slice(0, settings.maxChars))}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send();
              }
            }}
            placeholder={examples[0] ?? "Your answer…"}
            readOnly={locked}
            ref={fieldRef}
            rows={settings.minRows}
            value={value}
          />
          {showOverlay ? (
            <span aria-hidden className="ta-overlay" data-slot="assistant-textarea-examples">
              {rotation.leaving !== null && examples[rotation.leaving] !== undefined ? (
                <span className="ta-layer" data-phase="out" key={`out-${rotation.count}`}>
                  <span>{examples[rotation.leaving]}</span>
                </span>
              ) : null}
              <span className="ta-layer" data-index={rotation.index} data-phase={enter ? "in" : "rest"} key={`in-${rotation.count}-${everTyped}`}>
                <span>{examples[rotation.index]}</span>
              </span>
            </span>
          ) : null}
        </span>
      </span>
      {!settings.required ? (
        <span className="sr-only" id={`${id}-optional`}>
          Optional
        </span>
      ) : null}
      <FieldVoiceStatus voice={voice} />
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2" data-ada-item="">
        <div className="flex min-w-0 items-center gap-3 text-muted-foreground text-xs">
          {voice.supported ? (
            <VoiceButton disabled={locked} label="Dictate your answer" listening={voice.listening} onClick={voice.toggle} />
          ) : null}
          {nearLimit(value.length, settings.maxChars) ? (
            <span aria-live="polite" className={value.length >= settings.maxChars ? "text-destructive" : ""} data-slot="assistant-textarea-count" role="status">
              {value.length} / {settings.maxChars}
            </span>
          ) : null}
          {alone && ready && !empty ? <span className="ta-kbd">Ctrl or ⌘ + Enter to send</span> : null}
        </div>
        <div className="flex items-center gap-4">
          {settings.skipLabel ? (
            <button
              className="cursor-pointer text-muted-foreground text-sm underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:pointer-events-none disabled:opacity-60"
              data-slot="assistant-question-option"
              disabled={locked}
              onClick={() => onSkip(settings.skipLabel as string)}
              type="button"
            >
              {settings.skipLabel}
            </button>
          ) : null}
          {alone ? (
            <ChatReply className="h-11 shrink-0" disabled={!ready || locked} onClick={send} type="button" variant="primary">
              {settings.submitLabel}
            </ChatReply>
          ) : null}
        </div>
      </div>
    </div>
  );
}
