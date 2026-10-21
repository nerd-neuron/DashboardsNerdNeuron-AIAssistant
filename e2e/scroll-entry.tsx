// Harness for scrolling to a tall answer: the pane over a long history, a scripted stream. `?people=N` makes the
// answer carry a card of N people (tall), `?words=N` streams an answer of N words, `?think=ms` delays it.
import { createRoot } from "react-dom/client";

import { AssistantPane, AssistantProvider } from "../src/index";

const q = new URLSearchParams(location.search);
const at = (n: number) => `2026-10-19T10:${String(n).padStart(2, "0")}:00Z`;
const history: object[] = [];
for (let i = 0; i < 8; i++) {
  history.push({ id: `u${i}`, role: "user", content: `Question number ${i + 1}`, created_at: at(i * 2), seq: i * 2 + 1 });
  history.push({ id: `a${i}`, role: "assistant", content: `Answer number ${i + 1}, a sentence long enough to take a line or two on a phone.`, created_at: at(i * 2 + 1), seq: i * 2 + 2 });
}
const N = Number(q.get("people") ?? 0);
const WORDS = Number(q.get("words") ?? 12);
const text = `${q.get("lead") ?? "For your dinners, these are the goals I think you have. Tell me which fit."} ${Array.from({ length: WORDS }, (_, i) => `w${i}`).join(" ")}`;
const blocks = N
  ? [{ type: "people", label: "Goals", people: Array.from({ length: N }, (_, i) => ({ name: `Person ${i + 1}`, headline: `Founder of club ${i + 1}` })), replies: { primary: { label: "Continue" } } }]
  : [];

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url.includes("/assistant/conversation/")) return json({ conversation_id: "c1", conversation: { id: "c1", last_seq: 16 }, messages: history, has_more: false });
  if (url.includes("/chat/stream/")) {
    const sent = JSON.parse(String(init?.body ?? "{}"));
    const enc = new TextEncoder();
    const body = new ReadableStream({
      async start(controller) {
        const send = (event: object) => controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`));
        send({ type: "conversation", conversation_id: "c1" });
        send({ type: "user_message", message: { id: "u-new", role: "user", content: sent.message, created_at: new Date().toISOString(), seq: 17, idempotency_key: sent.idempotency_key } });
        await new Promise((r) => setTimeout(r, Number(q.get("think") ?? 500)));
        const words = text.split(" ");
        for (let i = 0; i < words.length; i += 4) {
          send({ type: "text_delta", delta: `${words.slice(i, i + 4).join(" ")} ` });
          await new Promise((r) => setTimeout(r, Number(q.get("gap") ?? 60)));
        }
        send({ type: "assistant_message", message: { id: "a-new", role: "assistant", content: text, blocks, created_at: new Date().toISOString(), seq: 18 } });
        send({ type: "done" });
        controller.close();
      },
    });
    return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
  }
  if (url.includes("/tasks")) return json({ counts: { background_running: 0, open: 0, done: 0 }, ada: [], person: [], background: [] });
  if (url.includes("/plan")) return json({});
  if (url.includes("/resume")) return json({ status: "success", ran: false });
  return realFetch(input, init);
};

createRoot(document.getElementById("root") as HTMLElement).render(
  <AssistantProvider config={{ clientId: "agm_test", apiBaseUrl: "http://api.test", getAccessToken: () => "t" }}>
    <div style={{ height: "100dvh", position: "relative" }}>
      <AssistantPane variant="stage" tasks={false} />
    </div>
  </AssistantProvider>,
);
