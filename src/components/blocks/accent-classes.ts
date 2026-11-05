/**
 * The cards' brand colours as whole Tailwind classes, each reading the library's theme variable (`src/theme.ts`) and
 * falling back to the kit token the card used before — so with no theme every class computes exactly what the kit's
 * own class did. Written out in full (never built by interpolation) because the host's Tailwind finds classes by
 * scanning this package's dist for whole strings.
 *
 * Why they exist: a brand whose kit `--primary` and `--brand` are one colour (IRL Lab: both its signal orange) drew a
 * card's eyebrow, ticks and total in that orange on paper (2.9:1), and the hero band's kicker in that orange on that
 * orange (1:1). Through the theme they are the assistant's accent (ink there) and its highlight.
 */

/** Text and icons in the accent: a card's eyebrow, its ticks, a total, the upload arrow. Was `text-primary`. */
export const ACCENT_TEXT = "text-[var(--assistant-accent,var(--primary))]";
/** A band or tile filled with the accent (the hero, the offer, a link's icon). Was `bg-primary`. */
export const ACCENT_BG = "bg-[var(--assistant-accent,var(--primary))]";
/** The accent at 80%: the hero portrait's name plate. Was `bg-primary/80`. */
export const ACCENT_BG_80 = "bg-[color-mix(in_oklab,var(--assistant-accent,var(--primary))_80%,transparent)]";
/** The accent at 10%: the "Recommended" chip's ground. Was `bg-primary/10`. */
export const ACCENT_BG_10 = "bg-[color-mix(in_oklab,var(--assistant-accent,var(--primary))_10%,transparent)]";
/** The accent at 6%: a picked option's ground. Was `bg-primary/6`. */
export const ACCENT_BG_6 = "bg-[color-mix(in_oklab,var(--assistant-accent,var(--primary))_6%,transparent)]";
/** A picked option's edge and ring, and a typed answer's chip edge on hover. Were `border-primary`, `ring-primary`,
 *  `hover:border-primary/32`, `hover:border-primary/24`. */
export const ACCENT_BORDER = "border-[var(--assistant-accent,var(--primary))]";
export const ACCENT_RING = "ring-[color:var(--assistant-accent,var(--primary))]";
export const ACCENT_BORDER_HOVER_32 = "hover:border-[color-mix(in_oklab,var(--assistant-accent,var(--primary))_32%,transparent)]";
export const ACCENT_BORDER_HOVER_24 = "hover:border-[color-mix(in_oklab,var(--assistant-accent,var(--primary))_24%,transparent)]";
/** The dot inside a picked radio. Was `bg-primary-foreground`. */
export const ON_ACCENT_BG = "bg-[var(--assistant-accent-foreground,var(--primary-foreground))]";
/** Text on the accent, and its quieter steps. Were `text-primary-foreground`, `/85`, `/80`, `/70`, `/60`. */
export const ON_ACCENT = "text-[var(--assistant-accent-foreground,var(--primary-foreground))]";
export const ON_ACCENT_85 = "text-[color-mix(in_oklab,var(--assistant-accent-foreground,var(--primary-foreground))_85%,transparent)]";
export const ON_ACCENT_80 = "text-[color-mix(in_oklab,var(--assistant-accent-foreground,var(--primary-foreground))_80%,transparent)]";
export const ON_ACCENT_70 = "text-[color-mix(in_oklab,var(--assistant-accent-foreground,var(--primary-foreground))_70%,transparent)]";
export const ON_ACCENT_60 = "text-[color-mix(in_oklab,var(--assistant-accent-foreground,var(--primary-foreground))_60%,transparent)]";
/** The accent's foreground at 10%: the portrait's ground before the picture loads. Was `bg-primary-foreground/10`. */
export const ON_ACCENT_BG_10 = "bg-[color-mix(in_oklab,var(--assistant-accent-foreground,var(--primary-foreground))_10%,transparent)]";
/** The highlight ON the accent: the hero's kicker and ticks, a link tile's icon. Was `text-brand`. */
export const HIGHLIGHT_TEXT = "text-[var(--assistant-highlight,var(--brand))]";
/** The brand's light (the gold): the step the person is on, in the setup's progress bar. */
export const ATTENTION_BG = "bg-[var(--assistant-attention,var(--brand,#c9a227))]";
/** The same light lifted on a dark page, where the kit's dark `--brand` (a deep bronze) all but disappears in a 3px line. */
export const ATTENTION_BG_DARK_LIFT = "dark:bg-[color-mix(in_oklab,var(--assistant-attention,var(--brand,#c9a227))_68%,white)]";
/** A link in a card's own words. Was `text-primary`. */
export const LINK_TEXT = "text-[var(--assistant-link,var(--assistant-accent,var(--primary)))]";
