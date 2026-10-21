/**
 * The send transition's hand-over. The composer notes where the person's words were (the text box's rectangle, and
 * where the newest row stood) the moment they press send; the list, when it draws the message, takes it once and
 * animates the bubble from there to its place (FLIP: first, last, then transform and opacity only).
 *
 * A module value rather than context or state: it is written in an event handler and read once in a layout effect,
 * and neither may cause a render of its own.
 */
export interface Flight {
  text: string;
  /** The text box, in viewport coordinates, when send was pressed. */
  from: { left: number; right: number; bottom: number; width: number; height: number };
  /** The newest row that was already drawn, and where its bottom stood: the rows slide up from there. */
  anchor: HTMLElement | null;
  anchorBottom: number;
  at: number;
}

const FRESH_MS = 3000;
let pending: Flight | null = null;

export function setFlight(flight: Omit<Flight, "at">): void {
  pending = { ...flight, at: Date.now() };
}

/** Takes the flight for this message text, if one is waiting and fresh — once, so a second render cannot replay it. */
export function takeFlight(text: string): Flight | null {
  const flight = pending;
  if (!flight || Date.now() - flight.at > FRESH_MS || flight.text !== text.trim()) return null;
  pending = null;
  return flight;
}

export function clearFlight(): void {
  pending = null;
}

export const FLIGHT_MS = 340;
export const FLIGHT_EASE = "cubic-bezier(.22,1,.36,1)";

/**
 * Plays the flight: the new bubble travels from where the text box was to its place, and the rows already there
 * slide up by the room it took — a single transform on the list's content, so nothing is laid out per frame.
 * `bubble` and `content` are the elements; `reduced` swaps the travel for a plain fade.
 */
export function playFlight(flight: Flight, bubble: HTMLElement, content: HTMLElement, reduced: boolean): Animation[] {
  if (typeof bubble.animate !== "function") return [];
  if (reduced) {
    return [bubble.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" })];
  }
  const animations: Animation[] = [];
  const to = bubble.getBoundingClientRect();
  const slide = flight.anchor && flight.anchor.isConnected ? Math.max(0, flight.anchorBottom - flight.anchor.getBoundingClientRect().bottom) : 0;
  if (slide > 0) {
    animations.push(
      content.animate([{ transform: `translate3d(0, ${slide}px, 0)` }, { transform: "translate3d(0, 0, 0)" }], {
        duration: FLIGHT_MS,
        easing: FLIGHT_EASE,
      }),
    );
  }
  // The bubble starts bottom-right over the text box (a person's bubble sits on the right), less the slide the
  // content already carries it by.
  const dx = flight.from.right - to.right;
  const dy = flight.from.bottom - to.bottom - slide;
  animations.push(
    bubble.animate(
      [
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(.96)`, opacity: 0.35, transformOrigin: "100% 100%" },
        { transform: "translate3d(0, 0, 0) scale(1)", opacity: 1, transformOrigin: "100% 100%" },
      ],
      { duration: FLIGHT_MS, easing: FLIGHT_EASE },
    ),
  );
  return animations;
}
