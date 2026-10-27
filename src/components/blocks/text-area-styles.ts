/**
 * The multi-line field's stylesheet, drawn once with the card (the library needs nothing from the host's CSS build).
 *
 * The rotating example is NOT the native placeholder (which cannot animate): it is an overlay of its own, drawn over
 * the empty field, while the textarea's real `placeholder` stays the first example, made transparent, for assistive
 * technology and as the fallback. The motion is a transform and an opacity, with a short blur on top: the old example
 * settles down 8px and fades and blurs away while the next one comes from 8px above, sharpening into its place. Nothing
 * is laid out per frame — layers are absolutely placed — and the height never depends on which example is showing,
 * because hidden "mirrors" of the typed text and of every example sit in one grid cell and the tallest wins.
 *
 * Colours are the kit's tokens only. `prefers-reduced-motion` gets a plain crossfade, no blur and no travel.
 */
export const TEXT_AREA_CSS = `
[data-slot="assistant-textarea"] {
  --ta-line: 24px; --ta-py: 11px; --ta-px: 14px;
  --ta-ease-in: cubic-bezier(.16, 1, .3, 1);
  --ta-ease-out: cubic-bezier(.32, .72, .2, 1);
  --ta-ms: 320ms;
}
.ta-frame {
  position: relative; display: block; width: 100%; border-radius: 12px; border: 1px solid var(--input);
  background: var(--background); color: var(--foreground);
  box-shadow: 0 1px 2px color-mix(in oklab, var(--foreground) 5%, transparent);
  transition: border-color .15s ease, box-shadow .15s ease;
}
.dark .ta-frame, [data-theme="dark"] .ta-frame { background: color-mix(in oklab, var(--input) 32%, transparent); }
.ta-frame:focus-within { border-color: var(--assistant-focus, var(--ring)); box-shadow: 0 0 0 3px color-mix(in oklab, var(--assistant-focus, var(--ring)) 24%, transparent); }
.ta-frame[data-locked="true"] { opacity: .72; }
.ta-stack { position: relative; }
/* The hidden mirrors: the typed text and every example, one grid cell, so the field is as tall as the tallest. */
.ta-mirrors {
  display: grid; visibility: hidden; pointer-events: none; overflow: hidden;
  min-height: calc(var(--ta-min) * var(--ta-line) + 2 * var(--ta-py));
  max-height: calc(var(--ta-max) * var(--ta-line) + 2 * var(--ta-py));
}
.ta-mirrors > div { grid-area: 1 / 1; }
.ta-text, .ta-input, .ta-layer {
  font: inherit; font-size: 16px; line-height: var(--ta-line); letter-spacing: normal;
  padding: var(--ta-py) var(--ta-px); margin: 0; box-sizing: border-box;
  white-space: pre-wrap; overflow-wrap: anywhere; word-break: normal;
}
.ta-input {
  position: absolute; inset: 0; width: 100%; height: 100%; resize: none; border: 0; outline: 0; background: transparent;
  color: inherit; overflow-y: auto; border-radius: inherit; scrollbar-width: thin;
  scrollbar-color: color-mix(in oklab, var(--foreground) 22%, transparent) transparent;
}
.ta-input::placeholder { color: transparent; }
.ta-input:disabled, .ta-input:read-only { cursor: default; }
.ta-overlay { position: absolute; inset: 0; pointer-events: none; overflow: hidden; border-radius: inherit; }
.ta-layer {
  position: absolute; inset: 0; color: color-mix(in oklab, var(--muted-foreground) 88%, transparent);
  display: block; overflow: hidden;
}
.ta-layer > span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--ta-max); overflow: hidden; }
.ta-layer[data-phase="in"] { animation: ta-in var(--ta-ms) var(--ta-ease-in) 70ms both; }
.ta-layer[data-phase="out"] { animation: ta-out var(--ta-ms) var(--ta-ease-out) both; }
@keyframes ta-in {
  from { opacity: 0; transform: translate3d(0, -8px, 0); filter: blur(6px); }
  to { opacity: 1; transform: translate3d(0, 0, 0); filter: blur(0); }
}
@keyframes ta-out {
  from { opacity: 1; transform: translate3d(0, 0, 0); filter: blur(0); }
  to { opacity: 0; transform: translate3d(0, 8px, 0); filter: blur(6px); }
}
@keyframes ta-fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes ta-fade-out { from { opacity: 1; } to { opacity: 0; } }
[data-slot="assistant-textarea"][data-reduced="true"] .ta-layer[data-phase="in"] { animation: ta-fade-in 200ms ease-out both; }
[data-slot="assistant-textarea"][data-reduced="true"] .ta-layer[data-phase="out"] { animation: ta-fade-out 200ms ease-out both; }
@media (prefers-reduced-motion: reduce) {
  .ta-layer[data-phase="in"] { animation: ta-fade-in 200ms ease-out both; }
  .ta-layer[data-phase="out"] { animation: ta-fade-out 200ms ease-out both; }
}
.ta-answer {
  white-space: pre-wrap; overflow-wrap: anywhere; font-size: 14px; line-height: 1.5; padding: 10px 14px; border-radius: 12px;
  border: 1px solid var(--border); background: color-mix(in oklab, var(--muted) 55%, transparent); color: var(--foreground);
}
.ta-kbd { display: none; }
@media (hover: hover) and (pointer: fine) { .ta-kbd { display: inline; } }
`;
