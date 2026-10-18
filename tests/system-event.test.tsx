import { act, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const api = {
  conversation: vi.fn(async () => ({
    conversation_id: "c-1",
    conversation: { id: "c-1", last_seq: 0 },
    messages: [] as unknown[],
    has_more: false,
  })),
  resume: vi.fn(async () => ({ status: "success", ran: false })),
  resumeTurn: vi.fn(),
  tasks: vi.fn(async () => null),
  sendMessage: vi.fn(),
  resolveApproval: vi.fn(),
  completeTask: vi.fn(),
  socketUrl: vi.fn(async () => null),
};

// What the socket would deliver, to bring a line in after the conversation has opened.
let deliver: ((event: object) => void) | null = null;

vi.mock("../src/api/client", () => ({
  AssistantApi: vi.fn(() => api),
  AssistantApiError: class extends Error {},
}));
vi.mock("../src/api/realtime", () => ({
  AssistantRealtime: vi.fn((_api: unknown, _id: string, onEvent: (event: object) => void) => {
    deliver = onEvent;
    return { connect: vi.fn(async () => undefined), close: vi.fn() };
  }),
}));

import { MessageList } from "../src/components/message-list";
import { MessageView } from "../src/components/message-view";
import { AssistantProvider } from "../src/context";
import { messageClock } from "../src/message-time";
import { isSystemEvent, openQuestionMessage, unansweredIndex } from "../src/state/messages";
import type { AssistantConfig, AssistantMessage } from "../src/types";

const config: AssistantConfig = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t" };

function withAssistant(children: ReactNode) {
  return render(<AssistantProvider config={config}>{children}</AssistantProvider>);
}

afterEach(() => {
  api.conversation.mockClear();
  deliver = null;
});

function event(id: string, label: string, tone: "done" | "attention", extra: Partial<AssistantMessage> = {}): AssistantMessage {
  return {
    id,
    role: "user",
    content: label,
    created_at: "2026-10-19T10:05:00Z",
    sender: { id: "system:", name: "Country Club", source: "system", reason: "event", tone },
    ...extra,
  };
}

function person(id: string, content: string, extra: Partial<AssistantMessage> = {}): AssistantMessage {
  return { id, role: "user", content, created_at: "2026-10-19T10:00:00Z", sender: { id: "u1", name: "Nina" }, ...extra };
}

function ada(id: string, content: string, extra: Partial<AssistantMessage> = {}): AssistantMessage {
  return { id, role: "assistant", content, created_at: "2026-10-19T10:00:05Z", ...extra };
}

/** The whole conversation as the list draws it, opened on `messages`. */
async function conversation(messages: AssistantMessage[]) {
  api.conversation.mockResolvedValueOnce({
    conversation_id: "c-1",
    conversation: { id: "c-1", last_seq: messages.length },
    messages,
    has_more: false,
  });
  const view = withAssistant(<MessageList />);
  await waitFor(() => expect(api.conversation).toHaveBeenCalled());
  await waitFor(() => expect(document.querySelector("[data-slot='chat-messages']")?.getAttribute("aria-busy")).toBe("false"));
  return view;
}

describe("something that happened on the person's computer", () => {
  it("is a badge in the middle with its label, a check and its time — not a bubble on either side", () => {
    const line = event("e1", "Password set", "done");
    withAssistant(<MessageView message={line} settled={false} />);
    const badge = screen.getByRole("status", { name: "Password set" });
    expect(badge.textContent).toBe("Password set");
    expect(badge.className).toContain("bg-success/8");
    expect(badge.className).toContain("rounded-full");
    expect(badge.querySelector("svg.lucide-circle-check")).toBeTruthy();
    const row = document.querySelector("[data-slot='assistant-system-event']") as HTMLElement;
    expect(row.dataset.tone).toBe("done");
    expect(row.className).toContain("justify-center");
    expect(row.querySelector("time")?.textContent).toBe(messageClock(line.created_at));
    expect(document.querySelector("[data-slot='chat-message']")).toBeNull();
    expect(document.querySelector("[data-slot='chat-message-bubble']")).toBeNull();
    expect(document.querySelector("[data-slot='assistant-system-line']")).toBeNull();
  });

  it("needing the person, is amber with an alert", () => {
    withAssistant(<MessageView message={event("e2", "LinkedIn needs you", "attention")} settled={false} />);
    const badge = screen.getByRole("status", { name: "LinkedIn needs you" });
    expect(badge.className).toContain("bg-warning/8");
    expect(badge.className).not.toContain("bg-success/8");
    expect(badge.querySelector("svg.lucide-circle-alert")).toBeTruthy();
    expect((document.querySelector("[data-slot='assistant-system-event']") as HTMLElement).dataset.tone).toBe("attention");
  });

  it("with no label, says nothing", () => {
    withAssistant(<MessageView message={event("e3", "  ", "done")} settled={false} />);
    expect(document.querySelector("[data-slot='assistant-system-event']")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("does not spend the buttons of the card above it — the person's own line does", async () => {
    const card = ada("a1", "Set a password for your computer.", {
      seq: 1,
      blocks: [{ type: "replies", primary: { label: "Set it now" }, secondary: [{ label: "Later" }] }],
    });
    const view = await conversation([card, event("e1", "Password set", "done", { seq: 2 })]);
    const drawn = [...document.querySelectorAll("[data-slot='assistant-markdown'], [data-slot='assistant-system-event']")];
    expect(drawn.map((node) => node.getAttribute("data-slot"))).toEqual(["assistant-markdown", "assistant-system-event"]);
    expect(screen.getByRole("status", { name: "Password set" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Set it now" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Later" })).toBeTruthy();
    view.unmount();

    await conversation([card, person("u1", "Done", { created_at: "2026-10-19T10:06:00Z", seq: 2 })]);
    expect(screen.queryByRole("button", { name: "Set it now" })).toBeNull();
  });

  it("is never the person's unanswered message, and answers none of theirs", async () => {
    await conversation([
      ada("a1", "Connect LinkedIn when you're ready.", { seq: 1 }),
      event("e1", "LinkedIn connected", "done", { seq: 2 }),
    ]);
    expect(screen.getByRole("status", { name: "LinkedIn connected" })).toBeTruthy();
    expect(document.querySelector("[data-slot='assistant-unanswered']")).toBeNull();

    const asked = person("u1", "Is it working?");
    const line = event("e1", "LinkedIn connected", "done");
    expect(unansweredIndex([line])).toBe(-1);
    expect(unansweredIndex([ada("a1", "Hi"), line])).toBe(-1);
    // Their own question is still waiting: the event is not an answer to it.
    expect(unansweredIndex([asked, line])).toBe(0);
    // Nor does it answer a question card above it.
    const question: AssistantMessage = {
      id: "q",
      role: "tool",
      content: "",
      created_at: "2026-10-19T10:00:00Z",
      blocks: [{ type: "questions", request_id: "r", questions: [], answers: null }],
    };
    expect(openQuestionMessage([question, line])?.id).toBe("q");
  });

  it("Ada's answer to it is timed from the event, not from the person's last message", async () => {
    await conversation([
      person("u1", "Okay", { created_at: "2026-10-19T10:00:00Z", seq: 1 }),
      ada("a1", "Set your password on the computer.", { created_at: "2026-10-19T10:00:04Z", seq: 2 }),
      event("e1", "Password set", "done", { created_at: "2026-10-19T10:05:00Z", seq: 3 }),
      ada("a2", "Your computer is ready.", { created_at: "2026-10-19T10:05:03.200Z", seq: 4 }),
    ]);
    const metas = [...document.querySelectorAll("[data-slot='assistant-meta']")].map((meta) => meta.textContent ?? "");
    expect(metas.at(-1)).toContain("3.2 s");
    expect(metas.at(-1)).not.toContain("5 m");
  });

  it("arriving live, enters quietly", async () => {
    await conversation([ada("a1", "Connect LinkedIn when you're ready.", { seq: 1 })]);
    await waitFor(() => expect(deliver).not.toBeNull());
    act(() => {
      deliver?.({ type: "message", message: event("e9", "Extension connected", "done", { seq: 2, created_at: new Date().toISOString() }) });
    });
    const badge = await screen.findByRole("status", { name: "Extension connected" });
    expect((badge.closest("[data-ada-enter]") as HTMLElement).dataset.adaEnter).toBe("quiet");
  });

  it("is known by its reason, on a system line only", () => {
    expect(isSystemEvent(event("e1", "Password set", "done"))).toBe(true);
    expect(isSystemEvent({ ...event("e1", "Password set", "done"), role: "assistant" })).toBe(false);
    expect(isSystemEvent(person("u1", "Password set", { sender: { id: "u1", name: "Nina", reason: "event" } }))).toBe(false);
    expect(
      isSystemEvent(person("s", "Scheduled task due", { sender: { id: "system:", name: "Ada's schedule", source: "system", reason: "scheduled_task" } })),
    ).toBe(false);
  });
});

describe("the schedule's own lines, as before", () => {
  const schedule = (reason: string, content: string): AssistantMessage => ({
    id: `s-${reason}`,
    role: "user",
    content,
    created_at: "2026-10-19T10:00:00Z",
    sender: { id: "system:", name: "Ada's schedule", source: "system", reason },
  });

  it("a scheduled task coming due is the quiet note, not a badge", () => {
    withAssistant(<MessageView message={schedule("scheduled_task", "Scheduled task due: “Send reminders” (task_id 7)")} settled={false} />);
    const note = document.querySelector("[data-slot='assistant-system-line']") as HTMLElement;
    expect(note.textContent).toBe("Ada picked up: Send reminders");
    expect(document.querySelector("[data-slot='assistant-system-event']")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("coming back, an unanswered pick-up and an entry say nothing", () => {
    for (const reason of ["resume", "unanswered", "entry"]) {
      const { container, unmount } = withAssistant(<MessageView message={schedule(reason, "They came back.")} settled={false} />);
      expect(container.textContent).toBe("");
      unmount();
    }
  });
});
