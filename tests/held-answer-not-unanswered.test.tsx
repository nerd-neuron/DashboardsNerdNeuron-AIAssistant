import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const api = {
  conversation: vi.fn(),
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

import { MessageList } from "../src/components/message-list";
import { AssistantProvider } from "../src/context";
import type { AssistantConfig, AssistantMessage } from "../src/types";

const config: AssistantConfig = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t" };

afterEach(() => api.conversation.mockReset());

function opened(messages: AssistantMessage[], holdMessage?: (message: AssistantMessage) => boolean) {
  api.conversation.mockResolvedValue({
    conversation_id: "c-1",
    conversation: { id: "c-1", last_seq: messages.length },
    messages,
    has_more: false,
  });
  return render(
    <AssistantProvider config={config}>
      <MessageList holdMessage={holdMessage} />
    </AssistantProvider>,
  );
}

async function settled() {
  await waitFor(() => expect(api.conversation).toHaveBeenCalled());
  await waitFor(() => expect(document.querySelector("[data-slot='chat-messages']")?.getAttribute("aria-busy")).toBe("false"));
}

describe("the person's message whose answer is held on the page", () => {
  const now = new Date().toISOString();
  const theirs = { id: "u1", role: "user", content: "Continue", created_at: now, seq: 1 } as AssistantMessage;
  const answer = { id: "a1", role: "assistant", content: "First, your private computer…", created_at: now, seq: 2 } as AssistantMessage;

  it("is not 'No answer yet' while the host holds the answer for a tab's build", async () => {
    opened([theirs, answer], (message) => message.id === "a1");
    await settled();
    expect(document.body.textContent).not.toContain("First, your private computer");
    expect(document.querySelector("[data-slot='assistant-unanswered']")).toBeNull();
  });

  it("is still 'No answer yet' when nothing answered it", async () => {
    opened([theirs]);
    await settled();
    expect(document.querySelector("[data-slot='assistant-unanswered']")).not.toBeNull();
  });
});
