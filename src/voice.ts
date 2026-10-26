/**
 * What every dictation in the pane shares: the cap, the words it says when it has to stop, where the heard words go in a
 * field, and the rule that only one microphone is open at a time.
 */

/** The longest one dictation runs. It never stops for silence; this is the only clock on it. */
export const MAX_DICTATION_SECONDS = 300;

export const MIC_DENIED = "Allow the microphone to dictate.";
export const MIC_LOST = "The microphone was taken by another app (a call?). What you said is kept — press the mic to go on.";
export const VOICE_DROPPED = "Voice lost its connection. What you said is kept — press the mic to go on.";
export const VOICE_KEEPS_STOPPING = "Dictation keeps stopping on this browser. What you said is kept — press the mic to try again.";
export const DICTATION_LIMIT = `Dictation stops after ${Math.round(MAX_DICTATION_SECONDS / 60)} minutes. What you said is kept — press the mic to go on.`;

/**
 * The field's text with the heard words put where the caret was: one space between them and the text on either side,
 * never two, and nothing added when there is nothing heard.
 */
export function spliceHeard(before: string, heard: string, after: string): string {
  if (!heard) return `${before}${after}`;
  const left = before && !/\s$/.test(before) ? " " : "";
  const right = after && !/^\s/.test(after) ? " " : "";
  return `${before}${left}${heard}${right}${after}`;
}

// One microphone at a time: starting a dictation in a card stops the composer's, and the other way round.
let active: (() => void) | null = null;

/** Take the microphone: whoever had it is stopped first. */
export function claimVoice(stop: () => void): void {
  if (active && active !== stop) {
    const previous = active;
    active = null;
    previous();
  }
  active = stop;
}

/** Give it back, if it is still ours. */
export function releaseVoice(stop: () => void): void {
  if (active === stop) active = null;
}
