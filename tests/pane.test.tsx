import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const api = {
  conversation: vi.fn(async () => ({
    conversation_id: "c-1",
    conversation: { id: "c-1", last_seq: 0 },
    messages: [],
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

import { AssistantPane } from "../src/components/assistant-pane";
import { AssistantProvider, useAssistant } from "../src/context";
import type { AssistantConfig } from "../src/types";

const config: AssistantConfig = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t" };

function pane(replace?: React.ReactNode) {
  const { container } = render(
    <AssistantProvider config={config}>
      <AssistantPane replace={replace} />
    </AssistantProvider>,
  );
  return container.querySelector<HTMLElement>("[data-slot='assistant-pane']") as HTMLElement;
}

describe("the thinking bubble", () => {
  it("does not come back under her answer while the turn is only closing", async () => {
    let send: ((text: string) => Promise<void>) | null = null;
    function Grab() {
      send = useAssistant().send;
      return null;
    }
    let release: () => void = () => undefined;
    api.sendMessage.mockImplementation(async (_text: string, _extras: unknown, onEvent: (event: object) => void) => {
      onEvent({ type: "text_delta", delta: "Because it shows" });
      onEvent({
        type: "assistant_message",
        message: {
          id: "a1",
          role: "assistant",
          content: "Because it shows who you sell to.",
          created_at: new Date(Date.now() + 1000).toISOString(),
        },
      });
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      onEvent({ type: "done" });
    });
    const { container } = render(
      <AssistantProvider config={config}>
        <Grab />
        <AssistantPane variant="stage" />
      </AssistantProvider>,
    );
    await waitFor(() => expect(send).not.toBeNull());
    await waitFor(() => expect(api.conversation).toHaveBeenCalled());
    act(() => {
      void send?.("Why do you need my website?");
    });
    expect(await screen.findByText("Because it shows who you sell to.")).toBeTruthy();
    // Still busy (the turn has not closed), yet nothing says "Thinking…" under the answer.
    expect(container.querySelector("[data-slot='assistant-thinking']")).toBeNull();
    await act(async () => release());
  });
});

describe("the page's own control beside the name", () => {
  it("is drawn on the name chip, and can be pressed", async () => {
    const onPress = vi.fn();
    const { getByRole } = render(
      <AssistantProvider config={{ ...config, nameAction: <button onClick={onPress} type="button">Your account</button> }}>
        <AssistantPane variant="stage" />
      </AssistantProvider>,
    );
    const button = getByRole("button", { name: "Your account" });
    expect(button.closest("[data-slot='assistant-name']")?.textContent).toContain("Ada");
    button.click();
    expect(onPress).toHaveBeenCalled();
  });
});

describe("a chat with no tasks of its own", () => {
  it("draws no Tasks pill over the composer", () => {
    const shown = render(
      <AssistantProvider config={config}>
        <AssistantPane variant="stage" />
      </AssistantProvider>,
    );
    expect(shown.container.querySelector("[data-slot='assistant-tasks-pill']")).not.toBeNull();
    shown.unmount();
    const { container } = render(
      <AssistantProvider config={config}>
        <AssistantPane tasks={false} variant="stage" />
      </AssistantProvider>,
    );
    expect(container.querySelector("[data-slot='assistant-composer']")).not.toBeNull();
    expect(container.querySelector("[data-slot='assistant-tasks-pill']")).toBeNull();
  });
});

describe("the pane's chrome floats over the conversation", () => {
  it("puts Ada's header and the composer in floating chrome, the conversation fading out under each — never blurred", async () => {
    const root = pane();
    const head = root.querySelector("[data-slot='assistant-head']") as HTMLElement;
    const foot = root.querySelector("[data-slot='assistant-foot']") as HTMLElement;
    expect(head.querySelector("[data-slot='assistant-header']")).not.toBeNull();
    expect(foot.querySelector("[data-slot='assistant-composer']")).not.toBeNull();
    for (const [chrome, side] of [
      [head, "top"],
      [foot, "bottom"],
    ] as const) {
      const wash = chrome.querySelector<HTMLElement>("[data-slot='assistant-chrome-wash']");
      expect(wash?.dataset.side).toBe(side);
      // A wash of the page colour, starting beyond the pane's edge so no seam shows there.
      expect(wash?.style.getPropertyValue(side)).toMatch(/^calc\(-/);
      // No blur at all: a dark bubble blurred under the header into a grey smear (2026-10-18).
      expect(chrome.querySelector(".backdrop-blur-md")).toBeNull();
      for (const element of chrome.querySelectorAll<HTMLElement>("*")) {
        expect(element.style.backdropFilter ?? "").toBe("");
      }
    }
    // The conversation fills the pane, under both, and fades itself out where it passes under them.
    const scroller = root.querySelector<HTMLElement>("[data-slot='chat-messages']") as HTMLElement;
    expect(head.contains(scroller)).toBe(false);
    const mask = scroller.style.maskImage || scroller.style.getPropertyValue("mask-image");
    expect(mask).toContain("transparent var(--ada-head");
    expect(mask).toContain("transparent calc(100% - var(--ada-foot");
    await waitFor(() => expect(root.style.getPropertyValue("--ada-head")).not.toBe(""));
    expect(root.style.getPropertyValue("--ada-foot")).not.toBe("");
  });

  it("pads the conversation by the chrome's measured height, so the first and newest lines rest clear of it", () => {
    const root = pane();
    const content = root.querySelector("[data-slot='chat-messages'] > div") as HTMLElement;
    expect(content.style.paddingTop).toContain("var(--ada-head");
    expect(content.style.paddingBottom).toContain("var(--ada-foot");
  });

  it("starts a host's scripted opening below the header and its fade, and draws no composer under it", () => {
    const root = pane(<p>Are you Nina?</p>);
    const replaced = root.querySelector("[data-slot='assistant-replaced']") as HTMLElement;
    expect(replaced.textContent).toBe("Are you Nina?");
    expect(replaced.style.paddingTop).toContain("var(--ada-head");
    expect(replaced.style.paddingTop).toContain("2rem");
    expect(root.querySelector("[data-slot='assistant-foot']")).toBeNull();
  });
});
