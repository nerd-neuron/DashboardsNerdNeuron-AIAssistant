/**
 * The signing line's stylesheet, drawn once with the card (the library needs nothing from the host's CSS build).
 *
 * Everything that moves is a transform or an opacity — the scan's band and the lit copy of the name it carries are
 * two layers moving in opposite directions, so the copy stays still over the signature while the band passes — and
 * nothing is laid out per frame. The ink is the kit's own tokens (the foreground tinted by the primary, never a fixed
 * black), the light is the kit's `--brand` gold and the verified mark its `--success`. The handwriting face is the
 * host's `--ada-signature-font` (the dashboard loads one with next/font) with the system's script faces behind it, so
 * a card with no font loaded still reads as a pen.
 */
export const SIGNATURE_CSS = `
[data-slot="assistant-signature"] {
  --sig-ink: color-mix(in oklab, var(--foreground) 86%, var(--primary) 14%);
  --sig-light: var(--assistant-attention, var(--brand, var(--primary)));
  --sig-ok: var(--success, var(--primary));
  --sig-hand: var(--ada-signature-font, "La Belle Aurore"), "Segoe Script", "Snell Roundhand", "Bradley Hand", "Lucida Handwriting", cursive;
  --sig-ease: cubic-bezier(.22, 1, .36, 1);
}
.sig-field {
  position: relative; container-type: inline-size; height: 5.5rem; cursor: text; border-radius: .9rem; overflow: hidden;
  transition: background-color .35s var(--sig-ease);
  -webkit-tap-highlight-color: transparent;
}
.sig-field[data-focus="true"], .sig-field[data-state="settling"] { background: color-mix(in oklab, var(--sig-light) 7%, transparent); }
.sig-field[data-locked="true"] { cursor: default; }
.sig-stage { position: absolute; inset: 0; transform: rotate(-1.1deg); transform-origin: 8% 100%; }
.sig-line {
  position: absolute; left: .25rem; right: .25rem; bottom: .6rem; height: 1.5px; border-radius: 1px;
  background: color-mix(in oklab, var(--foreground) 30%, transparent);
  transform-origin: 0 50%; transition: background-color .35s var(--sig-ease), transform .5s var(--sig-ease);
}
.sig-field[data-focus="true"] .sig-line, .sig-field[data-state="settling"] .sig-line { background: var(--sig-light); }
.sig-field[data-state="verified"] .sig-line, .sig-field[data-state="signing"] .sig-line, .sig-field[data-state="signed"] .sig-line {
  background: color-mix(in oklab, var(--sig-ink) 80%, transparent); transform: scaleY(1.1);
}
.sig-x {
  position: absolute; left: .55rem; bottom: 1.1rem; font: 500 1rem/1 var(--font-sans, system-ui, sans-serif);
  color: color-mix(in oklab, var(--foreground) 45%, transparent); transition: opacity .3s var(--sig-ease);
}
.sig-field[data-typing="true"] .sig-x { opacity: .3; }
.sig-text, .sig-input {
  --sig-size: clamp(1.3rem, calc(100cqw / (var(--sig-n, 18) * .5)), 2.4rem);
  position: absolute; left: 2.1rem; right: .25rem; bottom: .95rem; height: 3.4rem;
  margin: 0; padding: 0; border: 0; background: none; outline: 0; box-shadow: none; border-radius: 0;
  font-family: var(--sig-hand); font-size: var(--sig-size); font-weight: 400; line-height: 3.4rem; letter-spacing: .01em;
  white-space: pre; overflow: hidden;
}
.sig-input { width: calc(100% - 2.35rem); color: transparent; caret-color: var(--sig-ink); -webkit-text-fill-color: transparent; touch-action: manipulation; }
.sig-input::selection { background: color-mix(in oklab, var(--sig-light) 30%, transparent); }
.sig-text { color: var(--sig-ink); pointer-events: none; user-select: none; }
.sig-ghost { color: color-mix(in oklab, var(--foreground) 26%, transparent); transition: opacity .35s var(--sig-ease); }
.sig-field[data-typing="true"] .sig-ghost { opacity: .7; }
.sig-field[data-ghost="off"] .sig-ghost { opacity: 0; }
.sig-ch { display: inline-block; white-space: pre; animation: sig-ink .32s var(--sig-ease) both; }
.sig-field[data-state="signed"] .sig-ch, .sig-field[data-static="true"] .sig-ch { animation: none; }
@keyframes sig-ink { from { opacity: 0; transform: translateY(3px) scale(.94); } to { opacity: 1; transform: none; } }

.sig-band {
  position: absolute; top: 0; bottom: 0; left: 0; width: 28cqw; overflow: hidden; pointer-events: none; opacity: 0;
  background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--sig-light) 10%, transparent) 55%, color-mix(in oklab, var(--sig-light) 34%, transparent));
  will-change: transform;
}
.sig-band::after {
  content: ""; position: absolute; right: 0; top: 0; bottom: 0; width: 2px;
  background: linear-gradient(180deg, transparent, var(--sig-light) 25%, var(--sig-light) 75%, transparent);
  box-shadow: 0 0 14px 2px color-mix(in oklab, var(--sig-light) 75%, transparent);
}
/* The lit copy of the name rides in the band, held still against the field by moving the opposite way. */
.sig-counter { position: absolute; top: 0; bottom: 0; left: 0; width: 100cqw; will-change: transform; }
.sig-counter .sig-stage { inset: 0; }
.sig-counter .sig-text { right: auto; width: calc(100cqw - 2.35rem); color: var(--sig-light); text-shadow: 0 0 18px var(--sig-light), 0 0 4px color-mix(in oklab, var(--sig-light) 70%, transparent); }
.sig-spark { position: absolute; right: 8px; width: 3px; height: 3px; border-radius: 50%; background: var(--sig-light); opacity: 0; top: var(--y); }
.sig-field[data-state="scanning"] .sig-band { opacity: 1; animation: sig-band 1.45s cubic-bezier(.65, 0, .35, 1) both; }
.sig-field[data-state="scanning"] .sig-counter { animation: sig-band-in 1.45s cubic-bezier(.65, 0, .35, 1) both; }
.sig-field[data-state="scanning"] .sig-spark { animation: sig-spark .75s ease-out calc(var(--k) * 110ms) both; }
@keyframes sig-band { from { transform: translateX(-28cqw); } to { transform: translateX(100cqw); } }
@keyframes sig-band-in { from { transform: translateX(28cqw); } to { transform: translateX(-100cqw); } }
@keyframes sig-spark { 0% { opacity: 0; transform: translateX(0) scale(1); } 25% { opacity: .95; } 100% { opacity: 0; transform: translateX(-30px) scale(.4); } }
/* On a phone: the same sequence, lighter — no blur-heavy shadows, no sparks. */
@container (max-width: 440px) {
  .sig-band::after { box-shadow: none; }
  .sig-counter .sig-text { text-shadow: none; }
  .sig-spark { display: none; }
}

.sig-check { position: absolute; right: .5rem; bottom: 1.2rem; width: 1.9rem; height: 1.9rem; color: var(--sig-ok); }
.sig-check circle { stroke-dasharray: 63; stroke-dashoffset: 63; animation: sig-draw .5s var(--sig-ease) forwards; }
.sig-check path { stroke-dasharray: 22; stroke-dashoffset: 22; animation: sig-draw .4s var(--sig-ease) .28s forwards; }
.sig-field[data-static="true"] .sig-check circle, .sig-field[data-static="true"] .sig-check path { animation: none; stroke-dashoffset: 0; }
@keyframes sig-draw { to { stroke-dashoffset: 0; } }

.sig-status { animation: sig-note .3s var(--sig-ease) both; }
@keyframes sig-note { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
.sig-dots span { display: inline-block; width: 4px; height: 4px; margin-left: 3px; border-radius: 50%; background: currentColor; animation: sig-dot 1s ease-in-out infinite; }
.sig-dots span:nth-child(2) { animation-delay: .15s; } .sig-dots span:nth-child(3) { animation-delay: .3s; }
@keyframes sig-dot { 0%, 100% { opacity: .25; } 40% { opacity: 1; } }

@media (prefers-reduced-motion: reduce) {
  .sig-band, .sig-spark { display: none !important; }
  .sig-ch, .sig-status { animation: none; }
  .sig-line, .sig-field, .sig-ghost, .sig-x { transition: none; }
  .sig-check circle, .sig-check path { animation: none; stroke-dashoffset: 0; }
  .sig-check { animation: sig-note .3s ease both; }
  .sig-dots span { animation: none; opacity: .6; }
}
`;
