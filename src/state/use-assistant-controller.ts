"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { AssistantApi, AssistantApiError, type SendExtras } from "../api/client";
import { AssistantRealtime } from "../api/realtime";
import type {
  AssistantCapture,
  AssistantConfig,
  AssistantMessage,
  QuestionAnswers,
  RealtimeEvent,
  StreamEvent,
  TasksPayload,
} from "../types";
import { initialMessages, messagesReducer } from "./messages";

export interface AssistantController {
  /** The wire client, for parts that talk to the backend themselves (live dictation). */
  api: AssistantApi;
  ready: boolean;
  busy: boolean;
  /** What answers the person's last message is held by the server for the host to release: it is not unanswered. */
  answerHeld: boolean;
  /** The conversation could not be loaded: show that, and `retry`, rather than a first-visit greeting. */
  loadFailed: boolean;
  retry: () => void;
  error: string | null;
  messages: AssistantMessage[];
  streaming: string;
  /** This turn's answer is on screen and nothing else is running: the turn is only closing. */
  answered: boolean;
  approvals: ReturnType<typeof messagesReducer>["approvals"];
  hasMore: boolean;
  /** How many times the conversation has been read whole — what such a read brings is history. */
  loads: number;
  /**
   * Read the conversation again — after the host wrote into it without the assistant (a scripted
   * opening). What it brings is drawn as history: no entrance, no scroll through it.
   */
  reload: () => Promise<void>;
  tasks: TasksPayload | null;
  draft: string;
  setDraft: (text: string) => void;
  focusSignal: number;
  /** Resolves `false` when the message did not go through (refused, or the connection never delivered it). */
  send: (text: string, extras?: Omit<SendExtras, "idempotencyKey">) => Promise<boolean | void>;
  /**
   * Send a message of the person's again, without a second copy of it: a bubble marked "Not sent" goes again under its
   * own key with what it was first sent with (an answer to a card stays that answer); a message the server kept but
   * never answered goes again under the key it was kept with, which the server answers instead of posting it twice.
   */
  resend: (message: AssistantMessage) => Promise<boolean | void>;
  answer: (message: AssistantMessage, requestId: string, answers: QuestionAnswers, text: string) => Promise<boolean | void>;
  resolveApproval: (callId: string, approve: boolean) => Promise<void>;
  loadOlder: () => Promise<void>;
  refreshTasks: () => Promise<void>;
  completeTask: (taskId: string) => Promise<void>;
  /** "Look now" on a result notice: marks the result seen and refreshes the lists. */
  lookTask: (taskId: string) => Promise<void>;
  compose: (text: string) => void;
  focusComposer: () => void;
  dismissError: () => void;
  /** What the person pointed at on the page, waiting in the composer to go with their next message. */
  captures: AssistantCapture[];
  addCapture: (capture: AssistantCapture) => void;
  updateCapture: (id: string, patch: Partial<AssistantCapture>) => void;
  removeCapture: (id: string) => void;
  clearCaptures: () => void;
}

const BLOCKS_THAT_CHANGE_DATA = new Set(["tasks_changed", "plan_changed"]);

/** How often the open text card's conversation is read again — cheap, and only while that card is the newest line. */
export const TEXT_CARD_POLL_MS = 4000;

/** The newest message is Ada's text card ("I replied YES"), still waiting for a reply that comes by phone. */
export function hasOpenTextCard(messages: AssistantMessage[]): boolean {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "assistant") return false;
  return (last.blocks ?? []).some((block) => {
    const shape = block as { type?: string; state?: string; replies?: { primary?: { label?: string } | null } | null };
    // A "working" card (the wait for the founders) is rewritten in place by the server when its answer lands.
    if (shape.type === "working") return shape.state === "working";
    return shape.type === "sms" && Boolean(shape.replies?.primary?.label);
  });
}
/** The most captures that wait in the composer at once (the backend keeps as many with a message). */
export const MAX_CAPTURES = 4;

function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Waits between the boot's resume attempts. The resume is what opens a link's first turn (its setup): one that
 *  failed on a server blip left the person facing an empty chat, and their first words reached the model with no
 *  setup at all (production, 2026-10-15). A refusal (4xx) is final; a 5xx or a dropped connection is tried again. */
export const RESUME_RETRY_MS = [1500, 4000];

/**
 * Waits between a message's silent attempts (owner, 2026-10-25): a send that failed on a blip — a dropped connection,
 * a 5xx, a timeout, a throttle, the turn stopping on the server — is sent again under the SAME key, which the server
 * keeps once, with nothing on screen but "Sending…". About five seconds in all; only then is "Not sent" shown.
 */
export const SEND_RETRY_MS = [700, 1600, 2700];

/**
 * A refusal the person should read: the server answered and said no, for a reason (a 4xx with its words — a field it
 * would not take, no access, a conflict). Sending the same thing again would only be refused again. A dropped
 * connection, a 5xx, a timeout (408/425) and a throttle (429) are not: those are tried again in silence.
 */
export function isMeaningfulRefusal(caught: unknown): boolean {
  if (!(caught instanceof AssistantApiError)) return false;
  const status = Number(caught.status) || 0;
  if (status < 400 || status >= 500) return false;
  return status !== 408 && status !== 425 && status !== 429;
}

/** Why one attempt at a message did not go through, and whether trying again in silence can help. */
type AttemptFailure = { message: string; retry: boolean };

export async function resumeWithRetry<T>(call: () => Promise<T>, cancelled: () => boolean, waits = RESUME_RETRY_MS): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await call();
    } catch (caught) {
      const status = caught instanceof AssistantApiError ? caught.status : 0;
      const retryable = status === 0 || status >= 500;
      if (!retryable || attempt >= waits.length || cancelled()) throw caught;
      await new Promise((resolve) => setTimeout(resolve, waits[attempt]));
    }
  }
}

/**
 * Everything the assistant does, as one hook: the ONE conversation (loaded, then kept live by
 * the stream and the socket), sending, approvals, the Tasks the person sees, and the composer's
 * draft so a page can put words in it ("Ask Ada"). An assistant has one conversation and the server
 * decides which — except a chat the server itself named for a page (`config.conversationId`, a club's
 * invitation page), which a change of reloads like a change of agent.
 */
export function useAssistantController(config: AssistantConfig): AssistantController {
  const configRef = useRef(config);
  configRef.current = config;
  // One client per agent, backend and named chat; every other setting is read through the ref at call time.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuilt only when the agent, backend or named chat changes
  const api = useMemo(
    () => new AssistantApi(() => configRef.current),
    [config.clientId, config.apiBaseUrl, config.conversationId],
  );

  const [state, dispatch] = useReducer(messagesReducer, initialMessages);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  // Read synchronously by send and resolveApproval: a callback drawn in an earlier render (the
  // switch card, after its wait) must still see a turn that started since.
  const busyRef = useRef(false);
  // Her answer to this turn is on screen and nothing else is running: the turn is only closing. The live bubble stays
  // away then — drawn again under her answer it flashed "Thinking… 2s" and jumped (2026-10-15).
  const [answered, setAnswered] = useState(false);
  const markBusy = useCallback((next: boolean) => {
    busyRef.current = next;
    setBusy(next);
    if (next) setAnswered(false);
  }, []);
  const [loadFailed, setLoadFailed] = useState(false);
  // The server holds what answers the person's last message until the host asks for it (`answer_held`): not a silence.
  const [answerHeld, setAnswerHeld] = useState(false);
  const [bootNonce, setBootNonce] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TasksPayload | null>(null);
  const [draft, setDraft] = useState("");
  const [focusSignal, setFocusSignal] = useState(0);
  const conversationId = useRef<string | null>(null);
  const oldestSeq = useRef<number | null>(null);

  // Only the latest answer counts: a switch between dinners asks twice, and the first can land last.
  const tasksAsked = useRef(0);
  const refreshTasks = useCallback(async () => {
    const mine = ++tasksAsked.current;
    try {
      const answer = await api.tasks(configRef.current.getFocusEventId?.() ?? null);
      if (mine === tasksAsked.current) setTasks(answer);
    } catch {
      // The pill keeps its last count; tasks are a view, never a blocker.
    }
  }, [api]);

  // What waits for the person's yes, read back from the server — after a turn nobody typed (it
  // arrives over the socket, which carries messages, not approvals) and after a refused send.
  const refreshApprovals = useCallback(async () => {
    try {
      const payload = await api.conversation(undefined, 1);
      dispatch({ type: "approvals", approvals: payload.pending_approvals ?? [] });
    } catch {
      // The next load catches up.
    }
  }, [api]);

  const noticeChanges = useCallback(
    (message: AssistantMessage) => {
      const kinds = new Set((message.blocks ?? []).map((block) => block.type));
      if ([...kinds].some((kind) => BLOCKS_THAT_CHANGE_DATA.has(kind))) {
        void refreshTasks();
        configRef.current.onDataChanged?.(kinds.has("plan_changed") ? "plan" : "tasks");
      }
    },
    [refreshTasks],
  );

  // Once a turn ends the page is told something may have changed — by a tool she ran, or by a tap on her card that
  // the server answered itself — whether or not an approval card was involved (production, 2026-10-15: a post
  // approved through the chat stayed "waiting" on its tab). The page's check is one light read.
  // `sink`: a message's own attempt — an error the server streams is noted there (the attempt is tried again in
  // silence) rather than shown at once.
  const onStream = useCallback(
    (clientKey: string | null, sink?: { error: string | null; kept: boolean }) => (event: StreamEvent) => {
      switch (event.type) {
        case "conversation":
          conversationId.current = event.conversation_id;
          break;
        case "user_message":
          if (sink) sink.kept = true;
          if (clientKey) dispatch({ type: "confirm", clientKey, message: event.message });
          else dispatch({ type: "upsert", messages: [event.message] });
          break;
        case "text_delta":
          setAnswered(false);
          dispatch({ type: "delta", text: event.delta });
          break;
        case "assistant_message":
          dispatch({ type: "stream_end" });
          dispatch({ type: "upsert", messages: [event.message] });
          // An answer — unless it is a call to a tool, which she is about to run.
          setAnswered(!(event.message.tool_calls ?? []).length);
          break;
        case "tool_result":
          setAnswered(false);
          dispatch({ type: "upsert", messages: [event.message] });
          noticeChanges(event.message);
          break;
        case "pending_approvals":
          dispatch({ type: "approvals", approvals: event.approvals });
          break;
        case "error":
          if (sink) {
            sink.error = event.message || "The message did not go through.";
            break;
          }
          setError(event.message);
          if (clientKey) dispatch({ type: "failed", clientKey });
          void refreshApprovals();
          break;
        case "done":
          setAnswerHeld(Boolean(event.answer_held));
          dispatch({ type: "stream_end" });
          dispatch({ type: "approvals", approvals: event.pending_approvals ?? [] });
          configRef.current.onDataChanged?.("write");
          break;
      }
    },
    [noticeChanges, refreshApprovals],
  );

  const loadConversation = useCallback(async () => {
    const payload = await api.conversation();
    conversationId.current = payload.conversation_id;
    setAnswerHeld(Boolean(payload.answer_held));
    oldestSeq.current = payload.oldest_seq ?? null;
    dispatch({
      type: "loaded",
      messages: payload.messages ?? [],
      hasMore: Boolean(payload.has_more),
      oldestSeq: payload.oldest_seq ?? null,
      approvals: payload.pending_approvals ?? [],
    });
    return payload;
  }, [api]);

  // Boot: the conversation, a turn a reload cut off, then the status line after an absence.
  useEffect(() => {
    let cancelled = false;
    let realtime: AssistantRealtime | null = null;
    (async () => {
      try {
        const payload = await loadConversation();
        if (cancelled) return;
        setLoadFailed(false);
        setReady(true);
        void refreshTasks();
        realtime = new AssistantRealtime(api, payload.conversation_id, (event) => onRealtime(event), payload.conversation?.last_seq ?? 0);
        void realtime.connect();
        if (payload.resumable) {
          markBusy(true);
          try {
            await api.resumeTurn(payload.conversation_id, onStream(null));
          } finally {
            markBusy(false);
          }
        } else {
          markBusy(true);
          try {
            const resumed = await resumeWithRetry(() => api.resume(), () => cancelled);
            if (resumed?.ran && !cancelled) await loadConversation();
          } catch {
            // No status line this time — the conversation is still there.
          } finally {
            markBusy(false);
          }
        }
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "The assistant could not be reached.");
          setLoadFailed(true);
          setReady(true);
        }
      }
    })();

    function onRealtime(event: RealtimeEvent) {
      if (event.type === "message" || event.type === "message_edited") {
        const message = (event as { message: AssistantMessage }).message;
        dispatch({ type: "upsert", messages: [message] });
        noticeChanges(message);
        if (message.role === "assistant" && message.tool_calls?.length && !busyRef.current) void refreshApprovals();
      } else if (event.type === "sync") {
        dispatch({ type: "upsert", messages: (event as { messages: AssistantMessage[] }).messages ?? [] });
      } else if (event.type === "message_deleted") {
        dispatch({ type: "deleted", id: String((event as { message_id: string }).message_id) });
      }
    }

    return () => {
      cancelled = true;
      realtime?.close();
    };
  }, [api, bootNonce, loadConversation, markBusy, noticeChanges, onStream, refreshApprovals, refreshTasks]);

  // A text card is open ("I replied YES"): the person answers on their phone, and the server writes what follows
  // outside any turn. The socket carries it, but a socket that never opened or silently dropped leaves the card
  // live until a press (owner, 2026-10-22). So while that card is the newest thing, the conversation is read again
  // every few seconds — merged, never replacing — paused on a hidden tab, and over the moment the card is gone.
  const waitingForText = useMemo(() => hasOpenTextCard(state.messages), [state.messages]);
  useEffect(() => {
    if (!waitingForText || !ready) return;
    let stopped = false;
    const tick = async () => {
      if (stopped || busyRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const payload = await api.conversation(undefined, 12);
        // An edit that emptied a card's blocks arrives without the key: said as none, as the socket's edit is.
        if (!stopped && !busyRef.current) {
          dispatch({ type: "upsert", messages: (payload.messages ?? []).map((message) => ({ blocks: [], ...message })) });
        }
      } catch {
        // The next tick, or the socket, catches up.
      }
    };
    const timer = setInterval(() => void tick(), TEXT_CARD_POLL_MS);
    const onVisible = () => void tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [api, ready, waitingForText]);

  /** After a cut stream: the conversation as the server has it. When it kept the message, a turn the cut killed is
   *  finished (`resumable`) and a turn still running answers through the realtime channel — either way the message
   *  went through. False when the server never got it. */
  const recoverCutTurn = useCallback(
    async (clientKey: string): Promise<boolean> => {
      try {
        const payload = await loadConversation();
        const kept = (payload.messages ?? []).some((message) => message.idempotency_key === clientKey);
        if (!kept) return false;
        if (payload.resumable) await api.resumeTurn(payload.conversation_id, onStream(null));
        return true;
      } catch {
        return false;
      }
    },
    [api, loadConversation, onStream],
  );

  /** What each message of this page was sent with, by its key: a retry sends exactly the same thing again. */
  const sentWith = useRef(new Map<string, { content: string; extras: Omit<SendExtras, "idempotencyKey"> }>());

  /**
   * One message on its way, under one key, until it goes through or plainly cannot: a blip (a dropped connection, a
   * 5xx, a timeout, a throttle, a turn that stopped on the server) is tried again in silence after `SEND_RETRY_MS`,
   * with the same key, so the server keeps it once whatever happens. A refusal with its reason (`isMeaningfulRefusal`)
   * is shown at once. Only when every attempt failed is the bubble marked "Not sent".
   */
  const deliver = useCallback(
    async (clientKey: string, content: string, extras: Omit<SendExtras, "idempotencyKey">, waits = SEND_RETRY_MS) => {
      let failure: AttemptFailure = { message: "The message did not go through.", retry: true };
      for (let attempt = 0; attempt <= waits.length; attempt += 1) {
        if (attempt > 0) {
          await new Promise((resolve) => setTimeout(resolve, waits[attempt - 1]));
          dispatch({ type: "stream_end" });
        }
        const sink = { error: null as string | null, kept: false };
        try {
          await api.sendMessage(content, { ...extras, idempotencyKey: clientKey }, onStream(clientKey, sink));
          if (!sink.error) return true;
          // Refused before it was kept (too long, a write waiting for a yes, no such conversation…): its reason is the
          // answer, shown at once. Stopped after it was kept: the message is stored under its key, and sending it again
          // finishes the turn rather than posting it twice.
          failure = { message: sink.error, retry: sink.kept };
          if (!sink.kept) break;
        } catch (caught) {
          if (isMeaningfulRefusal(caught)) {
            failure = { message: (caught as Error).message, retry: false };
            break;
          }
          // The connection dropped mid-answer: the message was very likely kept and its turn may still be running.
          // Ask the conversation before trying again — it had, and the answer came on the next turn (2026-10-14).
          if (!(caught instanceof AssistantApiError) && (await recoverCutTurn(clientKey))) return true;
          failure = {
            message: caught instanceof AssistantApiError ? caught.message : "The message did not go through.",
            retry: true,
          };
        }
      }
      dispatch({ type: "failed", clientKey });
      setError(failure.message);
      // Refused because a write waits for a yes the page never drew: draw it now.
      void refreshApprovals();
      return false;
    },
    [api, onStream, recoverCutTurn, refreshApprovals],
  );

  const send = useCallback<AssistantController["send"]>(
    async (text, extras = {}) => {
      const content = text.trim();
      if ((!content && !extras.files?.length) || busyRef.current) return false;
      markBusy(true);
      setError(null);
      const clientKey = newKey();
      sentWith.current.set(clientKey, { content, extras });
      dispatch({
        type: "optimistic",
        message: {
          id: `local-${clientKey}`,
          client_key: clientKey,
          role: "user",
          content,
          created_at: new Date().toISOString(),
          seq: null,
          ...(extras.captures?.length ? { captures: extras.captures } : {}),
        },
      });
      try {
        return await deliver(clientKey, content, extras);
      } finally {
        dispatch({ type: "stream_end" });
        markBusy(false);
      }
    },
    [deliver, markBusy],
  );

  const resend = useCallback<AssistantController["resend"]>(
    async (message) => {
      if (busyRef.current) return false;
      // A bubble that never went through: the same bubble, the same key, the same answer to the same card.
      const pendingKey = message.client_key;
      const key = pendingKey ?? message.idempotency_key;
      if (!key) return send(message.content);
      const kept = pendingKey ? sentWith.current.get(pendingKey) : undefined;
      markBusy(true);
      setError(null);
      if (pendingKey) dispatch({ type: "retrying", clientKey: pendingKey });
      try {
        // A message the server kept but never answered is sent again under the key it was kept with: the server finds
        // it and runs its turn, rather than posting the words a second time.
        return await deliver(key, kept?.content ?? message.content, kept?.extras ?? {});
      } finally {
        dispatch({ type: "stream_end" });
        markBusy(false);
      }
    },
    [deliver, markBusy, send],
  );

  const answer = useCallback<AssistantController["answer"]>(
    (message, requestId, answers, text) => send(text, { answers: { messageId: message.id, requestId, answers } }),
    [send],
  );

  const resolveApproval = useCallback(
    async (callId: string, approve: boolean) => {
      if (busyRef.current) return;
      markBusy(true);
      setError(null);
      // Off the list at once; the stream then sets the server's own list, which may already
      // hold the next write the continued turn proposed — so nothing here may overwrite it.
      dispatch({ type: "approval_resolved", id: callId });
      try {
        await api.resolveApproval(callId, approve, onStream(null));
        if (approve) configRef.current.onDataChanged?.("write");
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "That did not go through.");
        // It may still be waiting on the server: read the list back rather than lose the card.
        void loadConversation().catch(() => undefined);
      } finally {
        markBusy(false);
      }
    },
    [api, loadConversation, markBusy, onStream],
  );

  const loadOlder = useCallback(async () => {
    if (!state.hasMore || oldestSeq.current == null) return;
    const payload = await api.conversation(oldestSeq.current);
    oldestSeq.current = payload.oldest_seq ?? null;
    dispatch({
      type: "older",
      messages: payload.messages ?? [],
      hasMore: Boolean(payload.has_more),
      oldestSeq: payload.oldest_seq ?? null,
    });
  }, [api, state.hasMore]);

  const completeTask = useCallback(
    async (taskId: string) => {
      await api.completeTask(taskId);
      await refreshTasks();
      configRef.current.onDataChanged?.("tasks");
    },
    [api, refreshTasks],
  );

  const lookTask = useCallback(
    async (taskId: string) => {
      try {
        await api.lookTask(taskId);
      } catch {
        // Not marked: the result stays "ready" in Tasks, which is the safe side.
      }
      await refreshTasks();
      configRef.current.onDataChanged?.("tasks");
    },
    [api, refreshTasks],
  );

  // While the assistant has background work running, the lists are read again every half
  // minute, so the countdown under her name and the Tasks panel follow the work without a turn.
  const backgroundRunning = (tasks?.counts.background_running ?? 0) > 0;
  useEffect(() => {
    if (!backgroundRunning) return;
    const timer = window.setInterval(() => void refreshTasks(), 30_000);
    return () => window.clearInterval(timer);
  }, [backgroundRunning, refreshTasks]);

  const reload = useCallback(async () => {
    try {
      await loadConversation();
    } catch {
      // The socket and the next read catch up; the page is not blocked on it.
    }
  }, [loadConversation]);

  // At most a handful wait at once: each is read in full by the assistant.
  const [captures, setCaptures] = useState<AssistantCapture[]>([]);
  const addCapture = useCallback((capture: AssistantCapture) => {
    setCaptures((current) => [...current, capture].slice(-MAX_CAPTURES));
    setFocusSignal((value) => value + 1);
  }, []);
  const updateCapture = useCallback((id: string, patch: Partial<AssistantCapture>) => {
    setCaptures((current) => current.map((capture) => (capture.id === id ? { ...capture, ...patch } : capture)));
  }, []);
  const removeCapture = useCallback((id: string) => setCaptures((current) => current.filter((capture) => capture.id !== id)), []);
  const clearCaptures = useCallback(() => setCaptures([]), []);

  const compose = useCallback((text: string) => {
    setDraft(text);
    setFocusSignal((value) => value + 1);
  }, []);

  const focusComposer = useCallback(() => setFocusSignal((value) => value + 1), []);

  return {
    api,
    ready,
    busy,
    answerHeld,
    loadFailed,
    retry: () => {
      setError(null);
      setLoadFailed(false);
      setReady(false);
      setBootNonce((value) => value + 1);
    },
    error,
    messages: state.messages,
    streaming: state.streaming,
    answered,
    approvals: state.approvals,
    hasMore: state.hasMore,
    loads: state.loads,
    reload,
    tasks,
    draft,
    setDraft,
    focusSignal,
    send,
    resend,
    answer,
    resolveApproval,
    loadOlder,
    refreshTasks,
    completeTask,
    lookTask,
    compose,
    focusComposer,
    dismissError: () => setError(null),
    captures,
    addCapture,
    updateCapture,
    removeCapture,
    clearCaptures,
  };
}
