"use client";

import { ChatReply, Input } from "@momentumworld/ui-react";
import { type HTMLAttributes, useRef } from "react";

import { useFieldDictation } from "../../hooks/use-field-dictation";
import type { AssistantQuestion, QuestionInput } from "../../types";
import { FieldVoiceStatus } from "../field-voice-status";
import { VoiceButton } from "../voice-button";

/**
 * The typed answers that take dictation: words. A phone number, a code, a zip, an email, a number or a link is typed —
 * spoken, they come back as "four oh eight" and "at company dot com". A signature is never dictated: the signing line
 * signs by itself once the name is whole, and a signature must be the person's own act.
 */
export const SPEAKABLE: ReadonlySet<QuestionInput> = new Set<QuestionInput>(["text", "text_area"]);

/** What each kind of typed answer asks of the field: the keyboard a phone opens, what autofill offers, the hint. */
const FIELDS: Record<
  QuestionInput,
  { type: string; inputMode: HTMLAttributes<HTMLInputElement>["inputMode"]; autoComplete: string; placeholder: string }
> = {
  tel: { type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "+1 408 555 0100" },
  code: { type: "text", inputMode: "numeric", autoComplete: "one-time-code", placeholder: "123456" },
  zip: { type: "text", inputMode: "numeric", autoComplete: "postal-code", placeholder: "94107" },
  email: { type: "email", inputMode: "email", autoComplete: "email", placeholder: "you@company.com" },
  text: { type: "text", inputMode: "text", autoComplete: "off", placeholder: "Your answer…" },
  number: { type: "text", inputMode: "decimal", autoComplete: "off", placeholder: "12" },
  url: { type: "url", inputMode: "url", autoComplete: "url", placeholder: "linkedin.com/in/you" },
  // Drawn as the signing line when the question carries its `signature`; this is the plain field a card without it gets.
  signature: { type: "text", inputMode: "text", autoComplete: "name", placeholder: "Your full name" },
  // Drawn as the multi-line card when the question carries its `text_area`; this is the plain field a card without it gets.
  text_area: { type: "text", inputMode: "text", autoComplete: "off", placeholder: "Your answer…" },
};

/** Enough to send: a phone has seven digits, a code four; anything else, a word. The backend checks the rest. */
export function typedReady(input: QuestionInput, value: string): boolean {
  const text = value.trim();
  const digits = text.replace(/\D/g, "").length;
  if (input === "tel") return digits >= 7;
  if (input === "code") return digits >= 4;
  if (input === "email") return /\S+@\S+\.\S+/.test(text);
  if (input === "number") return /^-?\d+(\.\d+)?$/.test(text.replace(/,/g, ""));
  if (input === "url") return /\S+\.\S+/.test(text);
  return text.length > 0;
}

export interface TypedAnswerProps {
  question: AssistantQuestion & { input: QuestionInput };
  value: string;
  onChange: (value: string) => void;
  /** The card's only question: the field has its own Send, and Enter sends. Otherwise the card's Continue does. */
  alone: boolean;
  onSend: () => void;
  /** The card's other way out ("Skip for now", "Text me a new code"), drawn as quiet links under the field. */
  onPick: (label: string) => void;
  picked: string[];
  /** What was answered, once it was: the field shows it and nothing can be changed. */
  answer: string | null;
  locked: boolean;
}

/**
 * A question whose answer is typed — a phone number, a texted code, a zip code. The field is there when the card
 * opens, with the keyboard that answer needs, and Send beside it; the card's options ("Skip for now") sit under it
 * as small links. A dashed "+ Type your number" chip after a full-width "Skip for now" row read as a list of
 * choices, and people skipped (2026-10-15).
 */
export function TypedAnswer({ question, value, onChange, alone, onSend, onPick, picked, answer, locked }: TypedAnswerProps) {
  const field = FIELDS[question.input] ?? FIELDS.text;
  const ready = typedReady(question.input, value);
  const inputRef = useRef<HTMLInputElement>(null);
  // Words, not codes: a name, a city, a sentence can be dictated; a phone number, a code or an address is typed.
  const speakable = SPEAKABLE.has(question.input) && answer === null;
  const voice = useFieldDictation({ value, onChange, field: inputRef, disabled: locked || answer !== null });
  return (
    <div className="flex flex-col gap-2.5" data-input={question.input} data-slot="assistant-question-typed">
      <form
        className="flex items-center gap-2"
        data-ada-item=""
        onSubmit={(event) => {
          event.preventDefault();
          if (alone && ready && !locked) onSend();
        }}
      >
        <Input
          aria-label={question.question}
          autoComplete={field.autoComplete}
          // The height goes on the field itself, not the kit's box around it: on the box it left the text at the
          // top of a tall empty frame (2026-10-15). 42px + the border is the Send button's 44. 16px text: a smaller
          // field makes a phone zoom the page when it takes focus.
          className="min-w-0 flex-1 rounded-xl text-base [&>[data-slot=input]]:h-[42px] [&>[data-slot=input]]:leading-[42px]"
          disabled={locked}
          enterKeyHint={alone ? "send" : "next"}
          inputMode={field.inputMode}
          onChange={(event) => onChange(event.target.value)}
          placeholder={question.other_placeholder || field.placeholder}
          readOnly={answer !== null}
          ref={inputRef}
          type={field.type}
          value={answer ?? value}
        />
        {speakable && voice.supported ? (
          <VoiceButton disabled={locked} label="Dictate your answer" listening={voice.listening} onClick={voice.toggle} />
        ) : null}
        {alone && answer === null ? (
          <ChatReply className="h-11 shrink-0" disabled={!ready || locked} type="submit" variant="primary">
            Send
          </ChatReply>
        ) : null}
      </form>
      {speakable ? <FieldVoiceStatus voice={voice} /> : null}
      {question.options.length ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1" data-ada-item="">
          {question.options.map((option) => {
            const on = picked.includes(option.label);
            return (
              <button
                aria-pressed={on}
                className={`cursor-pointer text-sm underline-offset-4 transition-colors hover:underline disabled:pointer-events-none disabled:opacity-60 ${
                  on ? "font-medium text-foreground underline" : "text-muted-foreground hover:text-foreground"
                }`}
                data-selected={on ? "" : undefined}
                data-slot="assistant-question-option"
                disabled={locked}
                key={option.label}
                onClick={() => onPick(option.label)}
                title={option.description || undefined}
                type="button"
              >
                {option.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
