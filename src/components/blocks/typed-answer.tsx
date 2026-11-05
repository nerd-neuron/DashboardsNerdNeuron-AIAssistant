"use client";

import { ChatReply, Input, InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@nerdneuron/ui-react";
import { type ChangeEvent, type HTMLAttributes, useId, useRef, useState } from "react";

import { useFieldDictation } from "../../hooks/use-field-dictation";
import { isLinkedinCompany, linkedinHandle, linkedinHandleReady } from "../../linkedin";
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
  // Only the handle is typed: `linkedin.com/in/` is drawn in front of it. The URL keyboard has `-`, `.` and `/` at hand.
  linkedin: { type: "text", inputMode: "url", autoComplete: "off", placeholder: "your-name" },
};

/** What the LinkedIn field keeps of whatever was typed or pasted: the handle when there is one, else the text as it is. */
export function linkedinFieldValue(text: string): string {
  const { handle } = linkedinHandle(text);
  return handle ?? text;
}

/** Enough to send: a phone has seven digits, a code four; anything else, a word. The backend checks the rest. */
export function typedReady(input: QuestionInput, value: string): boolean {
  const text = value.trim();
  const digits = text.replace(/\D/g, "").length;
  if (input === "tel") return digits >= 7;
  if (input === "code") return digits >= 4;
  if (input === "email") return /\S+@\S+\.\S+/.test(text);
  if (input === "number") return /^-?\d+(\.\d+)?$/.test(text.replace(/,/g, ""));
  if (input === "url") return /\S+\.\S+/.test(text);
  if (input === "linkedin") return linkedinHandleReady(text);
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
  const linkedin = question.input === "linkedin";
  const hintId = useId();
  // A LinkedIn link that is not a profile is said once it was pasted or the field was left — not while a link is
  // being typed out letter by letter ("linkedin.com" on its way to "linkedin.com/in/…").
  const [checked, setChecked] = useState(false);
  const pasting = useRef(false);
  const notProfile = linkedin && answer === null && checked && linkedinHandle(value).notProfile;
  const hint = notProfile
    ? isLinkedinCompany(value)
      ? "That’s a company page — paste your own profile link"
      : "That’s not a profile link — paste your own profile link"
    : null;
  const wholeLink = linkedin && answer === null && /[/:]/.test(value);
  const change = (text: string) => {
    if (!linkedin) return onChange(text);
    // A pasted link becomes its handle at once; so does one typed out, as soon as it reaches "/in/<letter>".
    onChange(linkedinFieldValue(text));
    setChecked(pasting.current);
    pasting.current = false;
  };
  const common = {
    "aria-describedby": hint ? hintId : undefined,
    "aria-invalid": hint ? true : undefined,
    "aria-label": question.question,
    autoComplete: field.autoComplete,
    disabled: locked,
    enterKeyHint: alone ? ("send" as const) : ("next" as const),
    inputMode: field.inputMode,
    onChange: (event: ChangeEvent<HTMLInputElement>) => change(event.target.value),
    placeholder: question.other_placeholder || field.placeholder,
    readOnly: answer !== null,
    ref: inputRef,
    type: field.type,
    value: answer ?? value,
  };
  return (
    <div className="flex flex-col gap-2.5" data-input={question.input} data-slot="assistant-question-typed">
      <form
        className="flex items-center gap-2"
        data-ada-item=""
        // Our own check (`typedReady`) decides when Send is ready: the browser's own would refuse "acme.com" in a url
        // field ("Please enter a URL") while the placeholder asks for exactly that (2026-11-05).
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (alone && ready && !locked) onSend();
        }}
      >
        {linkedin ? (
          <InputGroup
            // The handle continues the address: "linkedin.com/in/" in grey, then what they typed, with no gap between.
            className={`min-w-0 flex-1 rounded-xl text-base [&_[data-slot=input]]:h-[42px] [&_[data-slot=input]]:leading-[42px] ${
              wholeLink ? "" : "[&_[data-slot=input]]:ps-0!"
            }`}
            data-slot="assistant-linkedin-field"
          >
            {/* A whole link left in the field (one that is not a profile) reads as itself, not as "linkedin.com/in/https://…". */}
            {wholeLink ? null : (
              <InputGroupAddon aria-hidden>
                <InputGroupText className="select-none whitespace-nowrap text-muted-foreground">linkedin.com/in/</InputGroupText>
              </InputGroupAddon>
            )}
            <InputGroupInput
              {...common}
              autoCapitalize="none"
              autoCorrect="off"
              onBlur={() => {
                if (!value) return;
                onChange(linkedinFieldValue(value));
                setChecked(true);
              }}
              onPaste={() => {
                pasting.current = true;
              }}
              spellCheck={false}
            />
          </InputGroup>
        ) : (
          <Input
            {...common}
            // The height goes on the field itself, not the kit's box around it: on the box it left the text at the
            // top of a tall empty frame (2026-10-15). 42px + the border is the Send button's 44. 16px text: a smaller
            // field makes a phone zoom the page when it takes focus.
            className="min-w-0 flex-1 rounded-xl text-base [&>[data-slot=input]]:h-[42px] [&>[data-slot=input]]:leading-[42px]"
          />
        )}
        {speakable && voice.supported ? (
          <VoiceButton disabled={locked} label="Dictate your answer" listening={voice.listening} onClick={voice.toggle} />
        ) : null}
        {alone && answer === null ? (
          <ChatReply className="h-11 shrink-0" disabled={!ready || locked} type="submit" variant="primary">
            Send
          </ChatReply>
        ) : null}
      </form>
      {hint ? (
        <p className="px-1 text-destructive-foreground text-xs" data-slot="assistant-linkedin-hint" id={hintId} role="alert">
          {hint}
        </p>
      ) : null}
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
