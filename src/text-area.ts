import type { TextAreaSpec } from "./types";

/** What the card actually uses of a `text_area` payload: every field present and inside its bounds, whatever the backend sent. */
export interface TextAreaSettings {
  examples: string[];
  minRows: number;
  maxRows: number;
  rotateMs: number;
  maxChars: number;
  submitLabel: string;
  skipLabel: string | null;
  required: boolean;
  /** The pre-filled answer the field opens with ("" for none), never longer than `maxChars`. */
  value: string;
}

export const TEXT_AREA_DEFAULTS = { minRows: 2, maxRows: 3, rotateMs: 2500, maxChars: 600, submitLabel: "Continue" } as const;
/** The rotation is never faster than this (a line must be readable) nor slower than that (it should read as alive). */
export const ROTATE_MS_RANGE = [1200, 10000] as const;
/** More examples than this is a slideshow, not a hint. */
export const MAX_EXAMPLES = 6;

const whole = (value: unknown, fallback: number, low: number, high: number): number => {
  const number = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(high, Math.max(low, number));
};

/** A payload read defensively: a hand-built or older/newer backend's block must still draw a sensible field. */
export function textAreaSettings(spec: Partial<TextAreaSpec> | undefined): TextAreaSettings {
  const examples = (Array.isArray(spec?.examples) ? spec.examples : [])
    .filter((item): item is string => typeof item === "string" && item.trim() !== "")
    .map((item) => item.trim())
    .slice(0, MAX_EXAMPLES);
  const minRows = whole(spec?.min_rows, TEXT_AREA_DEFAULTS.minRows, 1, 6);
  const maxChars = whole(spec?.max_chars, TEXT_AREA_DEFAULTS.maxChars, 1, 20000);
  return {
    examples,
    minRows,
    maxRows: whole(spec?.max_rows, TEXT_AREA_DEFAULTS.maxRows, minRows, 8),
    rotateMs: whole(spec?.rotate_ms, TEXT_AREA_DEFAULTS.rotateMs, ROTATE_MS_RANGE[0], ROTATE_MS_RANGE[1]),
    maxChars,
    value: typeof spec?.value === "string" ? spec.value.trim().slice(0, maxChars) : "",
    submitLabel: typeof spec?.submit_label === "string" && spec.submit_label.trim() ? spec.submit_label : TEXT_AREA_DEFAULTS.submitLabel,
    skipLabel: typeof spec?.skip_label === "string" && spec.skip_label.trim() ? spec.skip_label : null,
    required: spec?.required !== false,
  };
}

/** Enough to send: something besides whitespace, or anything at all where the answer is optional. */
export function textAreaReady(value: string, required: boolean): boolean {
  return value.trim().length > 0 || !required;
}

/** The counter appears only near the limit (the last 15%), so a roomy field is not nagging. */
export function nearLimit(length: number, max: number): boolean {
  return length >= Math.floor(max * 0.85);
}
