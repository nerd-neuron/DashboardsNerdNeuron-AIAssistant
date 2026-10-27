import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const api = {
  conversation: vi.fn(async () => ({ conversation_id: "c-1", conversation: { id: "c-1", last_seq: 0 }, messages: [], has_more: false })),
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
import { AssistantProvider } from "../src/context";
import { MOTION_CSS } from "../src/motion";
import { ASSISTANT_THEME_VARIABLES, THEME_CSS, assistantThemeCss, assistantThemeVariables } from "../src/theme";
import type { AssistantConfig } from "../src/types";

const config: AssistantConfig = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t" };

describe("the assistant's theme", () => {
  it("names one --assistant-* variable per key, and never renames one", () => {
    expect(ASSISTANT_THEME_VARIABLES).toEqual({
      accent: "--assistant-accent",
      accentForeground: "--assistant-accent-foreground",
      bubbleUser: "--assistant-bubble-user",
      bubbleUserForeground: "--assistant-bubble-user-foreground",
      link: "--assistant-link",
      attention: "--assistant-attention",
      highlight: "--assistant-highlight",
      focus: "--assistant-focus",
      thinking: "--assistant-thinking",
    });
  });

  it("turns a theme into variables, leaving out what is unset or blank", () => {
    expect(assistantThemeVariables({ accent: " #ff5a1f ", attention: "", focus: undefined })).toEqual({ "--assistant-accent": "#ff5a1f" });
    expect(assistantThemeVariables(undefined)).toEqual({});
  });

  it("writes one CSS rule, or nothing for an empty theme", () => {
    expect(assistantThemeCss(":root", { accent: "#ff5a1f", accentForeground: "#141310" })).toBe(
      ":root { --assistant-accent: #ff5a1f; --assistant-accent-foreground: #141310; }",
    );
    expect(assistantThemeCss(":root", {})).toBe("");
  });

  it("falls back to the kit tokens it used before, so a host that sets nothing looks the same", () => {
    // The attention light and the signing line were the kit's --brand; the user bubble, links and badges its --primary.
    expect(MOTION_CSS).toContain("var(--assistant-attention, var(--brand, #c9a227))");
    const bare = MOTION_CSS.split("var(--brand, #c9a227)").length - 1;
    const themed = MOTION_CSS.split("var(--assistant-attention, var(--brand, #c9a227))").length - 1;
    expect(bare).toBeGreaterThan(0);
    expect(themed).toBe(bare);
    expect(MOTION_CSS).toContain("var(--assistant-thinking, var(--foreground))");
    expect(THEME_CSS).toContain("var(--assistant-bubble-user, var(--assistant-accent, var(--primary)))");
    expect(THEME_CSS).toContain("var(--assistant-link, var(--assistant-accent, var(--primary)))");
    expect(THEME_CSS).toContain("var(--assistant-focus, var(--ring))");
  });

  it("draws the theme stylesheet once with the pane, and sets the pane's variables from its theme prop", async () => {
    const { container } = render(
      <AssistantProvider config={config}>
        <AssistantPane theme={{ accent: "#ff5a1f", attention: "rgb(255 90 31)" }} />
      </AssistantProvider>,
    );
    const pane = container.querySelector<HTMLElement>("[data-slot='assistant-pane']") as HTMLElement;
    await waitFor(() => expect(api.conversation).toHaveBeenCalled());
    expect(container.querySelectorAll("style[data-assistant-theme]")).toHaveLength(1);
    expect(pane.style.getPropertyValue("--assistant-accent")).toBe("#ff5a1f");
    expect(pane.style.getPropertyValue("--assistant-attention")).toBe("rgb(255 90 31)");
  });

  it("sets no variable on the pane without a theme", () => {
    const { container } = render(
      <AssistantProvider config={config}>
        <AssistantPane />
      </AssistantProvider>,
    );
    const pane = container.querySelector<HTMLElement>("[data-slot='assistant-pane']") as HTMLElement;
    expect(pane.style.getPropertyValue("--assistant-accent")).toBe("");
  });
});
