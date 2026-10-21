// Real-browser harness for the assistant's motion: the whole pane against a scripted backend (fetch) and a scripted
// OpenAI realtime socket (WebSocket). Built by e2e/build.mjs, driven by e2e/run.mjs.
import { createRoot } from "react-dom/client";

import { AssistantPane, AssistantProvider } from "../src/index";

const q = new URLSearchParams(location.search);
const WORDS =
  (q.get("answer") ??
    "Sure. Here is a **short plan**: first we confirm the venue, then we invite the guests, and finally we send the reminders so everybody arrives on time. If you want, I can also draft the agenda for the evening.").split(" ");
const history = [
  { id: "h1", role: "user", content: "Hello Ada", created_at: "2026-10-19T10:00:00Z", seq: 1 },
  { id: "h2", role: "assistant", content: "Hi! How can I help with the dinner today?", created_at: "2026-10-19T10:00:05Z", seq: 2 },
];

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url.includes("/assistant/conversation/")) {
    return json({ conversation_id: "c1", conversation: { id: "c1", last_seq: 2 }, messages: history, has_more: false });
  }
  if (url.includes("/chat/stream/")) {
    const sent = JSON.parse(String(init?.body ?? "{}"));
    const enc = new TextEncoder();
    const body = new ReadableStream({
      async start(controller) {
        const send = (event: object) => controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`));
        const now = new Date().toISOString();
        send({ type: "conversation", conversation_id: "c1" });
        send({ type: "user_message", message: { id: "u-new", role: "user", content: sent.message, created_at: now, seq: 3, idempotency_key: sent.idempotency_key } });
        await new Promise((r) => setTimeout(r, Number(q.get("think") ?? 600)));
        // Network-sized lumps, not word by word: 3-6 words each, every 90 ms.
        for (let i = 0; i < WORDS.length; ) {
          const n = 3 + (i % 4);
          send({ type: "text_delta", delta: `${WORDS.slice(i, i + n).join(" ")}${i + n < WORDS.length ? " " : ""}` });
          i += n;
          await new Promise((r) => setTimeout(r, 90));
        }
        send({ type: "assistant_message", message: { id: "a-new", role: "assistant", content: WORDS.join(" "), created_at: new Date().toISOString(), seq: 4 } });
        send({ type: "done" });
        controller.close();
      },
    });
    return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
  }
  if (url.includes("/transcribe/session/")) return json({ client_secret: "x", model: "m", max_seconds: 300 });
  if (url.includes("/tasks")) return json({ counts: { background_running: 0, open: 0, done: 0 }, ada: [], person: [], background: [] });
  if (url.includes("/plan")) return json({});
  if (url.includes("/resume")) return json({ status: "success", ran: false });
  return realFetch(input, init);
};

// A scripted realtime socket: says SPEECH one word at a time, revising one earlier word half-way.
const SPEECH = (q.get("speech") ?? "I would like to plan a dinner for twelve people next Thursday evening please").split(" ");
class FakeSocket {
  static OPEN = 1;
  readyState = 0;
  committed = false;
  spoken = 0;
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.();
      let i = 0;
      const speak = () => {
        if (i >= SPEECH.length || this.readyState !== 1 || this.committed) return;
        const delta = `${i ? " " : ""}${SPEECH[i]}`;
        this.onmessage?.({ data: JSON.stringify({ type: "conversation.item.input_audio_transcription.delta", delta }) });
        i += 1;
        this.spoken = i;
        setTimeout(speak, Number(q.get("gap") ?? 260));
      };
      setTimeout(speak, 200);
    }, 50);
  }
  send(data: string) {
    if (JSON.parse(data).type === "input_audio_buffer.commit") {
      this.committed = true;
      setTimeout(() => this.onmessage?.({ data: JSON.stringify({ type: "conversation.item.input_audio_transcription.completed", transcript: SPEECH.slice(0, this.spoken).join(" ") }) }), Number(q.get("final") ?? 80));
    }
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
}
(FakeSocket as unknown as { OPEN: number }).OPEN = 1;
Object.assign(FakeSocket, { CONNECTING: 0, CLOSING: 2, CLOSED: 3 });
(window as unknown as { WebSocket: unknown }).WebSocket = FakeSocket;

createRoot(document.getElementById("root") as HTMLElement).render(
  <AssistantProvider
    config={{ clientId: "agm_test", apiBaseUrl: "http://api.test", getAccessToken: () => "t", dictation: true }}
  >
    <div style={{ height: "100dvh", position: "relative" }}>
      <AssistantPane variant="stage" tasks={false} />
    </div>
  </AssistantProvider>,
);
