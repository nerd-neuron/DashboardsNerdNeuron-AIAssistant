"use client";

import type { CSSProperties } from "react";

import { GradualBlur } from "./gradual-blur";

/**
 * Beyond the visible frost, how far the frost's own box runs on. Chrome's backdrop blur thins
 * out toward the edges of the element that carries it — within about a blur radius and a half,
 * the content behind shows through unblurred (it did: the line under Ada's tagline read
 * sharply). So the box runs past where it is seen and a mask ends it, and the thin edge is
 * never on screen.
 */
const OVERRUN = "1.5rem";

/**
 * What sits behind the chrome that floats over the conversation — Ada's portrait and name at
 * the top, the composer at the bottom. The conversation fills the whole pane and scrolls under
 * both. Behind the chrome itself the conversation is frosted evenly (a blur and a wash of the
 * page colour), so her name and the text box always read cleanly; across a band `reach` deep
 * past the chrome's edge the frost fades out and a blur that thins with distance carries it off
 * (`GradualBlur`), so a line passing under either softens away instead of meeting a hard edge.
 * Never takes the pointer.
 */
export function ChromeBackdrop({ side, reach = "1.5rem" }: { side: "top" | "bottom"; reach?: string }) {
  const top = side === "top";
  const mask = `linear-gradient(${top ? "to bottom" : "to top"}, black calc(100% - ${reach} - ${OVERRUN}), transparent calc(100% - ${OVERRUN}))`;
  const frost: CSSProperties = {
    // Past the pane's own edge (clipped there) and past the band, so neither edge thins out.
    [top ? "top" : "bottom"]: `calc(-1 * ${OVERRUN})`,
    [top ? "bottom" : "top"]: `calc(-1 * (${reach} + ${OVERRUN}))`,
    maskImage: mask,
    WebkitMaskImage: mask,
  };
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -z-10 bg-page-bg/75 backdrop-blur-md"
        data-side={side}
        data-slot="assistant-chrome-frost"
        style={frost}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -z-10"
        data-side={side}
        data-slot="assistant-chrome-fade"
        style={top ? { top: "100%", height: reach } : { bottom: "100%", height: reach }}
      >
        <GradualBlur curve="bezier" divCount={5} height="100%" position={side} strength={1.8} zIndex={0} />
      </div>
    </>
  );
}
