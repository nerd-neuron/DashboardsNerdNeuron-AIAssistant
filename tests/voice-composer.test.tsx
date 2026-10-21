import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const api = {
  conversation: vi.fn(async () => ({ conversation_id: "c-1", conversation: { id: "c-1", last_seq: 0 }, messages: [], has_more: false })),
  resume: vi.fn(async () => ({ status: "success", ran: false })),
  tasks: vi.fn(async () => null),
  sendMessage: vi.fn(async () => undefined),
  socketUrl: vi.fn(async () => null),
  transcribeSession: vi.fn(),
};
vi.mock("../src/api/client", () => ({ AssistantApi: vi.fn(() => api), AssistantApiError: class extends Error {} }));
vi.mock("../src/api/realtime", () => ({ AssistantRealtime: vi.fn(() => ({ connect: vi.fn(async () => undefined), close: vi.fn() })) }));

// A live dictation that is already listening, and whose words the test feeds.
const live = { current: { supported: true, state: "listening", listening: true, error: null, seconds: 3, levelRef: { current: 0 }, start: vi.fn(), stop: vi.fn() } };
let onText: (text: string) => void = () => undefined;
vi.mock("../src/hooks/use-live-dictation", () => ({
  useLiveDictation: (_api: unknown, cb: (text: string) => void) => {
    onText = cb;
    return live.current;
  },
}));
vi.mock("../src/hooks/use-dictation", () => ({ useDictation: () => ({ supported: false, listening: false, start: vi.fn(), stop: vi.fn() }) }));

import { Composer } from "../src/components/composer";
import { AssistantProvider } from "../src/context";
import type { AssistantConfig } from "../src/types";

const config: AssistantConfig = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t" };

function mount() {
  return render(
    <AssistantProvider config={config}>
      <Composer tasks={false} />
    </AssistantProvider>,
  );
}

describe("voice mode", () => {
  it("has exactly one stop button, and it is the microphone's own", async () => {
    mount();
    await waitFor(() => expect(document.querySelector("[data-slot='assistant-voice-bar']")).not.toBeNull());
    const stops = screen.getAllByRole("button").filter((button) => /stop/i.test(button.getAttribute("aria-label") ?? "") || /^stop$/i.test(button.textContent ?? ""));
    expect(stops).toHaveLength(1);
    expect(stops[0].getAttribute("aria-label")).toBe("Stop dictation");
    expect(document.querySelector("[data-slot='assistant-voice-bar'] button")).toBeNull();
    fireEvent.click(stops[0]);
    expect(live.current.stop).toHaveBeenCalledTimes(1);
  });

  it("keeps the bar drawn through its exit instead of unmounting it in one frame", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const view = mount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    live.current = { ...live.current, state: "idle", listening: false };
    view.rerender(
      <AssistantProvider config={config}>
        <Composer tasks={false} />
      </AssistantProvider>,
    );
    // Closing, not gone.
    expect(document.querySelector("[data-slot='assistant-voice-bar']")).not.toBeNull();
    expect(document.querySelector("[data-ada-collapse]")?.getAttribute("data-ada-collapse")).toBe("closed");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(document.querySelector("[data-slot='assistant-voice-bar']")).toBeNull();
    vi.useRealTimers();
    live.current = { ...live.current, state: "listening", listening: true };
  });

  it("draws heard words in the caption, one span each, without touching the earlier ones", async () => {
    mount();
    await waitFor(() => expect(document.querySelector("[data-slot='assistant-voice-bar']")).not.toBeNull());
    act(() => onText("hello"));
    const first = document.querySelector("[data-slot='assistant-voice-caption'] .ada-w");
    act(() => onText("hello there friend"));
    const words = [...document.querySelectorAll("[data-slot='assistant-voice-caption'] .ada-w")];
    expect(words.map((word) => word.textContent)).toEqual(["hello", "there", "friend"]);
    expect(words[0]).toBe(first);
  });
});
