// A harness for the light on every new message: the pane docked beside a stand-in dashboard, over a scripted history,
// with messages pushed over a fake socket (`window.__push`). No backend. Build: ENTRY=arrival-entry.tsx node e2e/build.mjs
import { createRoot } from "react-dom/client";

import { AssistantPane, AssistantProvider } from "../src/index";

const at = (m: number) => `2026-10-29T10:0${m}:00Z`;
const history = [
  { id: "h1", role: "user", content: "Sounds good", created_at: at(0), seq: 1 },
  { id: "h2", role: "assistant", content: "Your private computer is being made. I’ll tell you when it’s ready.", created_at: at(1), seq: 2 },
];

const sockets: FakeSocket[] = [];
class FakeSocket {
  onopen: (() => void) | null = null;
  onmessage: ((raw: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    sockets.push(this);
    setTimeout(() => this.onopen?.(), 0);
  }
  send() {}
  close() {}
}
(window as unknown as { WebSocket: unknown }).WebSocket = FakeSocket;
(window as unknown as { __push: (message: object) => void }).__push = (message) => {
  for (const socket of sockets) socket.onmessage?.({ data: JSON.stringify({ type: "message", message }) });
};

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
window.fetch = async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes("/assistant/conversation/")) {
    return json({ conversation_id: "c1", conversation: { id: "c1", last_seq: 2 }, messages: history, has_more: false });
  }
  if (url.includes("/tasks")) return json({ tasks: [], counts: { background_running: 0, open: 0, ready: 0 } });
  return json({});
};

createRoot(document.getElementById("root") as HTMLElement).render(
  <AssistantProvider config={{ clientId: "agm_test", apiBaseUrl: "http://api.test", getAccessToken: () => "t" }}>
    <div style={{ display: "flex", height: "100dvh" }}>
      <main style={{ flex: 1, padding: 32, background: "#f4f2ec", fontFamily: "system-ui" }} data-testid="dashboard">
        <h1 style={{ margin: 0, fontSize: 22 }}>Your club</h1>
        <p style={{ color: "#666" }}>The dashboard, open beside Ada. The person is reading here.</p>
      </main>
      <div style={{ width: 420, position: "relative", borderLeft: "1px solid #ddd" }}>
        <AssistantPane attentionOnNewMessages tasks={false} variant="docked" />
      </div>
    </div>
  </AssistantProvider>,
);
