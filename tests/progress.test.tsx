import { render, screen, waitFor } from "@testing-library/react";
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

vi.mock("../src/api/client", () => ({
  AssistantApi: vi.fn(() => api),
  AssistantApiError: class extends Error {},
}));
vi.mock("../src/api/realtime", () => ({
  AssistantRealtime: vi.fn(() => ({ connect: vi.fn(async () => undefined), close: vi.fn() })),
}));

import { ProgressHeader } from "../src/components/blocks/progress-header";
import { MessageList } from "../src/components/message-list";
import { MessageView } from "../src/components/message-view";
import { AssistantProvider } from "../src/context";
import { currentProgress } from "../src/progress";
import type { AssistantConfig, AssistantMessage, ProgressBlock } from "../src/types";

const STEP: ProgressBlock = {
  type: "progress",
  step: 3,
  steps: 7,
  title: "Products",
  labels: ["You", "Company", "Products", "Goals", "Plan", "Theme", "Mobile"],
  question: 2,
  questions: 4,
  percent: 38,
};

function ada(id: string, content: string, blocks?: AssistantMessage["blocks"]): AssistantMessage {
  return { id, role: "assistant", content, created_at: "2026-11-05T10:00:05Z", ...(blocks ? { blocks } : {}) };
}

function withAssistant(children: ReactNode, config: Partial<AssistantConfig> = {}) {
  return render(
    <AssistantProvider config={{ clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t", ...config }}>{children}</AssistantProvider>,
  );
}

afterEach(() => api.conversation.mockClear());

const slot = (name: string, root: ParentNode = document) => root.querySelector(`[data-slot="${name}"]`);

describe("the progress header", () => {
  it("says the step, the section and the question, with one segment per section", () => {
    render(<ProgressHeader block={STEP} />);
    expect(slot("assistant-progress-step")?.textContent).toBe("Step 3 of 7 · Products");
    expect(slot("assistant-progress-question")?.textContent).toBe("Question 2 of 4");
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("38");
    expect(bar.getAttribute("aria-label")).toBe("Step 3 of 7, Products, question 2 of 4");
    const states = [...document.querySelectorAll("[data-slot=assistant-progress-segments] > span")].map((el) => el.getAttribute("data-state"));
    expect(states).toEqual(["done", "done", "current", "ahead", "ahead", "ahead", "ahead"]);
  });

  it("leaves out the question when the section has only one", () => {
    render(<ProgressHeader block={{ ...STEP, question: 1, questions: 1 }} />);
    expect(slot("assistant-progress-step")?.textContent).toBe("Step 3 of 7 · Products");
    expect(slot("assistant-progress-question")).toBeNull();
    expect(screen.getByRole("progressbar").getAttribute("aria-label")).toBe("Step 3 of 7, Products");
  });

  it("is one bar filled to the percentage in a flow without sections", () => {
    render(<ProgressHeader block={{ type: "progress", step: 0, steps: 0, question: 4, questions: 9, percent: 40 }} />);
    expect(slot("assistant-progress-step")?.textContent).toBe("");
    expect(slot("assistant-progress-question")?.textContent).toBe("Question 4 of 9");
    expect(slot("assistant-progress-segments")).toBeNull();
    expect((slot("assistant-progress-track")?.firstElementChild as HTMLElement).style.width).toBe("40%");
  });

  it("is drawn above the message's words, never as a card after them nor by the host", () => {
    const renderBlock = vi.fn(() => <p>host card</p>);
    withAssistant(<MessageView message={ada("m1", "What do you sell?", [STEP])} settled={false} />, { renderBlock });
    const header = slot("assistant-progress") as HTMLElement;
    const bubble = document.querySelector("[data-slot=chat-message-bubble]") as HTMLElement;
    expect(header.compareDocumentPosition(bubble) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(renderBlock).not.toHaveBeenCalled();
    expect(screen.queryByText("host card")).toBeNull();
  });
});

describe("the pinned progress", () => {
  it("follows the newest message of hers", () => {
    expect(currentProgress([ada("a", "One", [STEP]), ada("b", "Two")])).toBeNull();
    expect(currentProgress([ada("a", "One"), ada("b", "Two", [{ ...STEP, step: 4 }])])?.block.step).toBe(4);
    // A turn's silent step does not take it away.
    expect(currentProgress([ada("a", "One", [STEP]), ada("b", "")])?.message.id).toBe("a");
  });

  async function conversation(messages: AssistantMessage[]) {
    api.conversation.mockResolvedValueOnce({ conversation_id: "c-1", conversation: { id: "c-1", last_seq: messages.length }, messages, has_more: false });
    withAssistant(<MessageList />);
    await waitFor(() => expect(api.conversation).toHaveBeenCalled());
    await waitFor(() => expect(document.querySelector("[data-slot='chat-messages']")?.getAttribute("aria-busy")).toBe("false"));
  }

  it("is pinned at the top while her newest message carries a progress block", async () => {
    await conversation([ada("a", "Hello"), ada("b", "What do you sell?", [STEP])]);
    await waitFor(() => expect(slot("assistant-progress-pin")).not.toBeNull());
    expect(slot("assistant-progress-step", slot("assistant-progress-pin") as Element)?.textContent).toBe("Step 3 of 7 · Products");
  });

  it("is gone when her newest message has none", async () => {
    await conversation([ada("a", "What do you sell?", [STEP]), ada("b", "All done — welcome in.")]);
    await waitFor(() => expect(screen.getByText("All done — welcome in.")).toBeTruthy());
    expect(slot("assistant-progress-pin")).toBeNull();
  });
});
