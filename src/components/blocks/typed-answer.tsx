"use client";

import { ChatReply, Input } from "@momentumworld/ui-react";
import type { HTMLAttributes } from "react";

import type { AssistantQuestion, QuestionInput } from "../../types";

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
};

/**
 * Persian (۰–۹) and Arabic-Indic (٠–٩) digits as 0–9. A phone whose keyboard is Persian or Arabic types a number in
 * them, and `\D` took every one for a letter: the number never enabled Send (production, 2026-10-18). Both runs start
 * on a code point ending in 0, so a digit's last hex digit is its value.
 */
export function westernDigits(value: string): string {
  return value.replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

/** The kinds whose answer is a number: sent in 0–9 whichever keyboard typed it. A name or an address goes as typed. */
const NUMBERS: ReadonlySet<QuestionInput> = new Set(["tel", "code", "zip", "number"]);

/**
 * What a typed answer sends. The field keeps what the person typed — rewriting digits under their cursor would move
 * it — and only what leaves is converted, so their bubble reads as the record will. The backend converts as well.
 */
export function typedValue(input: QuestionInput, value: string): string {
  const text = value.trim();
  return NUMBERS.has(input) ? westernDigits(text) : text;
}

/** Enough to send: a phone has seven digits, a code four; anything else, a word. The backend checks the rest. */
export function typedReady(input: QuestionInput, value: string): boolean {
  const text = westernDigits(value).trim();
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
          type={field.type}
          value={answer ?? value}
        />
        {alone && answer === null ? (
          <ChatReply className="h-11 shrink-0" disabled={!ready || locked} type="submit" variant="primary">
            Send
          </ChatReply>
        ) : null}
      </form>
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
