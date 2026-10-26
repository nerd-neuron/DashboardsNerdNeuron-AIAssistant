"use client";

import { Input } from "@momentumworld/ui-react";
import { type ComponentProps, useRef } from "react";

import { useFieldDictation } from "../../hooks/use-field-dictation";
import { FieldVoiceStatus } from "../field-voice-status";
import { VoiceButton } from "../voice-button";

/**
 * The "add your own" field of an option card, with its microphone beside it: dictated words go into the field (at the
 * caret), never sent — Enter or Continue does that, as with typing. It is mounted only while it is open, so closing it
 * (Escape, Enter) also ends its dictation.
 */
export function OwnAnswerField({
  value,
  onChange,
  wide,
  disabled = false,
  inputProps,
}: {
  value: string;
  onChange: (value: string) => void;
  /** A full-width row (described options) rather than a chip-sized field. */
  wide: boolean;
  disabled?: boolean;
  inputProps: Omit<ComponentProps<typeof Input>, "value" | "onChange" | "ref">;
}) {
  const field = useRef<HTMLInputElement>(null);
  const voice = useFieldDictation({ value, onChange, field, disabled });
  return (
    <div className={wide ? "flex w-full flex-col gap-1.5" : "flex flex-col gap-1.5"} data-slot="assistant-own-answer">
      <div className={wide ? "flex w-full items-center gap-1.5" : "flex items-center gap-1.5"}>
        <Input {...inputProps} onChange={(event) => onChange(event.target.value)} ref={field} value={value} />
        {voice.supported ? (
          <VoiceButton disabled={disabled} label="Dictate your answer" listening={voice.listening} onClick={voice.toggle} />
        ) : null}
      </div>
      <FieldVoiceStatus voice={voice} />
    </div>
  );
}
