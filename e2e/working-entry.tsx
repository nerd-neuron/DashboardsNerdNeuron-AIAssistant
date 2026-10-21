// A harness for the working card: the whole pane over a scripted history, no backend. `?card=working|retry|settled`.
import { createRoot } from "react-dom/client";

import { AssistantPane, AssistantProvider } from "../src/index";

const card = new URLSearchParams(location.search).get("card") ?? "working";
const at = (m: number) => `2026-10-19T10:0${m}:00Z`;
const working = {
  type: "working",
  title: "Matching you with founders for your goal",
  hints: ["Reading your goal", "Looking across our founders", "Choosing the closest fits"],
};
const retry = {
  type: "working",
  state: "retry",
  title: "The founder match didn’t finish",
  text: "Your goal is saved. Nothing is lost.",
  replies: { primary: { label: "Try again" } },
};
const people = {
  type: "people",
  label: "The club founders you co-host with",
  people: [{ name: "Omar Founder", headline: "Founder, Atlas Club" }],
  replies: { primary: { label: "Continue" } },
};
const history: object[] = [
  { id: "h1", role: "user", content: "Growing my network", created_at: at(0), seq: 1 },
  {
    id: "h2",
    role: "assistant",
    content: "I’m matching you with club founders for your career goal. They’ll appear here in a moment.",
    blocks: [card === "retry" ? retry : working],
    created_at: at(1),
    seq: 2,
  },
];
if (card === "settled") {
  history.push({ id: "h3", role: "assistant", content: "In growth, we pair you with these founders.", blocks: [people], created_at: at(2), seq: 3 });
}

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
window.fetch = async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes("/assistant/conversation/")) {
    return json({ conversation_id: "c1", conversation: { id: "c1", last_seq: history.length }, messages: history, has_more: false });
  }
  if (url.includes("/tasks")) return json({ tasks: [], counts: { background_running: 0, open: 0, ready: 0 } });
  return json({});
};

createRoot(document.getElementById("root") as HTMLElement).render(
  <AssistantProvider config={{ clientId: "agm_test", apiBaseUrl: "http://api.test", getAccessToken: () => "t" }}>
    <div style={{ height: "100dvh", position: "relative" }}>
      <AssistantPane variant="stage" tasks={false} />
    </div>
  </AssistantProvider>,
);
