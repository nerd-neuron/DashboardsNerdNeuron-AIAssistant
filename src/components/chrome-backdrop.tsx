"use client";

/**
 * How far past the chrome the conversation fades back in. The conversation pads itself by the chrome's height plus
 * this, so its first and newest lines rest where nothing fades them (`EDGE_FADE` in the message list).
 */
export const CHROME_REACH = "2rem";

/** How far the wash starts beyond the pane's own edge, where the pane clips it: no seam at the very edge. */
const OVERRUN = "3rem";

/**
 * What sits behind the chrome that floats over the conversation — Ada's portrait and name at the top, the composer
 * at the bottom: a wash of the page colour, solid behind the chrome and thinning out `CHROME_REACH` past it, so her
 * name and the text box read cleanly. The conversation itself fades out under them (its scroller's mask), so this is
 * the page showing through, not a panel. There is no blur any more: a dark bubble, a black button or the hero's dark
 * band blurred under the header into a grey smear (production, 2026-10-18). Never takes the pointer.
 */
export function ChromeBackdrop({ side }: { side: "top" | "bottom" }) {
  const top = side === "top";
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 -z-10"
      data-side={side}
      data-slot="assistant-chrome-wash"
      style={
        top
          ? { top: `calc(-1 * ${OVERRUN})`, bottom: `calc(-1 * ${CHROME_REACH})` }
          : { bottom: `calc(-1 * ${OVERRUN})`, top: `calc(-1 * ${CHROME_REACH})` }
      }
    >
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
