/**
 * The display cards the assistant draws in the conversation — the demo's chat elements
 * (`Country-Club-Persona-Demos.html`: what we know, my prediction, the offer, earnings, a
 * member list, the upload, and the replies under each step), and the dinner club's own
 * (`hero`, `sms`, `link`: the opening promise beside the host's portrait, the text she was
 * just sent, a tap through to a page), in this design system.
 *
 * A card is a block on a tool message (`show_profile`, `show_facts`, `show_offer`,
 * `show_earnings`, `show_people`, `request_upload`, `offer_replies` on the backend) or on an
 * assistant line the backend wrote itself. Every card but `link` may carry `replies`: one
 * primary reply and a few secondary ones, drawn under it where the person's own message would
 * appear; tapping one sends its text as their message. A reply with `action: "compose"` opens
 * the composer with its text instead ("Add a note"); `open` and `navigate` go to a page and
 * spend nothing. A `link` card is only a way to a page: it never speaks for the person.
 */

export interface CardReply {
  label: string;
  /** What is sent as the person's message; the label when left out. */
  text?: string;
  /** `send` (default) sends the text; `compose` puts it in the composer for them to finish; `open` opens `url` in a
   *  new tab and spends nothing — they come back and answer the card; `navigate` opens `href`, a page of this app,
   *  and spends nothing either. */
  action?: "send" | "compose" | "open" | "navigate";
  /** The page `open` goes to. */
  url?: string;
  /** The app's own page `navigate` goes to: a path from its root ("/club"), never another site. */
  href?: string;
}

/** A button that opens a page in a new tab: "Add to Chrome", "Connect your bank". */
export interface CardLink {
  label: string;
  url: string;
}

export interface CardReplies {
  primary: CardReply;
  secondary?: CardReply[];
}

export interface CardPerson {
  name: string;
  title?: string;
  company?: string;
  /** "Since 2024 · Advises banks on getting AI through model risk" — one line under the title. */
  detail?: string;
  avatar_url?: string | null;
}

export interface CardOrganization {
  name: string;
  about?: string;
  detail?: string;
  logo_url?: string | null;
}

export interface CareerStep {
  title: string;
  company?: string;
  years?: string;
}

/** "What we know": who the person is, their organization, and where they were before. */
export interface ProfileBlock {
  type: "profile";
  label?: string;
  note?: string;
  person: CardPerson;
  organization?: CardOrganization;
  career?: CareerStep[];
  replies?: CardReplies;
}

export interface FactRow {
  title: string;
  text?: string;
  chips?: string[];
  logos?: { name: string; logo_url?: string | null }[];
  /** The row that says what it means for them, set apart at the end. */
  highlight?: boolean;
  /** A page this row sends them to, drawn as a button that opens it in a new tab. */
  link?: CardLink;
}

/** "My prediction", a brief, targeting criteria: labelled rows of facts, chips and logos. */
export interface FactsBlock {
  type: "facts";
  label?: string;
  note?: string;
  title?: string;
  rows: FactRow[];
  replies?: CardReplies;
}

/** An offer or invitation: who hosts, the dinner, what it includes, what it costs. */
export interface OfferBlock {
  type: "offer";
  label?: string;
  note?: string;
  host?: CardPerson;
  headline: string;
  detail?: string;
  includes?: { title: string; text?: string }[];
  costs?: { label: string; value: string }[];
  fine_print?: string;
  replies?: CardReplies;
}

/**
 * Earnings or profit: one amount, a comparison across choices, how it adds up, what is behind it, the fine print.
 * Without `amount` the comparison is the figure, and `label` is the card's eyebrow above it.
 */
export interface EarningsBlock {
  type: "earnings";
  label: string;
  amount?: string;
  note?: string;
  compare?: { label: string; value: string; caption?: string; rooms?: string; picked?: boolean }[];
  strip?: { items: { label: string; value: string }[]; total: { label: string; value: string } };
  /** What the figures rest on, as checked lines: "End to end — the people, the venue, invitations". */
  points?: { title: string; text?: string }[];
  fine_print?: string;
  replies?: CardReplies;
}

/** A few people, as name, title and company: profiles from an upload, a pool, a team. */
export interface PeopleBlock {
  type: "people";
  label: string;
  note?: string;
  people: CardPerson[];
  counts?: string[];
  more?: number;
  replies?: CardReplies;
}

/** A request for a file: a drop zone with what is enough, what is better, and the assurances. */
export interface UploadBlock {
  type: "upload";
  title: string;
  hint?: string;
  enough?: string;
  better?: string;
  assurances?: string[];
  /** The `accept` of the file input, e.g. ".csv,.xlsx". */
  accept?: string;
  replies?: CardReplies;
}

/** Replies on their own, under the assistant's words. */
export interface RepliesBlock extends CardReplies {
  type: "replies";
}

/** The opening of a flow: what it promises, beside the portrait of the person it is for ("Your dinner club"). */
export interface HeroBlock {
  type: "hero";
  /** The small eyebrow above the headline. */
  kicker?: string;
  /** Lines break where it says "\n". */
  headline: string;
  person?: { name: string; caption?: string; avatar_url?: string | null };
  points?: string[];
  /** A small line at the foot of the dark panel ("Powered by Country.Club"). */
  footer?: string;
  replies?: CardReplies;
}

/** A text message the person was just sent, drawn as it looks on their phone. Plain text, its line breaks kept. */
export interface SmsBlock {
  type: "sms";
  /** Who it is from: "Country Club". Its first letter is the avatar. */
  sender: string;
  number?: string;
  /** "Now": drawn as "Text message · Now". */
  time?: string;
  messages: { from: "them" | "me"; text: string }[];
  note?: string;
  replies?: CardReplies;
}

/**
 * A tap through to a page: "ai.country.club · Open". `href` is a page of this app (the host's router opens it);
 * `url` is another site, opened in a new tab. It never sends a message and never spends the cards around it.
 */
export interface LinkBlock {
  type: "link";
  title: string;
  text?: string;
  /** `computer`, `club`, `calendar`, `messages`, `linkedin` or `link`; anything else draws `link`. */
  icon?: string;
  href?: string;
  url?: string;
  /** What the action says; "Open" when left out. */
  label?: string;
}

/**
 * Work in progress: a calm card while something the assistant started runs in the background ("Matching you with
 * founders for your goal"). `hints` are short phases that say what is being looked at, never a number or a result.
 * It is replaced, not updated: when the answer lands the assistant writes the answer as its next message and this
 * one settles into a quiet line. `state: "retry"` is the same card when the work did not finish: `text` says so
 * and `replies` carries the way to try again.
 */
export interface WorkingBlock {
  type: "working";
  title: string;
  hints?: string[];
  state?: "working" | "retry";
  text?: string;
  replies?: CardReplies;
}

/** Three bounded introductory cards. Copy and figures are supplied by the backend. */
export interface CuratorIntroBlock {
  type: "curator_intro";
  step: "network" | "brand" | "earn";
  kicker: string;
  title: string;
  tiles: { title: string; text: string }[];
  days?: { day: string; title: string }[];
  example?: { label: string; text: string };
  chain?: string[];
  range?: { value: string; caption: string }[];
  note?: string;
  footer?: string;
  replies?: CardReplies;
}

export type CardBlock =
  | CuratorIntroBlock
  | ProfileBlock
  | FactsBlock
  | OfferBlock
  | EarningsBlock
  | PeopleBlock
  | UploadBlock
  | RepliesBlock
  | HeroBlock
  | SmsBlock
  | LinkBlock
  | WorkingBlock;
