import type { AssistantMessage, PendingApproval } from "../types";

/**
 * The conversation on screen, as one pure reducer: server messages merged by id (the same
 * message can arrive from the stream, the socket and a refetch), kept in `seq` order, plus
 * the text of the answer being streamed and the approvals waiting on the person.
 */
export interface MessagesState {
  messages: AssistantMessage[];
  /** Text of the assistant reply being streamed, before its message is final. */
  streaming: string;
  approvals: PendingApproval[];
  hasMore: boolean;
  oldestSeq: number | null;
  /** How many times the conversation has been read whole. What a read brings is history, not news. */
  loads: number;
}

export const initialMessages: MessagesState = {
  messages: [],
  streaming: "",
  approvals: [],
  hasMore: false,
  oldestSeq: null,
  loads: 0,
};

export type MessagesAction =
  | { type: "loaded"; messages: AssistantMessage[]; hasMore: boolean; oldestSeq: number | null; approvals: PendingApproval[] }
  | { type: "older"; messages: AssistantMessage[]; hasMore: boolean; oldestSeq: number | null }
  | { type: "upsert"; messages: AssistantMessage[] }
  | { type: "optimistic"; message: AssistantMessage }
  | { type: "confirm"; clientKey: string; message: AssistantMessage }
  | { type: "failed"; clientKey: string }
  /** A failed bubble is being sent again, under the same key: it says "Sending…" once more, and stays the one bubble. */
  | { type: "retrying"; clientKey: string }
  | { type: "delta"; text: string }
  | { type: "stream_end" }
  | { type: "approvals"; approvals: PendingApproval[] }
  | { type: "approval_resolved"; id: string }
  | { type: "deleted"; id: string };

function order(a: AssistantMessage, b: AssistantMessage): number {
  const seqA = a.seq ?? Number.MAX_SAFE_INTEGER;
  const seqB = b.seq ?? Number.MAX_SAFE_INTEGER;
  if (seqA !== seqB) return seqA - seqB;
  return a.created_at.localeCompare(b.created_at);
}

/**
 * The optimistic bubble a server message is the confirmed copy of, if any. The same message
 * arrives by two routes — the turn's stream and the conversation's socket — and either may
 * be first; whichever is, it must take the bubble's place rather than stand beside it (the
 * person saw their "Hello" twice, then one vanish). By the key the client sent it with, or —
 * from a server that does not echo the key — by identical text.
 */
function pendingCopy(current: AssistantMessage[], message: AssistantMessage): AssistantMessage | undefined {
  if (message.role !== "user" || isSystemLine(message)) return undefined;
  const pending = current.filter((item) => item.client_key && !item.failed);
  if (message.idempotency_key) return pending.find((item) => item.client_key === message.idempotency_key);
  const text = message.content.trim();
  return pending.find((item) => item.content.trim() === text);
}

/** Merge server messages in: by id, newest copy wins, optimistic bubbles kept until confirmed. */
export function merge(current: AssistantMessage[], incoming: AssistantMessage[]): AssistantMessage[] {
  let rest = current;
  const arriving: AssistantMessage[] = [];
  for (const message of incoming) {
    if (!message?.id) continue;
    const copyOf = rest.some((item) => item.id === message.id) ? undefined : pendingCopy(rest, message);
    if (copyOf) {
      rest = rest.filter((item) => item !== copyOf);
      arriving.push({ ...message, render_key: copyOf.render_key ?? copyOf.id });
    } else {
      arriving.push(message);
    }
  }
  const byId = new Map(rest.map((message) => [message.id, message]));
  for (const message of arriving) byId.set(message.id, { ...byId.get(message.id), ...message });
  return [...byId.values()].sort(order);
}

export function messagesReducer(state: MessagesState, action: MessagesAction): MessagesState {
  switch (action.type) {
    case "loaded":
      return {
        ...state,
        messages: merge(
          state.messages.filter((message) => message.client_key),
          action.messages,
        ),
        hasMore: action.hasMore,
        oldestSeq: action.oldestSeq,
        approvals: action.approvals,
        loads: state.loads + 1,
      };
    case "older":
      return {
        ...state,
        messages: merge(state.messages, action.messages),
        hasMore: action.hasMore,
        oldestSeq: action.oldestSeq,
      };
    case "upsert":
      return { ...state, messages: merge(state.messages, action.messages) };
    case "optimistic":
      return { ...state, messages: [...state.messages, { render_key: action.message.id, ...action.message }] };
    case "confirm": {
      // The stream's copy: matched to its bubble by the key this client sent, whatever it carries.
      const bubble = state.messages.find((message) => message.client_key === action.clientKey);
      const already = state.messages.find((message) => message.id === action.message.id);
      const confirmed = { ...action.message, render_key: already?.render_key ?? bubble?.render_key ?? bubble?.id };
      return {
        ...state,
        messages: merge(
          state.messages.filter((message) => message.client_key !== action.clientKey),
          [confirmed],
        ),
      };
    }
    case "failed":
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.client_key === action.clientKey ? { ...message, failed: true } : message,
        ),
      };
    case "retrying":
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.client_key === action.clientKey && message.failed ? { ...message, failed: false } : message,
        ),
      };
    case "delta":
      return { ...state, streaming: state.streaming + action.text };
    case "stream_end":
      return { ...state, streaming: "" };
    case "approvals":
      return { ...state, approvals: action.approvals };
    case "approval_resolved":
      return { ...state, approvals: state.approvals.filter((approval) => approval.id !== action.id) };
    case "deleted":
      return { ...state, messages: state.messages.filter((message) => message.id !== action.id) };
    default:
      return state;
  }
}

/** The system's own lines: turns the schedule ran, shown as a quiet note rather than a person. */
export function isSystemLine(message: AssistantMessage): boolean {
  return message.role === "user" && message.sender?.source === "system";
}

/**
 * A system line saying something happened on the person's computer — "Password set", "LinkedIn connected". Drawn as a
 * badge in the middle; like every system line it is never the person speaking, so it spends no card and answers
 * nothing.
 */
export function isSystemEvent(message: AssistantMessage): boolean {
  return isSystemLine(message) && message.sender?.reason === "event";
}

/**
 * The person's own last message, when nothing answered it — a turn that failed, or never ran.
 * Lines from the schedule are skipped; anything the assistant said after it means it was answered.
 * Returns its index, or -1.
 */
export function unansweredIndex(messages: AssistantMessage[]): number {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.deleted || isSystemLine(message)) continue;
    return message.role === "user" && !message.client_key ? index : -1;
  }
  return -1;
}

/** Question cards not yet answered, newest first — the one the composer answers. */
export function openQuestionMessage(messages: AssistantMessage[]): AssistantMessage | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "user" && !isSystemLine(message)) return null;
    const block = message.blocks?.find((item) => item.type === "questions") as
      | { type: "questions"; answers?: unknown }
      | undefined;
    if (block && !block.answers) return message;
  }
  return null;
}
