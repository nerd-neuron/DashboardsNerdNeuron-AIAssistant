import { render } from "@testing-library/react";
import type { ReactNode } from "react";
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

import { CheckList, CardShell } from "../src/components/blocks/card-shell";
import { HeroCard } from "../src/components/blocks/hero-card";
import { LinkCard } from "../src/components/blocks/link-card";
import { OfferCard } from "../src/components/blocks/offer-card";
import { QuestionCard } from "../src/components/blocks/question-card";
import { UploadCard } from "../src/components/blocks/upload-card";
import { WorkingCard } from "../src/components/blocks/working-card";
import { AssistantProvider } from "../src/context";
import type { AssistantConfig, QuestionsBlock } from "../src/types";

const config: AssistantConfig = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t" };
const wrap = (node: ReactNode) => render(<AssistantProvider config={config}>{node}</AssistantProvider>).container;

/** Every class on the element and its descendants. */
const classes = (root: Element) => [root, ...root.querySelectorAll("*")].map((el) => el.getAttribute("class") ?? "").join(" ");

/**
 * A brand whose kit `--primary` and `--brand` are one colour (IRL Lab's signal orange) drew a card's eyebrow, ticks
 * and total in that orange on paper, and the hero band's kicker in orange on orange. Every brand colour a card draws
 * goes through the theme's variables, each falling back to the kit token it used before (so an unthemed host is
 * unchanged), and no card names the bare kit token any more.
 */
describe("the cards draw their brand colours through the theme", () => {
  const BARE = /(^|\s)(text-primary|bg-primary|text-brand|border-primary|ring-primary)(\/\d+)?(\s|$)|(^|\s)text-primary-foreground(\/\d+)?(\s|$)/;

  it("the eyebrow, the ticks and the total are the accent", () => {
    const root = wrap(
      <CardShell label="Your first members" slot="x">
        <CheckList items={[{ title: "Private" }]} />
      </CardShell>,
    );
    expect(root.querySelector("[data-slot='assistant-card-label']")?.className).toContain("var(--assistant-accent,var(--primary))");
    expect(classes(root)).not.toMatch(BARE);
  });

  it("the hero band is the accent, its kicker and ticks the highlight", () => {
    const root = wrap(
      <HeroCard
        block={{ type: "hero", kicker: "Your dinner club", headline: "Dinners", person: { name: "Ana Ruiz", caption: "Founder" }, points: ["A page"], footer: "Powered" }}
        onReply={() => {}}
      />,
    );
    const band = root.querySelector("[data-slot='assistant-hero-band']") as HTMLElement;
    expect(band.className).toContain("bg-[var(--assistant-accent,var(--primary))]");
    expect(band.className).toContain("text-[var(--assistant-accent-foreground,var(--primary-foreground))]");
    expect(classes(band)).toContain("text-[var(--assistant-highlight,var(--brand))]");
    expect(classes(root)).not.toMatch(BARE);
  });

  it("the offer band, a link's tile, the retry circle and the upload arrow too", () => {
    for (const node of [
      <OfferCard block={{ type: "offer", headline: "Dinner for 14", detail: "Nov 12" }} key="o" onReply={() => {}} />,
      <LinkCard block={{ type: "link", title: "Your page", url: "https://example.com" }} key="l" />,
      <WorkingCard block={{ type: "working", title: "Matching", state: "retry", text: "Took too long" }} key="w" onReply={() => {}} />,
      <UploadCard block={{ type: "upload", title: "Upload" }} key="u" onFiles={() => {}} onReply={() => {}} />,
    ]) {
      const root = wrap(node);
      expect(classes(root)).toContain("var(--assistant-accent,var(--primary))");
      expect(classes(root)).not.toMatch(BARE);
    }
  });

  it("a picked option and the Recommended chip are the accent", () => {
    const block: QuestionsBlock = {
      type: "questions",
      request_id: "r1",
      questions: [{ id: "q1", header: "Cadence", question: "How often?", options: [{ label: "Twice", description: "Most clubs", recommended: true, selected: true }, { label: "Once", description: "Calmer" }] }],
    };
    const root = wrap(<QuestionCard block={block} onAnswer={() => {}} />);
    const picked = root.querySelector("[data-slot='assistant-question-option'][data-selected]") as HTMLElement;
    expect(picked.className).toContain("border-[var(--assistant-accent,var(--primary))]");
    expect(picked.className).toContain("ring-[color:var(--assistant-accent,var(--primary))]");
    // The options and their chip; the card's Continue stays the kit's primary button, like every other button.
    for (const option of root.querySelectorAll("[data-slot='assistant-question-option']")) expect(classes(option)).not.toMatch(BARE);
  });
});
