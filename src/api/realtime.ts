import type { RealtimeEvent } from "../types";
import type { AssistantApi } from "./client";

/**
 * The conversation's live channel: turns nobody typed (a scheduled task, work that came back
 * later) arrive here while the page is open. Reconnects with backoff, and on every (re)open
 * asks for what it missed since the last `seq` it saw, so a sleeping laptop catches up.
 */
export class AssistantRealtime {
  private socket: WebSocket | null = null;
  private closed = false;
  private retries = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastSeq: number;

  constructor(
    private readonly api: AssistantApi,
    private readonly conversationId: string,
    private readonly onEvent: (event: RealtimeEvent) => void,
    lastSeq = 0,
  ) {
    this.lastSeq = lastSeq;
  }

  async connect(): Promise<void> {
    if (this.closed || typeof WebSocket === "undefined") return;
    let base: string | null;
    try {
      base = await this.api.socketUrl(this.conversationId);
    } catch {
      base = null;
    }
    // Closed while the token was being read (the pane unmounted): open nothing.
    if (this.closed) return;
    // No token right now (a laptop waking, a refresh in flight): try again later rather than
    // leaving the conversation without live updates for the rest of the visit.
    if (!base) {
      this.reconnect();
      return;
    }
    const url = `${base}&last_seq=${this.lastSeq}`;
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.reconnect();
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      this.retries = 0;
      this.send({ action: "sync", last_seq: this.lastSeq });
    };
    socket.onmessage = (raw) => {
      if (this.closed) return;
      let event: RealtimeEvent;
      try {
        event = JSON.parse(String(raw.data)) as RealtimeEvent;
      } catch {
        return;
      }
      this.track(event);
      this.onEvent(event);
    };
    socket.onclose = () => {
      if (!this.closed) this.reconnect();
    };
    socket.onerror = () => {
      try {
        socket.close();
      } catch {
        /* closing a broken socket */
      }
    };
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    try {
      this.socket?.close();
    } catch {
      /* already closed */
    }
    this.socket = null;
  }

  private send(payload: Record<string, unknown>): void {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(payload));
  }

  private track(event: RealtimeEvent): void {
    if (event.type === "message" || event.type === "message_edited") {
      const seq = (event as { message?: { seq?: number | null } }).message?.seq;
      if (typeof seq === "number" && seq > this.lastSeq) this.lastSeq = seq;
    }
    if (event.type === "sync" && typeof (event as { last_seq?: number }).last_seq === "number") {
      this.lastSeq = Math.max(this.lastSeq, (event as { last_seq: number }).last_seq);
    }
  }

  private reconnect(): void {
    if (this.closed) return;
    const delay = Math.min(30_000, 1_000 * 2 ** this.retries);
    this.retries += 1;
    this.timer = setTimeout(() => void this.connect(), delay);
  }
}
