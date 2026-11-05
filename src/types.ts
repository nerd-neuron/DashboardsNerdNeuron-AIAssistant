/* ------------------------------------------------------------------ wire types */

import type { ReactNode } from "react";

import type { CardBlock } from "./types-cards";

export type * from "./types-cards";

export type AssistantRole = "user" | "assistant" | "tool";

/**
 * Who wrote a user-role line. `source: "system"` is neither the person nor Ada: her own schedule (a task that came
 * due), or something that happened on the person's computer (`reason: "event"`).
 */
export interface AssistantSender {
  id: string;
  name: string;
  avatar_url?: string | null;
  source?: string;
  /**
   * On a system line: why it spoke — `resume`, `unanswered`, `entry`, `scheduled_task`… — or `event`, something that
   * happened ("Password set", "LinkedIn connected"), its label the line's `content`.
   */
  reason?: string;
  /** On an event: `done` — it happened; `attention` — it needs the person ("LinkedIn needs you"). */
  tone?: "done" | "attention";
}

export interface AssistantAttachment {
  id: string;
  filename: string;
  format: string;
  size_bytes?: number;
  url?: string | null;
}

export interface ToolCall {
  id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
}

export interface TableBlock {
  type: "table";
  tool_name: string;
  columns: string[];
  rows: Record<string, unknown>[];
  row_count: number;
  truncated?: boolean;
}

export interface DocumentBlock {
  type: "document";
  document_id: string;
  filename: string;
  format: string;
  title?: string;
  size_bytes?: number;
  download_url?: string | null;
  preview?: string;
}

export interface QuestionOption {
  label: string;
  description?: string;
  /** The assistant's recommendation: drawn first with a mark. */
  recommended?: boolean;
  /** Ticked when the card opens — a pre-filled answer the person confirms or changes. */
  selected?: boolean;
}

/** A question whose answer is typed, and what kind: it decides the keyboard, autofill and what is enough to send. */
export type QuestionInput =
  | "tel"
  | "code"
  | "zip"
  | "email"
  | "text"
  | "number"
  | "url"
  | "signature"
  | "text_area"
  /** A LinkedIn profile: the field carries a fixed `linkedin.com/in/` and keeps only the handle, whatever is pasted. */
  | "linkedin";

/**
 * What the signing line needs (`input: "signature"`): the name to match and the words above the field. The card
 * signs by itself when the typed name is complete — the answer it sends is that name — so `expected_name` is the
 * account holder's own, which the backend compares against with the same rule (`match: "name"`).
 */
export interface SignatureSpec {
  expected_name: string;
  first_name?: string;
  /** What is being signed: "Credit agreement". */
  document?: string;
  /** One line under it: "$8,000 buys $8,000 of credit for 12 months". */
  detail?: string;
  /** The only rule so far: case, accents, spacing and curly punctuation never matter. */
  match?: "name";
  /** The quiet button under the field ("Not now") and what it means ("Sign it later on your Contract tab"). */
  later_label?: string;
  later_hint?: string;
}

/**
 * A longer free-text answer (`input: "text_area"`): a field of two to three lines whose placeholder rotates through
 * `examples`. Without this payload the question is drawn as a plain typed field, so a backend ahead of the dashboard
 * (or the other way round) breaks nothing.
 */
export interface TextAreaSpec {
  /** 2–6 short example sentences, each shown in turn as the placeholder while the field is empty. */
  examples: string[];
  /** The field's height when empty and with one line: 2. It grows to `max_rows`, then scrolls. */
  min_rows?: number;
  max_rows?: number;
  /** How long each example stays: 2500. */
  rotate_ms?: number;
  /** The most that can be typed: 600. A counter shows only near it. */
  max_chars?: number;
  /** The button: "Continue". */
  submit_label?: string;
  /** A quiet link under the field; none when null or absent. */
  skip_label?: string | null;
  /** False: the button works on an empty field and sends the skip label (or "Skipped") as the answer. */
  required?: boolean;
  /**
   * A pre-filled answer — what the assistant already understood from something said earlier. The field opens with it
   * (so Continue is ready at once) and the person confirms it as it is or edits it. Absent or empty: an empty field.
   */
  value?: string | null;
}

export interface AssistantQuestion {
  id: string;
  header: string;
  question: string;
  multi_select?: boolean;
  options: QuestionOption[];
  allow_other?: boolean;
  /** What the type-in chip says ("Type your number"); "Add" when absent. */
  other_label?: string;
  /** The type-in field's hint ("+1 408 555 0100"); "Your answer…" when absent. */
  other_placeholder?: string;
  /**
   * The answer is typed: the card opens on a real field with Send, and its options ("Skip for now") become small
   * links under it. Without it, typing is the dashed "+ Add" chip after the options.
   */
  input?: QuestionInput;
  /** With `input: "signature"`: the signing line's details. Without it that input is drawn as a plain typed field. */
  signature?: SignatureSpec;
  /** With `input: "text_area"`: the multi-line field's details. Without it that input is drawn as a plain typed field. */
  text_area?: TextAreaSpec;
  /**
   * The question may be left: a quiet button with this label ("Skip") beside Continue, which answers
   * `{ selected: [skip_label] }` and says the label as the person's message. None when null or absent. A `text_area`
   * question that has its own `text_area.skip_label` keeps that one. Drawn on a card of one question.
   */
  skip_label?: string | null;
}

export interface QuestionAnswer {
  selected: string[];
  /** The person's one own answer — a one-choice card, a typed field. On a multi-select card: `others` joined with ", ". */
  other?: string;
  /** A multi-select card's own entries (at most {@link MAX_OWN_ANSWERS}). `other` carries them joined, for an older backend. */
  others?: string[];
}

/** How many answers of their own a person may add to one multi-select question. */
export const MAX_OWN_ANSWERS = 5;
/** The longest one of those entries. */
export const MAX_OWN_ANSWER_LENGTH = 80;

export type QuestionAnswers = Record<string, QuestionAnswer>;

export interface QuestionsBlock {
  type: "questions";
  request_id: string;
  questions: AssistantQuestion[];
  answers?: QuestionAnswers | null;
  answered_at?: string | null;
}

/**
 * Where the person is in a scripted setup, on every step's message: drawn above the message's words as a slim header
 * ("Step 3 of 7 · Products", "Question 2 of 4" and a bar), and pinned at the top of the conversation while the newest
 * message of hers carries one.
 */
export interface ProgressBlock {
  type: "progress";
  /** 1-based index of the current section; 0 when the flow has no sections. */
  step: number;
  /** How many sections; 0 when none. */
  steps: number;
  /** The current section's title ("Products"). */
  title?: string;
  /** Every section's title, in order (as many as `steps`). */
  labels?: string[];
  /** 1-based question within the section — or within the whole flow when `steps` is 0. */
  question?: number;
  /** How many questions in that section (or the whole flow). */
  questions?: number;
  /** Overall completion, 0–100. */
  percent: number;
}

/** A per-turn checklist (`update_tasks`): the steps of the work in front of the person right now. */
export interface ChecklistBlock {
  type: "tasks";
  tasks: { title: string; status: "pending" | "in_progress" | "done" }[];
}

/** An event the assistant offers to move to (`propose_event_switch`). */
export interface FocusSwitchBlock {
  /** True when the card opens a thread the assistant just made (open_thread), not an existing one. */
  new_thread?: boolean;
  type: "focus_switch";
  request_id: string;
  from: { id: string; title: string } | null;
  to: { id: string; title: string; date: string | null; city: string };
  reason: string;
  then_message: string;
}

/** The plan's task lists changed — the Tasks pill refetches. */
export interface TasksChangedBlock {
  type: "tasks_changed";
  tasks: AssistantTask[];
}

export interface PlanChangedBlock {
  type: "plan_changed";
  scope: string;
}

export type AssistantBlock =
  | TableBlock
  | DocumentBlock
  | QuestionsBlock
  | ProgressBlock
  | ChecklistBlock
  | FocusSwitchBlock
  | ResultNoticeBlock
  | TasksChangedBlock
  | PlanChangedBlock
  | CardBlock
  | { type: string; [key: string]: unknown };

export interface AssistantMessage {
  id: string;
  role: AssistantRole;
  content: string;
  created_at: string;
  seq?: number | null;
  blocks?: AssistantBlock[];
  tool_calls?: ToolCall[];
  tool_name?: string;
  tool_call_id?: string;
  sender?: AssistantSender;
  /** The event this message was about. */
  event_id?: string;
  attachments?: AssistantAttachment[];
  /** What the person pointed at on the page when they wrote this message (a user message only). */
  captures?: AssistantCapture[];
  deleted?: boolean;
  /** The key the sender's client sent it with (the server echoes it on the sender's own messages). */
  idempotency_key?: string;
  /** Client-only: an optimistic bubble not yet confirmed by the server. */
  client_key?: string;
  /**
   * Client-only: the React key the message is drawn under. A confirmed message keeps the key of
   * the optimistic bubble it replaced, so the bubble is never unmounted and redrawn.
   */
  render_key?: string;
  failed?: boolean;
}

export interface PendingApproval {
  id: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  created_at: string;
}

export interface ConversationPayload {
  conversation_id: string;
  conversation: { id: string; last_seq: number };
  messages: AssistantMessage[];
  has_more: boolean;
  oldest_seq?: number | null;
  pending_approvals?: PendingApproval[];
  resumable?: boolean;
  /**
   * The person's last message is answered by the page, not by a turn: the server holds what comes next until the host
   * asks for it (the dashboard's hand-off). Their message is not "unanswered" then — no "Ask again".
   */
  answer_held?: boolean;
}

export type StreamEvent =
  | { type: "conversation"; conversation_id: string }
  | { type: "user_message"; message: AssistantMessage }
  | { type: "text_delta"; delta: string }
  | { type: "assistant_message"; message: AssistantMessage }
  | { type: "tool_result"; message: AssistantMessage }
  | { type: "pending_approvals"; approvals: PendingApproval[] }
  | { type: "error"; message: string; code?: string }
  | { type: "done"; conversation_id?: string; pending_approvals?: PendingApproval[]; answer_held?: boolean };

export type RealtimeEvent =
  | { type: "message"; message: AssistantMessage }
  | { type: "message_edited"; message: AssistantMessage }
  | { type: "message_deleted"; message_id: string }
  | { type: "text_delta"; message_id: string; delta: string }
  | { type: "sync"; messages: AssistantMessage[]; last_seq: number }
  | { type: "approval_state"; call_id: string; state: string }
  | { type: string; [key: string]: unknown };

/* ------------------------------------------------------------------ plan and tasks */

export type AdaTaskStatus = "in_progress" | "scheduled" | "waiting" | "blocked" | "done";
export type PersonTaskStatus = "open" | "done" | "skipped";

export type TaskMode = "foreground" | "background";

export interface AssistantTask {
  id: string;
  owner: "ada" | "person";
  scope: string;
  /** The thread the task is tagged with; null for a person-level task. */
  thread_id: string | null;
  /** Tagged with the thread on screen when the list was read. */
  in_focus: boolean;
  event_title: string;
  title: string;
  why: string;
  status: AdaTaskStatus | PersonTaskStatus;
  /** Short work happens in the conversation; long work runs in the background with an estimate. */
  mode: TaskMode;
  estimated_minutes: number | null;
  started_at: string | null;
  /** When the background work is expected to be done (started + estimate). */
  expected_at: string | null;
  remaining_seconds: number | null;
  progress_note: string;
  progress_percent: number | null;
  result_ready_at: string | null;
  result_noticed_at: string | null;
  capsule: { request?: string; inputs?: Record<string, unknown>; done_when?: string; on_result?: string };
  due_at: string | null;
  run_at: string | null;
  done_when: string;
  how_to: string;
  waiting_on: string;
  result: string;
  next_step: string;
  updated_at: string | null;
}

export interface TasksPayload {
  ada: AssistantTask[];
  person: AssistantTask[];
  counts: {
    open_person: number;
    ada_in_progress: number;
    ada_waiting: number;
    ada_scheduled: number;
    ada_done_7d: number;
    /** Background work running now, and results finished but not yet looked at. */
    background_running: number;
    results_ready: number;
  };
  /** What the header draws under the assistant's name: the work running, and results waiting. */
  running: AssistantTask[];
  ready: AssistantTask[];
}

/** A background task finished: "Ready: … · Look now / Later". Never changes the subject. */
export interface ResultNoticeBlock {
  type: "result_notice";
  task_id: string;
  title: string;
  result: string;
  thread: { id: string; title: string } | null;
  then_message: string;
  ready_at: string;
}

export interface PlanPayload {
  person: { body: string; updated_at: string } | null;
  event: { body: string; status: string; updated_at: string } | null;
}

/* ------------------------------------------------------------------ pointing at the page */

/** A rectangle on the screen, in CSS pixels. */
export interface CaptureRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One thing inside a selection: a table row with its columns, a card, a heading, or loose text. */
export interface CaptureItem {
  kind: "row" | "card" | "heading" | "text";
  /** A row's cells by column header; a card's labelled values. */
  fields?: Record<string, string>;
  text?: string;
  /** The page's own id for it, where the page gives one (`data-agent-id`, `data-offer`, …). */
  ref?: string;
}

/** A section of the page the selection covers — `data-section` / `data-agent-label` on the page. */
export interface CaptureSection {
  key?: string;
  title: string;
  items: CaptureItem[];
}

/**
 * Part of the page the person pointed at: a right-click drag over the page. The assistant reads its
 * content — the tab, the sections, the rows and their values — not its pixels; the thumbnail is only there
 * so the person sees what they are sending.
 */
export interface AssistantCapture {
  id: string;
  /** What the chip says: "Members · 3 rows". */
  label: string;
  page?: string;
  tab?: { key: string; title?: string } | null;
  sections: CaptureSection[];
  /** Everything readable inside, in reading order, capped. */
  text: string;
  region: CaptureRegion;
  /** A small JPEG of the area, as a data URL: drawn for the person, never shown to the model. */
  thumbnail?: string | null;
  taken_at: string;
}

/** Pointing at the page: where it works and what the page adds to each capture. */
export interface CaptureConfig {
  /** The part of the page that can be pointed at. The assistant's own pane never can. */
  root: () => HTMLElement | null;
  /** Where the person is, added to each capture: the tab and the page. */
  context?: () => { page?: string; tab?: { key: string; title?: string } | null } | null | undefined;
  /** Off without removing the config (default on). */
  enabled?: boolean;
}

/* ------------------------------------------------------------------ configuration */

/** What the page tells the assistant with every message: where the person is. */
export type AssistantPageContext = Record<string, unknown> & {
  page?: string;
  route?: string;
  /** The event (or thread) on screen — the assistant's focus. `thread_id` is the thread's own id. */
  focus?: { type: "event"; id: string; title?: string; thread_id?: string } | null;
};

/** Ada's first words on a first visit, before anything was said. */
export interface AssistantOpening {
  message: string;
  /** A card under the message — e.g. the person's profile, to confirm who they are. */
  card?: ReactNode;
  /** Tap-to-send replies; the first is the recommended one. */
  replies?: { label: string; message: string }[];
}

export interface AssistantPersona {
  name?: string;
  tagline?: string;
  /** A short portrait clip; muted, played inline once. */
  videoUrl?: string;
  posterUrl?: string;
}

export interface FocusSwitchTarget {
  id: string;
  title: string;
  /** Present only when accepting a focus-switch card; absent for ordinary task navigation. */
  confirmationRequestId?: string;
}

/** What a host's own card is told about the message it sits in. */
export interface BlockContext {
  messageId: string;
  /** The assistant is mid-turn: the card should not send. */
  disabled: boolean;
  /** Something the person said came after this message: its card is answered. */
  settled: boolean;
  /** The person's message, as if typed. */
  send: (text: string) => Promise<boolean | void>;
}

export interface AssistantConfig {
  clientId: string;
  apiBaseUrl: string;
  /**
   * A chat other than the person's one conversation with this assistant — their chat on a club's invitation page,
   * as the server named it. Loaded, resumed and written to instead; the server answers with the one conversation
   * for any id that is not the caller's own such chat. Leave it out everywhere else.
   */
  conversationId?: string;
  getAccessToken: () => Promise<string | null | undefined> | string | null | undefined;
  /** Read on every send: where the person is. */
  getPageContext?: () => AssistantPageContext | null | undefined;
  /** The page's own operating guide for the assistant, below the platform's rules. */
  instructions?: string | (() => string);
  persona?: AssistantPersona;
  /**
   * Drawn beside the assistant's name, on its chip under the portrait: the page's own control there — an account
   * button that opens the person's details and Log out. Read at render.
   */
  nameAction?: ReactNode | (() => ReactNode);
  /** Ada's first words when nothing has been said yet (read at render). */
  opening?: AssistantOpening | (() => AssistantOpening | null | undefined);
  /** The event whose tasks the Tasks pill counts (the one on screen), read when tasks load. */
  getFocusEventId?: () => string | null | undefined;
  /**
   * Open a route of the host app: a `link` card or a `navigate` reply, always a path from the app's root. Without it
   * the browser goes there, which reloads the page.
   */
  onNavigate?: (href: string) => void;
  /**
   * Move to another event after the person accepted a switch card. Resolve once the page is
   * there, so the assistant's next message carries the new focus.
   */
  onFocusSwitch?: (target: FocusSwitchTarget) => Promise<void> | void;
  /** Called after the assistant changed something (a write ran, tasks or the plan changed). */
  onDataChanged?: (reason: "write" | "tasks" | "plan") => void;
  /** A human label for a tool the assistant used, for the activity line ("Reading your guest list"). */
  describeTool?: (toolName: string, args: Record<string, unknown>) => string | null | undefined;
  /** A human label for an approval ("Send 38 invitations from Sara"). */
  describeApproval?: (approval: PendingApproval) => string | null | undefined;
  /** Offer dictation when the browser supports it (default true). */
  dictation?: boolean;
  /** Offer attachments (default true). */
  attachments?: boolean;
  /**
   * Draw a card the library does not know (a block whose `type` is the host's own, such as a sponsor's lists card).
   * Return nothing to draw nothing. `send` is the person speaking: a tap on the card's button is their message.
   */
  renderBlock?: (block: AssistantBlock, context: BlockContext) => ReactNode | null | undefined;
  /**
   * Pointing at the page: a right-click drag over `capture.root` draws a box, and on release what is inside
   * joins the composer, unsent — several may wait there. A left click while dragging cancels.
   */
  capture?: CaptureConfig;
}
