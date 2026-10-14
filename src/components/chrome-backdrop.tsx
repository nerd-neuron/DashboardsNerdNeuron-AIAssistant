"use client";

import { GradualBlur } from "./gradual-blur";

/**
 * How far past the chrome the blur reaches into the conversation. The conversation pads itself
 * by the chrome's height plus this, so its first and newest lines rest where nothing blurs them.
 */
export const CHROME_REACH = "2rem";

/**
 * How far the blur starts beyond the pane's own edge, where the pane clips it. Chrome thins a
 * backdrop blur toward the edges of the element that carries it; starting off-screen keeps that
 * thin edge out of sight, so what passes under Ada's portrait is blurred right to the top.
 */
const OVERRUN = "3rem";

/**
 * What sits behind the chrome that floats over the conversation — Ada's portrait and name at
 * the top, the composer at the bottom: a gradual blur (`GradualBlur`) that is deepest at the
 * pane's edge and thins out `CHROME_REACH` past the chrome, with a wash of the page colour along
 * the same gradient so her name and the text box read cleanly over whatever is under them. The
 * wash is solid through the overrun and the pane's very edge: the pane clips what the blur can
 * sample, so the last few pixels inside it blur thinly whatever the overrun, and only the wash
 * hides that. No flat frosted panel: the whole of it is a gradient. Never takes the pointer.
 */
export function ChromeBackdrop({ side }: { side: "top" | "bottom" }) {
  const top = side === "top";
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 -z-10"
      data-side={side}
      data-slot="assistant-chrome-blur"
      style={
        top
          ? { top: `calc(-1 * ${OVERRUN})`, bottom: `calc(-1 * ${CHROME_REACH})` }
          : { bottom: `calc(-1 * ${OVERRUN})`, top: `calc(-1 * ${CHROME_REACH})` }
      }
    >
      <GradualBlur curve="ease-out" divCount={8} height="100%" position={side} strength={3} zIndex={0} />
      <div
        className={top ? "absolute inset-0" : "absolute inset-0 bg-linear-to-t from-page-bg from-[3rem] via-page-bg/55 via-55% to-transparent"}
        // At the top the wash is solid behind the portrait itself and fades only past it: a dark bubble scrolled
        // under a half wash read through her face and name (production, 2026-10-14).
        style={
          top
            ? {
                backgroundImage: `linear-gradient(to bottom, var(--color-page-bg) calc(100% - ${CHROME_REACH} - 1.25rem), transparent 100%)`,
              }
            : undefined
        }
      />
    </div>
  );
}
