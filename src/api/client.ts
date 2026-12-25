import type {
  AssistantCapture,
  AssistantConfig,
  ConversationPayload,
  PlanPayload,
  QuestionAnswers,
  StreamEvent,
  TasksPayload,
} from "../types";
import { createSseParser } from "./sse";

export class AssistantApiError extends Error {
  status: number;
  payload?: Record<string, unknown>;

  constructor(message: string, status: number, payload?: Record<string, unknown>) {
    super(message);
    this.name = "AssistantApiError";
    this.status = status;
    this.payload = payload;
  }
}

export interface SendExtras {
  files?: File[];
  /** What the person pointed at on the page, sent with the message (its content is what the assistant reads). */
  captures?: AssistantCapture[];
  idempotencyKey?: string;
  /** This message answers a question card. */
  answers?: { messageId: string; requestId: string; answers: QuestionAnswers };
}

function detailOf(payload: Record<string, unknown> | undefined, status: number): string {
  const direct = payload && ((payload.detail as string) || (payload.message as string));
  if (typeof direct === "string" && direct.trim()) return direct;
  if (payload) {
    const fields = Object.entries(payload)
      .map(([field, value]) => {
        const text = Array.isArray(value) ? value.filter((v) => typeof v === "string").join(" ") : "";
        return text ? `${field}: ${text}` : "";
      })
      .filter(Boolean);
    if (fields.length) return fields.join("; ");
  }
  if (status === 401) return "You need to be signed in to talk to the assistant.";
  return `Something went wrong (${status}).`;
}

/**
 * The assistant's wire client. Every call carries the agent's client id (query parameter,
 * which the backend's middleware reads, and header) and the person's bearer token; the page
 * context and the page's guide ride on every message, read fresh at send time.
 */
export class AssistantApi {
  /** Reads the host's config at call time, so a changed token getter or page context is always the current one. */
  constructor(private readonly read: () => AssistantConfig) {}

  private get config(): AssistantConfig {
    return this.read();
  }

  private url(path: string): string {
    const base = this.config.apiBaseUrl.replace(/\/$/, "");
    const separator = path.includes("?") ? "&" : "?";
    return `${base}${path}${separator}client_id=${encodeURIComponent(this.config.clientId)}`;
  }

  private async headers(extra: Record<string, string> = {}): Promise<Record<string, string>> {
    const token = await this.config.getAccessToken();
    if (!token) throw new AssistantApiError("You need to be signed in to talk to the assistant.", 401);
    return { Authorization: `Bearer ${token}`, "X-Agent-Client-Id": this.config.clientId, ...extra };
  }

  private async request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const headers = await this.headers({ Accept: "application/json" });
    const hasBody = init.body !== undefined;
    if (hasBody) headers["Content-Type"] = "application/json";
    const response = await fetch(this.url(path), {
      method: init.method ?? (hasBody ? "POST" : "GET"),
      headers,
      body: hasBody ? JSON.stringify(init.body) : undefined,
    });
    let payload: Record<string, unknown> | undefined;
    try {
      payload = (await response.json()) as Record<string, unknown>;
    } catch {
      payload = undefined;
    }
    if (!response.ok) throw new AssistantApiError(detailOf(payload, response.status), response.status, payload);
    return (payload ?? {}) as T;
  }

  /** The page's contribution to a turn: its guide and where the person is. */
  pageBody(): Record<string, unknown> {
    const body: Record<string, unknown> = {};
    const instructions =
      typeof this.config.instructions === "function" ? this.config.instructions() : this.config.instructions;
    if (instructions && instructions.trim()) body.client_instructions = instructions.trim();
    try {
      const context = this.config.getPageContext?.();
      if (context && Object.keys(context).length > 0) body.page_context = context;
    } catch {
      // A throwing page-context hook must never block a message.
    }
    return body;
  }

  // -- the conversation ---------------------------------------------------------------

  conversation(beforeSeq?: number | null, limit = 30): Promise<ConversationPayload> {
    const query = new URLSearchParams({ limit: String(limit) });
    if (beforeSeq != null) query.set("before_seq", String(beforeSeq));
    if (this.config.conversationId) query.set("conversation", this.config.conversationId);
    return this.request(`/agent-mode/assistant/conversation/?${query.toString()}`);
  }

  /** A short-lived key to stream the microphone to live transcription; the provider's own key stays on the server. */
  transcribeSession(): Promise<{ client_secret: string; model: string; max_seconds: number; url?: string }> {
    return this.request("/agent-mode/transcribe/session/", { method: "POST", body: {} });
  }

  resume(): Promise<{ status: string; ran: boolean }> {
    return this.request("/agent-mode/assistant/resume/", { body: { ...this.pageBody(), ...this.named() } });
  }

  /** The chat the page named (`conversationId`), for a body; nothing for the one conversation. */
  private named(): { conversation_id?: string } {
    return this.config.conversationId ? { conversation_id: this.config.conversationId } : {};
  }

  async sendMessage(message: string, extras: SendExtras, onEvent: (event: StreamEvent) => void, signal?: AbortSignal) {
    const page = this.pageBody();
    let body: BodyInit;
    const headers = await this.headers({ Accept: "text/event-stream, application/json" });
    if (extras.files && extras.files.length > 0) {
      const form = new FormData();
      form.append("client_id", this.config.clientId);
      form.append("message", message);
      if (this.config.conversationId) form.append("conversation_id", this.config.conversationId);
      for (const file of extras.files) form.append("files", file, file.name);
      if (extras.idempotencyKey) form.append("idempotency_key", extras.idempotencyKey);
      if (typeof page.client_instructions === "string") form.append("client_instructions", page.client_instructions);
      if (page.page_context) form.append("page_context", JSON.stringify(page.page_context));
      if (extras.answers) form.append("question_answers", JSON.stringify(answersBody(extras.answers)));
      if (extras.captures?.length) form.append("captures", JSON.stringify(extras.captures));
      body = form;
    } else {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify({
        client_id: this.config.clientId,
        message,
        ...this.named(),
        ...(extras.idempotencyKey ? { idempotency_key: extras.idempotencyKey } : {}),
        ...(extras.answers ? { question_answers: answersBody(extras.answers) } : {}),
        ...(extras.captures?.length ? { captures: extras.captures } : {}),
        ...page,
      });
    }
    await this.stream("/agent-mode/chat/stream/", body, headers, onEvent, signal);
  }

  async resolveApproval(callId: string, approve: boolean, onEvent: (event: StreamEvent) => void) {
    const headers = await this.headers({ Accept: "text/event-stream, application/json", "Content-Type": "application/json" });
    // The turn carries on after the decision, so it takes the page it is on, as a message does.
    const body = JSON.stringify({ approve, client_id: this.config.clientId, ...this.pageBody() });
    await this.stream(`/agent-mode/approvals/${callId}/resolve/stream/`, body, headers, onEvent);
  }

  /** Finish a turn a reload cut off — the answer streams in. */
  async resumeTurn(conversationId: string, onEvent: (event: StreamEvent) => void) {
    const headers = await this.headers({ Accept: "text/event-stream, application/json", "Content-Type": "application/json" });
    const body = JSON.stringify({ client_id: this.config.clientId, ...this.pageBody() });
    await this.stream(`/agent-mode/conversations/${conversationId}/resume/stream/`, body, headers, onEvent);
  }

  private async stream(
    path: string,
    body: BodyInit,
    headers: Record<string, string>,
    onEvent: (event: StreamEvent) => void,
    signal?: AbortSignal,
  ) {
    const response = await fetch(this.url(path), { method: "POST", headers, body, signal });
    if (!response.ok || !response.body) {
      let payload: Record<string, unknown> | undefined;
      try {
        payload = (await response.json()) as Record<string, unknown>;
      } catch {
        payload = undefined;
      }
      throw new AssistantApiError(detailOf(payload, response.status), response.status || 0, payload);
    }
    const parser = createSseParser(onEvent);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.push(decoder.decode(value, { stream: true }));
    }
    parser.end();
  }

  // -- plan and tasks ----------------------------------------------------------------

  tasks(eventId?: string | null): Promise<TasksPayload> {
    const query = eventId ? `?event=${encodeURIComponent(eventId)}` : "";
    return this.request(`/agent-mode/assistant/tasks/${query}`);
  }

  completeTask(taskId: string): Promise<{ status: string }> {
    return this.request(`/agent-mode/assistant/tasks/${taskId}/complete/`, { method: "POST", body: {} });
  }

  /** "Look now" on a result notice: the result is seen; the answer says which thread to open. */
  lookTask(taskId: string): Promise<{ status: string; thread_id: string | null; then_message: string }> {
    return this.request(`/agent-mode/assistant/tasks/${taskId}/look/`, { method: "POST", body: {} });
  }

  plan(eventId?: string | null): Promise<PlanPayload> {
    const query = eventId ? `?event=${encodeURIComponent(eventId)}` : "";
    return this.request(`/agent-mode/assistant/plan/${query}`);
  }

  // -- realtime ----------------------------------------------------------------------

  async socketUrl(conversationId: string): Promise<string | null> {
    const token = await this.config.getAccessToken();
    if (!token) return null;
    const base = this.config.apiBaseUrl.replace(/\/$/, "").replace(/^http/, "ws");
    const params = new URLSearchParams({ client_id: this.config.clientId, token });
    return `${base}/ws/agent-mode/conversations/${conversationId}/?${params.toString()}`;
  }
}

function answersBody(answers: NonNullable<SendExtras["answers"]>) {
  return { answers: answers.answers, message_id: answers.messageId, request_id: answers.requestId };
}
