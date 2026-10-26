"use client";

import type { VoiceInput } from "../hooks/use-voice-input";
import { VoiceBar } from "./voice-bar";

/**
 * Under a card's field while it dictates: the same voice bar as the composer's (a waveform and the time), and, when a
 * dictation could not start or had to stop, why — in words, never a silent stop.
 */
export function FieldVoiceStatus({ voice }: { voice: VoiceInput }) {
  return (
    <>
      {voice.listening ? (
        <div data-ada-voice-bar="open" data-slot="assistant-field-voice">
          <VoiceBar levelRef={voice.levelRef} seconds={voice.seconds} state={voice.state} />
        </div>
      ) : null}
      {!voice.listening && voice.problem ? (
        <p className="px-1 text-destructive text-xs" data-slot="assistant-voice-problem" role="alert">
          {voice.problem}
        </p>
      ) : null}
    </>
  );
}
