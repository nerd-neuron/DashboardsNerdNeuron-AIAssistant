/**
 * The assistant's brand colours, as CSS custom properties the library owns.
 *
 * Every colour that carries a brand reads one of these variables, and every variable falls back to the kit token it
 * used before it existed. So a host that sets nothing sees exactly what it saw before (the Country Club look); a host
 * that serves another brand sets the variables — on `:root` in its own CSS (light and dark values under its own
 * selectors), or through `AssistantPane`'s `theme` prop for the pane alone — and nothing else changes.
 *
 * What is deliberately NOT here: the thinking orb (a canvas the kit draws in greyscale ink, light or dark), the voice
 * recording red and the copied tick's green (signals, not brand), and every neutral surface (cards, muted bubbles,
 * borders) — those follow the kit's tokens, which a host re-brands on its own.
 */

/** A brand's colours for the assistant. Any CSS colour (hex, rgb(), oklch(), `var(--x)`); unset keeps the default. */
export interface AssistantTheme {
  /**
   * Badges, progress, the new-message dot, a picked column, the SMS phone's frame; a card's eyebrow, ticks and total,
   * the "Recommended" chip, a picked option, the upload arrow; the hero and offer bands, a link's icon tile, the retry
   * circle. Default: the kit's `--primary`.
   */
  accent?: string;
  /** Text and icons on the accent. Default: `--primary-foreground`. */
  accentForeground?: string;
  /** The person's own bubble. Default: the accent. */
  bubbleUser?: string;
  /** Text in the person's own bubble. Default: the accent's foreground. */
  bubbleUserForeground?: string;
  /** Links in the assistant's answers and in a card's own words. Default: the accent. */
  link?: string;
  /**
   * The light that runs around a message the person has not noticed, the signing line's light, and the current step of
   * the setup's progress bar. Default: `--brand`.
   */
  attention?: string;
  /**
   * What stands out ON the accent: a picked column's label (earnings), the hero band's kicker, ticks and caption, a
   * link's icon, the retry arrow. Default: `--brand`.
   */
  highlight?: string;
  /** The composer's and text cards' focus ring. Default: `--ring`. */
  focus?: string;
  /** The bright band of the "thinking…" shimmer. Default: `--foreground`. */
  thinking?: string;
}

/** Each theme key's CSS variable. The names are the library's contract with its hosts: never rename one. */
export const ASSISTANT_THEME_VARIABLES = {
  accent: "--assistant-accent",
  accentForeground: "--assistant-accent-foreground",
  bubbleUser: "--assistant-bubble-user",
  bubbleUserForeground: "--assistant-bubble-user-foreground",
  link: "--assistant-link",
  attention: "--assistant-attention",
  highlight: "--assistant-highlight",
  focus: "--assistant-focus",
  thinking: "--assistant-thinking",
} as const satisfies Record<keyof AssistantTheme, `--assistant-${string}`>;

export type AssistantThemeVariable = (typeof ASSISTANT_THEME_VARIABLES)[keyof typeof ASSISTANT_THEME_VARIABLES];

/** A theme as `{ "--assistant-accent": "#ff5a1f", … }`: a React `style`, or the body of a CSS rule. Unset keys are left out. */
export function assistantThemeVariables(theme: AssistantTheme | undefined): Partial<Record<AssistantThemeVariable, string>> {
  const out: Partial<Record<AssistantThemeVariable, string>> = {};
  if (!theme) return out;
  for (const key of Object.keys(ASSISTANT_THEME_VARIABLES) as (keyof AssistantTheme)[]) {
    const value = theme[key];
    if (typeof value === "string" && value.trim()) out[ASSISTANT_THEME_VARIABLES[key]] = value.trim();
  }
  return out;
}

/** A theme as one CSS rule, for a host writing it into its own stylesheet (`:root { … }`, `[data-theme="dark"] { … }`). */
export function assistantThemeCss(selector: string, theme: AssistantTheme | undefined): string {
  const body = Object.entries(assistantThemeVariables(theme))
    .map(([name, value]) => `${name}: ${value};`)
    .join(" ");
  return body ? `${selector} { ${body} }` : "";
}

/**
 * The kit's own parts the assistant draws (the person's bubble, the composer's focus ring) re-pointed at the
 * variables. Each value is what the kit's class computes to when the variable is unset, so with no theme this
 * stylesheet changes nothing. Scoped to the pane: the kit's chat elsewhere on the page is the host's own.
 */
export const THEME_CSS = `
[data-slot="assistant-pane"] [data-slot="chat-message-bubble"][data-from="user"] {
  background-color: var(--assistant-bubble-user, var(--assistant-accent, var(--primary)));
  color: var(--assistant-bubble-user-foreground, var(--assistant-accent-foreground, var(--primary-foreground)));
}
[data-slot="assistant-pane"] [data-slot="chat-message-bubble"] a.text-primary {
  color: var(--assistant-link, var(--assistant-accent, var(--primary)));
}
[data-slot="assistant-composer"] [data-slot="chat-input"] > div:focus-within {
  border-color: color-mix(in oklab, var(--assistant-focus, var(--ring)) 64%, transparent);
  --tw-ring-color: color-mix(in oklab, var(--assistant-focus, var(--ring)) 24%, transparent);
}
`;
