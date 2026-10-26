"use client";

import { type RefObject, useCallback, useEffect, useRef } from "react";

import { spliceHeard } from "../voice";
import { type VoiceInput, useVoiceInput } from "./use-voice-input";

type TextField = HTMLInputElement | HTMLTextAreaElement;

/** Where the caret (or the selection) is in the field; its end when the field cannot say (an email field cannot). */
function caretOf(field: TextField | null, value: string): [number, number] {
  try {
    const start = field?.selectionStart;
    const end = field?.selectionEnd;
    if (typeof start === "number" && typeof end === "number" && start <= value.length && end <= value.length) return [start, end];
  } catch {
    // a field type without a selection
  }
  return [value.length, value.length];
}

export interface FieldDictation extends VoiceInput {
  /** The microphone button's press: start, or stop. */
  toggle: () => void;
}

/**
 * Dictation into a field inside a card — the text area, a typed answer, the "add your own" field. The words go INTO
 * the field, where its caret was (or replacing what was selected), as they are heard; nothing is sent. The person
 * reads, edits, and sends with the card's own button.
 *
 * Typing while it listens is kept: from then on the new words are added after what is there. When the field locks
 * (the card was sent, or the assistant is busy) dictation stops, and nothing it still hears is written.
 */
export function useFieldDictation({
  value,
  onChange,
  field,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  field: RefObject<TextField | null>;
  disabled?: boolean;
}): FieldDictation {
  const valueNow = useRef(value);
  valueNow.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // The field's text either side of the caret when dictation started, and what it last wrote.
  const anchor = useRef<{ before: string; after: string } | null>(null);
  const written = useRef<string | null>(null);
  const said = useRef("");
  const muted = useRef(false);

  const put = useCallback((heard: string) => {
    const around = anchor.current;
    if (!around || muted.current) return;
    const previous = said.current;
    said.current = heard;
    let next = spliceHeard(around.before, heard, around.after);
    if (written.current !== null && valueNow.current !== written.current) {
      // They typed since: their text stays as it is, and only the newly heard words are added after it.
      const added = heard.startsWith(previous) ? heard.slice(previous.length) : ` ${heard}`;
      next = `${valueNow.current}${added}`;
    }
    if (next === valueNow.current) return;
    written.current = next;
    valueNow.current = next;
    onChangeRef.current(next);
  }, []);

  const voice = useVoiceInput(put);

  const begin = () => {
    if (disabled) return;
    const text = valueNow.current;
    const [start, end] = caretOf(field.current, text);
    anchor.current = { before: text.slice(0, start), after: text.slice(end) };
    written.current = text;
    said.current = "";
    muted.current = false;
    voice.start();
  };

  const { listening, stop } = voice;
  // Gone with its field: nothing heard afterwards is written anywhere.
  useEffect(
    () => () => {
      muted.current = true;
    },
    [],
  );
  useEffect(() => {
    if (!disabled) return;
    muted.current = true;
    if (listening) stop();
  }, [disabled, listening, stop]);

  return { ...voice, toggle: () => (voice.listening ? voice.stop() : begin()) };
}
