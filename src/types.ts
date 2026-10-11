import type { ReactNode } from "react";

/* ------------------------------------------------------------------ wire types */

import type { CardBlock } from "./types-cards";

export type * from "./types-cards";

export type AssistantRole = "user" | "assistant" | "tool";

/** Who wrote a user-role line. `source: "system"` is Ada's own schedule (a task that came due). */
export interface AssistantSender {
  id: string;
  name: string;
  avatar_url?: string | null;
  source?: string;
  /** On a line from the schedule: why it spoke — `resume`, `unanswered`, `scheduled_task`… */
  reason?: string;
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

export interface AssistantQuestion {
  id: string;
  header: string;
  question: string;
  multi_select?: boolean;
  options: QuestionOption[];
  allow_other?: boolean;
}

export interface QuestionAnswer {
  selected: string[];
  other?: string;
}

export type QuestionAnswers = Record<string, QuestionAnswer>;

export interface QuestionsBlock {
  type: "questions";
  request_id: string;
  questions: AssistantQuestion[];
  answers?: QuestionAnswers | null;
  answered_at?: string | null;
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
}

export type StreamEvent =
  | { type: "conversation"; conversation_id: string }
  | { type: "user_message"; message: AssistantMessage }
  | { type: "text_delta"; delta: string }
  | { type: "assistant_message"; message: AssistantMessage }
  | { type: "tool_result"; message: AssistantMessage }
  | { type: "pending_approvals"; approvals: PendingApproval[] }
  | { type: "error"; message: string; code?: string }
  | { type: "done"; conversation_id?: string; pending_approvals?: PendingApproval[] };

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
}

export interface AssistantConfig {
  clientId: string;
  apiBaseUrl: string;
  getAccessToken: () => Promise<string | null | undefined> | string | null | undefined;
  /** Read on every send: where the person is. */
  getPageContext?: () => AssistantPageContext | null | undefined;
  /** The page's own operating guide for the assistant, below the platform's rules. */
  instructions?: string | (() => string);
  persona?: AssistantPersona;
  /** Ada's first words when nothing has been said yet (read at render). */
  opening?: AssistantOpening | (() => AssistantOpening | null | undefined);
  /** The event whose tasks the Tasks pill counts (the one on screen), read when tasks load. */
  getFocusEventId?: () => string | null | undefined;
  /** Open a route of the host app (a tab link in chat). */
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
}
