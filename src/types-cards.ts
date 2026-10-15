/**
 * The display cards the assistant draws in the conversation — the demo's chat elements
 * (`Country-Club-Persona-Demos.html`: what we know, my prediction, the offer, earnings, a
 * member list, the upload, and the replies under each step), in this design system.
 *
 * A card is a block on a tool message (`show_profile`, `show_facts`, `show_offer`,
 * `show_earnings`, `show_people`, `request_upload`, `offer_replies` on the backend). Every
 * card may carry `replies`: one primary reply and a few secondary ones, drawn under it where
 * the person's own message would appear; tapping one sends its text as their message. A
 * reply with `action: "compose"` opens the composer with its text instead ("Add a note").
 */

export interface CardReply {
  label: string;
  /** What is sent as the person's message; the label when left out. */
  text?: string;
  /** `send` (default) sends the text; `compose` puts it in the composer for them to finish; `open` opens `url` in a
   *  new tab and spends nothing — they come back and answer the card. */
  action?: "send" | "compose" | "open";
  /** The page `open` goes to. */
  url?: string;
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

/** Earnings or profit: one amount, a comparison across choices, how it adds up, the fine print. */
export interface EarningsBlock {
  type: "earnings";
  label: string;
  amount: string;
  note?: string;
  compare?: { label: string; value: string; caption?: string; picked?: boolean }[];
  strip?: { items: { label: string; value: string }[]; total: { label: string; value: string } };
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

export type CardBlock = ProfileBlock | FactsBlock | OfferBlock | EarningsBlock | PeopleBlock | UploadBlock | RepliesBlock;
