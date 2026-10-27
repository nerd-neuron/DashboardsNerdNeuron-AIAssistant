"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { THEME_CSS } from "./theme";

/**
 * How the conversation moves. One small stylesheet the pane renders once — so the library
 * needs nothing from the host's CSS build — and three hooks:
 *
 * - a new message eases in (a short rise and fade; the person's from the right, the
 *   assistant's from the left), history never does; a card it brings opens from nothing, top
 *   down (a clip, not a height: nothing is laid out again per frame, which a phone feels), and
 *   its parts — the question, each option or row, the buttons — arrive one after another;
 * - the streamed answer is revealed at a steady pace rather than in network-sized lumps, and
 *   the typing dots, the streamed text and the final message are ONE bubble that grows;
 * - the view stays glued to the bottom while it is there — opening at the bottom instantly,
 *   following every word without the "chasing" of a smooth scroll restarted per word — and,
 *   once the person has scrolled up, stays put and offers a way back instead.
 *
 * Everything honours `prefers-reduced-motion`.
 */
export const MOTION_CSS = `
@keyframes ada-rise { from { opacity: 0; transform: translateY(10px) scale(.985) } to { opacity: 1; transform: none } }
@keyframes ada-fade { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }
@keyframes ada-pop { 0% { transform: scale(1) } 40% { transform: scale(1.12) } 100% { transform: scale(1) } }
[data-ada-enter] { animation: ada-rise .34s cubic-bezier(.22,1,.36,1) both; }
[data-ada-enter="user"] { transform-origin: 100% 100%; }
[data-ada-enter="assistant"], [data-ada-enter="card"] { transform-origin: 0 100%; }
[data-ada-enter="quiet"] { animation-name: ada-fade; animation-duration: .24s; }
[data-ada-chip] { animation: ada-fade .26s cubic-bezier(.22,1,.36,1) both; animation-delay: calc(var(--ada-i, 0) * 45ms); }
[data-ada-pending] [data-slot="chat-message-bubble"] { opacity: .72; }
[data-slot="assistant-pane"] [data-slot="chat-message-bubble"] { transition: opacity .25s ease; }
[data-ada-live] [data-slot="chat-message-bubble"] { transition: none; }
[data-ada-pop] { animation: ada-pop .38s cubic-bezier(.22,1,.36,1); }
[data-ada-latest] { animation: ada-fade .2s ease-out both; }
@keyframes ada-shimmer { from { background-position: 120% 0 } to { background-position: -120% 0 } }
.ada-shimmer {
  background: linear-gradient(90deg, var(--muted-foreground) 0%, var(--muted-foreground) 35%, var(--assistant-thinking, var(--foreground)) 50%, var(--muted-foreground) 65%, var(--muted-foreground) 100%);
  background-size: 250% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: ada-shimmer 1.8s linear infinite, ada-fade .26s cubic-bezier(.22,1,.36,1) both;
}
@keyframes ada-hint { 0%, 100% { opacity: .45 } 30%, 60% { opacity: 1 } }
@keyframes ada-sweep { from { transform: translateX(-100%) } to { transform: translateX(260%) } }
[data-slot="assistant-working"] [data-hint] { animation: ada-hint 3.6s ease-in-out infinite; animation-delay: calc(var(--k, 0) * 1.2s); }
[data-slot="assistant-working"] [data-sweep] { animation: ada-sweep 1.8s cubic-bezier(.4,0,.2,1) infinite; }
[data-slot="assistant-meta"] { animation: ada-fade .3s ease-out both; animation-delay: .12s; }
@keyframes ada-card-open { from { clip-path: inset(0 0 100% 0 round 1rem); } to { clip-path: inset(0 0 0 0 round 1rem); } }
@keyframes ada-part { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
[data-ada-enter] [data-ada-card] { animation: ada-card-open .52s cubic-bezier(.22,1,.36,1) .12s both; }
[data-ada-enter] [data-ada-card] > * { animation: ada-part .36s cubic-bezier(.22,1,.36,1) both; animation-delay: calc(.3s + var(--ada-i, 0) * 70ms); }
[data-ada-enter] [data-ada-card] [data-ada-item] { animation: ada-part .3s cubic-bezier(.22,1,.36,1) both; animation-delay: calc(.38s + var(--ada-i, 0) * 70ms + var(--ada-j, 0) * 45ms); }
[data-ada-card] > :nth-child(2) { --ada-i: 1; } [data-ada-card] > :nth-child(3) { --ada-i: 2; } [data-ada-card] > :nth-child(4) { --ada-i: 3; }
[data-ada-card] > :nth-child(5) { --ada-i: 4; } [data-ada-card] > :nth-child(6) { --ada-i: 5; } [data-ada-card] > :nth-child(n+7) { --ada-i: 6; }
[data-ada-item]:nth-child(2) { --ada-j: 1; } [data-ada-item]:nth-child(3) { --ada-j: 2; } [data-ada-item]:nth-child(4) { --ada-j: 3; }
[data-ada-item]:nth-child(5) { --ada-j: 4; } [data-ada-item]:nth-child(6) { --ada-j: 5; } [data-ada-item]:nth-child(n+7) { --ada-j: 6; }
[data-slot="assistant-composer"][data-busy] button[aria-label="Send message"] { opacity: .45; pointer-events: none; transition: opacity .2s ease; }
[data-ada-flying] [data-slot="chat-message-bubble"] { opacity: 0 !important; transition: none !important; }
@keyframes ada-word { from { opacity: 0; filter: blur(6px) } to { opacity: 1; filter: blur(0) } }
.ada-w { display: inline-block; animation: ada-word 200ms cubic-bezier(.16,1,.3,1) var(--ada-d, 0ms) both; will-change: opacity, filter; }
@keyframes ada-note { from { opacity: 0; transform: translateY(3px) } to { opacity: 1; transform: none } }
.ada-note { animation: ada-note .16s ease-out both; }
.ada-swap { opacity: 0; transform: scale(.6) rotate(-30deg); transition: opacity .18s ease, transform .22s cubic-bezier(.22,1,.36,1); }
.ada-swap[data-on] { opacity: 1; transform: none; }
@keyframes ada-rec { 0% { transform: scale(1); opacity: .55 } 100% { transform: scale(2.4); opacity: 0 } }
.ada-rec { animation: ada-rec 1.4s ease-out infinite; }
@keyframes ada-voice-in { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }
[data-ada-voice-bar] { transition: opacity .2s cubic-bezier(.22,1,.36,1), transform .2s cubic-bezier(.22,1,.36,1); will-change: opacity, transform; }
[data-ada-voice-bar="open"] { animation: ada-voice-in .2s cubic-bezier(.22,1,.36,1) both; }
[data-ada-voice-bar="closed"] { opacity: 0; transform: translateY(4px); pointer-events: none; }
[data-slot="assistant-composer"][data-voice] textarea { color: transparent; transition: color .2s cubic-bezier(.22,1,.36,1); }
[data-slot="assistant-composer"][data-voice="on"] textarea { caret-color: transparent; }
[data-slot="assistant-voice-caption"] { transition: opacity .2s cubic-bezier(.22,1,.36,1); }
[data-slot="assistant-voice-caption"][data-leaving] { opacity: 0; }
[data-slot="assistant-composer"] button[aria-label="Send message"] { transition: opacity .2s ease, transform .2s cubic-bezier(.22,1,.36,1), background-color .15s ease; }
[data-slot="assistant-composer"] button[aria-label="Send message"]:not(:disabled):active { transform: scale(.92); }
.ada-mic { transition: background-color .15s ease; }
.ada-mic[data-listening] { background-color: color-mix(in srgb, var(--color-red-500, #ef4444) 12%, transparent); }
/* A message's Copy and time: quiet until the bubble is hovered or focused; always there where there is no hover. */
[data-ada-copy] { opacity: 0; transition: opacity .15s ease; }
[data-ada-copy]:focus-within, [data-ada-copy][data-copied] { opacity: 1; }
[data-slot="assistant-meta"] time { opacity: .75; }
[data-ada-row]:hover [data-ada-copy], [data-ada-row]:focus-within [data-ada-copy] { opacity: 1; }
@media (hover: none) { [data-ada-copy] { opacity: 1; } }
/* A message the person has not noticed yet: a pulsing dot on the pane's pill, and a gold light around its frame
   (its last card, else its bubble — \`useMessageAttention\`): it runs around twice, rests as a soft glow and fades.
   Only transform and opacity move. The light is a conic square turning behind the frame, cut to a 2px ring by the
   frame's own clip and an inner cover in the frame's colour; the glow is a ring of shadow whose opacity fades. */
@keyframes ada-cue-ping { 0% { transform: scale(1); opacity: .6 } 80%, 100% { transform: scale(2.6); opacity: 0 } }
@keyframes ada-attn-spin { from { transform: translate(-50%, -50%) rotate(0deg) } to { transform: translate(-50%, -50%) rotate(360deg) } }
@keyframes ada-attn-in { from { opacity: 0 } to { opacity: 1 } }
@keyframes ada-attn-glow { 0% { opacity: 1 } 40% { opacity: .85 } 100% { opacity: 0 } }
.ada-cue-ping { animation: ada-cue-ping 1.6s cubic-bezier(0,0,.2,1) infinite; }
[data-ada-attention] { position: relative; isolation: isolate; }
[data-ada-attention="sweep"] { overflow: clip; }
[data-ada-attention="sweep"]::before {
  content: ""; position: absolute; z-index: -2; left: 50%; top: 50%; width: 260%; aspect-ratio: 1; pointer-events: none;
  background: conic-gradient(from 0deg, transparent 0deg 150deg, color-mix(in srgb, var(--assistant-attention, var(--brand, #c9a227)) 25%, transparent) 240deg, var(--assistant-attention, var(--brand, #c9a227)) 320deg, color-mix(in srgb, var(--assistant-attention, var(--brand, #c9a227)) 60%, white) 350deg, transparent 360deg);
  transform: translate(-50%, -50%); will-change: transform;
  animation: ada-attn-spin 1.1s linear 2 both, ada-attn-in .25s ease-out both;
}
[data-ada-attention="sweep"]::after {
  content: ""; position: absolute; z-index: -1; inset: 2px; border-radius: inherit; background: inherit; pointer-events: none;
}
[data-ada-attention="glow"]::before, [data-ada-attention="still"]::before {
  content: ""; position: absolute; z-index: 1; inset: 0; border-radius: inherit; pointer-events: none;
  box-shadow: 0 0 0 2px var(--assistant-attention, var(--brand, #c9a227)), 0 0 18px 1px color-mix(in srgb, var(--assistant-attention, var(--brand, #c9a227)) 35%, transparent);
}
[data-ada-attention="glow"]::before { animation: ada-attn-glow 3.2s ease-out both; will-change: opacity; }
[data-ada-attention="still"]::before { box-shadow: 0 0 0 2px color-mix(in srgb, var(--assistant-attention, var(--brand, #c9a227)) 60%, transparent); }
@media (prefers-reduced-motion: reduce) {
  .ada-cue-ping { animation: none !important; }
  [data-ada-attention]::before { animation: none !important; }
  .ada-w, .ada-note, .ada-rec { animation: none !important; }
  [data-slot="assistant-working"] [data-hint], [data-slot="assistant-working"] [data-sweep] { animation: none !important; }
  [data-slot="assistant-working"] [data-sweep] { width: 100%; opacity: .5; }
  .ada-swap, [data-ada-voice-bar], [data-slot="assistant-voice-caption"], [data-slot="assistant-composer"][data-voice] textarea { transition: none !important; }
  [data-ada-voice-bar] { animation: none !important; }
  [data-ada-voice-bar="closed"] { transform: none; }
  [data-ada-enter], [data-ada-chip], [data-ada-pop], [data-ada-latest], [data-slot="assistant-meta"],
  [data-ada-enter] [data-ada-card], [data-ada-enter] [data-ada-card] > *, [data-ada-enter] [data-ada-item] { animation: none !important; }
  .ada-shimmer { animation: none !important; color: var(--muted-foreground); background: none; }
}
`;

export function AssistantMotionStyles() {
  return (
    <>
      <style data-assistant-motion="">{MOTION_CSS}</style>
      <style data-assistant-theme="">{THEME_CSS}</style>
    </>
  );
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/**
 * The streamed text, revealed at a steady pace. A network chunk can carry a whole sentence;
 * drawn as it lands, the answer jumps. This walks toward the text it has been given, faster
 * the further behind it is (so it never lags more than a few frames), and shows everything at
 * once when the text is replaced rather than extended, or for reduced motion.
 */
export function useSmoothText(target: string): string {
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    if (!target || prefersReducedMotion() || !target.startsWith(shownRef.current)) {
      shownRef.current = target;
      setShown(target);
      return;
    }
    let frame = 0;
    const step = () => {
      const goal = targetRef.current;
      const behind = goal.length - shownRef.current.length;
      if (behind <= 0) return;
      // A few characters a frame, faster when further behind — then on to the end of the word,
      // so the answer arrives a word at a time rather than a letter at a time.
      let end = shownRef.current.length + Math.max(2, Math.ceil(behind / 6));
      const space = goal.slice(end).search(/\s/);
      end = space < 0 ? goal.length : end + space;
      const next = goal.slice(0, end);
      shownRef.current = next;
      setShown(next);
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [target]);

  return shown;
}

/**
 * Where a newly arrived group of lines should rest. Pure, so the rule is testable without a browser.
 *
 * `groupHeight` is the height of everything that arrived since the person last spoke (her line and its cards);
 * `visible` is the part of the list neither the portrait nor the composer covers. A group that fits stays glued to
 * the bottom, as a chat does; one that does not is shown from its first line, and the person scrolls down themselves.
 */
export function placeNewGroup(groupHeight: number, visible: number): "bottom" | "top" {
  return groupHeight <= visible + 1 ? "bottom" : "top";
}

function isFromPerson(node: Element) {
  return node.getAttribute("data-ada-role") === "user";
}

/**
 * Keep a chat glued to its newest line while the person is there.
 *
 * `scroller` is the scrolling element, `content` what grows inside it. While the view is at
 * (or near) the bottom, every growth — a new message, the next streamed words, an image that
 * loaded — and the scroller itself getting shorter keep it there, instantly: the content's own entrance is the motion, and a smooth
 * scroll restarted on every word is what made the old view chase the text. Scrolled up, the
 * view stays where the person put it and `behind` says there is something newer.
 */
export function useStickToBottom(scroller: React.RefObject<HTMLElement | null>, content: React.RefObject<HTMLElement | null>) {
  const pinned = useRef(true);
  // The first line of the group being read from its top, once it was too tall to fit; null while following the end.
  const anchored = useRef<Element | null>(null);
  // The first line of what arrived since the person last spoke, and every child already seen.
  const groupStart = useRef<Element | null>(null);
  const seen = useRef(new WeakSet<Element>());
  // Where our own last jump left the list: a scroll that moves up from here is the person's.
  const lastTop = useRef(0);
  const lastHeight = useRef(0);
  const [behind, setBehind] = useState(false);

  const toBottom = useCallback(
    (smooth = false, opening = false) => {
      const element = scroller.current;
      if (!element) return;
      // Opening on a loaded history: all of it is already read, none of it is a new group. Left unseen, the first
      // growth after it took the whole history for what had just arrived and rested the view on its FIRST line,
      // not the newest (production QA, 2026-10-23, the docked chat on a desktop and on a phone).
      if (opening) for (const child of Array.from(content.current?.children ?? [])) seen.current.add(child);
      pinned.current = true;
      anchored.current = null;
      groupStart.current = null;
      setBehind(false);
      element.scrollTo({ top: element.scrollHeight, behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto" });
      lastTop.current = element.scrollTop;
    },
    [scroller, content],
  );

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    // Only a scroll that moves UP unpins. The scroll event of our own jump to the bottom can arrive after the
    // reply has already grown the list, and measured then it looked like the person had scrolled away: the
    // reply landed under "Latest" (production, 2026-10-14, on a phone, after every card answered).
    lastTop.current = element.scrollTop;
    lastHeight.current = element.scrollHeight;
    const onScroll = () => {
      const top = element.scrollTop;
      // The event of our own jump to a message's top: the person has not moved, so it changes nothing — even when
      // the message was only a little taller than the room and its top still leaves the end within reach.
      if (anchored.current && Math.abs(top - lastTop.current) < 1) return;
      const distance = element.scrollHeight - top - element.clientHeight;
      if (distance < 64) {
        pinned.current = true;
        // Read to the end: from here the newest words are followed again, and the group is no longer one to anchor.
        if (anchored.current) groupStart.current = null;
        anchored.current = null;
        setBehind(false);
      } else if (top < lastTop.current - 1 && element.scrollHeight >= lastHeight.current) {
        // (A list that got shorter under a still scroll position is the browser clamping it, not the person.)
        pinned.current = false;
        anchored.current = null;
        groupStart.current = null;
      }
      lastTop.current = top;
      lastHeight.current = element.scrollHeight;
    };
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => element.removeEventListener("scroll", onScroll);
  }, [scroller]);

  useLayoutEffect(() => {
    const element = scroller.current;
    const inner = content.current;
    if (!element || !inner || typeof ResizeObserver === "undefined") return;
    let last = inner.offsetHeight;
    let view = element.clientHeight;
    for (const child of Array.from(inner.children)) seen.current.add(child);
    // True when it placed the view itself. Only what arrived at the END is new; history loaded above is not.
    const reveal = () => {
      const children = Array.from(inner.children);
      let lastSeen = -1;
      children.forEach((child, i) => {
        if (seen.current.has(child)) lastSeen = i;
      });
      const fresh = children.slice(lastSeen + 1);
      for (const child of children) seen.current.add(child);
      if (!fresh.length && anchored.current) return true; // the anchored group grew: leave the view alone
      const fromPerson = fresh.find(isFromPerson);
      const open = groupStart.current;
      // Her reply starts a group of its own; the person's line before it is not part of what she is read from.
      if (fromPerson || !open || !inner.contains(open)) groupStart.current = fromPerson ?? fresh[0] ?? null;
      // What is read from its top is her reply, never the person's own line above it.
      while (groupStart.current && isFromPerson(groupStart.current) && groupStart.current.nextElementSibling) {
        groupStart.current = groupStart.current.nextElementSibling;
      }
      if (!groupStart.current) return false;
      const style = getComputedStyle(inner);
      const above = parseFloat(style.paddingTop) || 0;
      const below = parseFloat(style.paddingBottom) || 0;
      const start = groupStart.current.getBoundingClientRect().top - inner.getBoundingClientRect().top;
      const groupHeight = inner.offsetHeight - below - start;
      if (placeNewGroup(groupHeight, element.clientHeight - above - below) === "bottom") {
        anchored.current = null;
        return false;
      }
      anchored.current = groupStart.current;
      element.scrollTop = Math.max(0, start - above);
      lastTop.current = element.scrollTop;
      return true;
    };
    const observer = new ResizeObserver(() => {
      const height = inner.offsetHeight;
      const grew = height > last;
      // The list itself got shorter — a host's top bar arriving above the pane, a phone's keyboard opening — and
      // its end slid under the Tasks pill and the composer with nothing scrolled: the last replies sat washed out
      // under the bottom fade (production, 2026-10-18, on a phone).
      const shrank = element.clientHeight < view;
      last = height;
      view = element.clientHeight;
      // Her streamed text swapped for the finished message is a new element at about the same height.
      const swapped = anchored.current !== null && !inner.contains(anchored.current);
      if (!grew && !shrank && !swapped) return;
      if (!pinned.current) for (const child of Array.from(inner.children)) seen.current.add(child);
      if (pinned.current) {
        // A tall group is read from its top and left alone while it grows; anything else follows the end.
        if (reveal()) return;
        element.scrollTop = element.scrollHeight;
        lastTop.current = element.scrollTop;
      } else if (grew) setBehind(true);
    });
    observer.observe(inner);
    observer.observe(element);
    return () => observer.disconnect();
  }, [scroller, content]);

  return { behind, toBottom, pinned };
}
