import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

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

import { CardReplies } from "../src/components/blocks/card-replies";
import { appPath } from "../src/components/blocks/card-shell";
import { EarningsCard } from "../src/components/blocks/earnings-card";
import { HeroCard } from "../src/components/blocks/hero-card";
import { LinkCard } from "../src/components/blocks/link-card";
import { SmsCard } from "../src/components/blocks/sms-card";
import { MessageView } from "../src/components/message-view";
import { AssistantProvider } from "../src/context";
import type { AssistantConfig, EarningsBlock, HeroBlock, LinkBlock, SmsBlock } from "../src/types";

const onNavigate = vi.fn();
const config: AssistantConfig = { clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t", onNavigate };

function withAssistant(children: ReactNode) {
  return render(<AssistantProvider config={config}>{children}</AssistantProvider>);
}

afterEach(() => {
  onNavigate.mockClear();
  api.sendMessage.mockClear();
});

const hero: HeroBlock = {
  type: "hero",
  kicker: "Your dinner club",
  headline: "Your name on the door.\nYour field at the table.",
  person: { name: "Ana Ruiz", caption: "Your host" },
  points: ["Once a month, the people who decide in model risk, at one table", "I run every dinner, end to end", "You host. That’s all"],
  replies: { primary: { label: "Yes" }, secondary: [{ label: "Tell me more" }] },
};

describe("the hero card", () => {
  it("draws the kicker, the headline with its line breaks, the person and the points, with the replies under it", () => {
    const onReply = vi.fn();
    render(<HeroCard block={hero} onReply={onReply} />);
    expect(screen.getByText("Your dinner club")).toBeTruthy();
    const headline = screen.getByRole("heading");
    expect(headline.textContent).toBe("Your name on the door.\nYour field at the table.");
    expect(headline.className).toContain("whitespace-pre-line");
    expect(screen.getByText("Ana Ruiz")).toBeTruthy();
    expect(screen.getByText("Your host")).toBeTruthy();
    expect(document.querySelectorAll("[data-slot='assistant-hero-points'] li").length).toBe(3);
    expect(screen.getByText("I run every dinner, end to end")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(onReply).toHaveBeenCalledWith(hero.replies?.primary);
  });

  it("without a photograph, draws the person's initials in its place", () => {
    render(<HeroCard block={{ ...hero, person: { name: "Ana Ruiz", avatar_url: null } }} onReply={vi.fn()} />);
    const portrait = document.querySelector("[data-slot='assistant-hero-portrait']") as HTMLElement;
    expect(portrait.textContent).toContain("AR");
    expect(portrait.querySelector("img")).toBeNull();
  });

  it("without a person, is the band alone", () => {
    render(<HeroCard block={{ type: "hero", headline: "Your club" }} onReply={vi.fn()} />);
    expect(document.querySelector("[data-slot='assistant-hero-portrait']")).toBeNull();
    expect(screen.getByRole("heading", { name: "Your club" })).toBeTruthy();
  });
});

describe("the text message card", () => {
  const sms: SmsBlock = {
    type: "sms",
    sender: "Country Club",
    number: "+1 (408) 555-0142",
    time: "Now",
    messages: [
      { from: "them", text: "Hi Ana, it’s Ada.\nReply YES and we’re connected." },
      { from: "me", text: "YES" },
    ],
    note: "It can take a minute to arrive.",
  };

  it("draws who it is from, when, and both sides of the thread", () => {
    render(<SmsCard block={sms} onReply={vi.fn()} />);
    expect(screen.getByText("Country Club")).toBeTruthy();
    expect(screen.getByText("+1 (408) 555-0142")).toBeTruthy();
    expect(screen.getByText("C")).toBeTruthy();
    expect(screen.getByText("Text message · Now")).toBeTruthy();
    const theirs = document.querySelector("[data-slot='assistant-sms-message'][data-from='them']") as HTMLElement;
    const mine = document.querySelector("[data-slot='assistant-sms-message'][data-from='me']") as HTMLElement;
    expect(theirs.className).toContain("justify-start");
    expect(mine.className).toContain("justify-end");
    // Plain text with its line breaks kept, never markup.
    expect(theirs.textContent).toBe("Hi Ana, it’s Ada.\nReply YES and we’re connected.");
    expect((theirs.firstElementChild as HTMLElement).className).toContain("whitespace-pre-wrap");
    expect(mine.textContent).toBe("YES");
    expect(screen.getByText("It can take a minute to arrive.")).toBeTruthy();
  });

  it("says only “Text message” when it has no time", () => {
    render(<SmsCard block={{ type: "sms", sender: "Ada", messages: [{ from: "them", text: "<b>hi</b>" }] }} onReply={vi.fn()} />);
    expect(screen.getByText("Text message")).toBeTruthy();
    expect(screen.getByText("<b>hi</b>")).toBeTruthy();
  });
});

describe("the tap card", () => {
  const computer: LinkBlock = {
    type: "link",
    title: "ai.country.club",
    text: "One window, about two minutes, on your desktop",
    icon: "computer",
    href: "/computer/setup",
  };

  it("opens a page of this app through the host's router, and sends nothing", () => {
    const opened = vi.spyOn(window, "open").mockImplementation(() => null);
    withAssistant(<LinkCard block={computer} />);
    expect(document.querySelector("[data-slot='assistant-link'] svg.lucide-monitor")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /ai\.country\.club.*Open/ }));
    expect(onNavigate).toHaveBeenCalledWith("/computer/setup");
    expect(opened).not.toHaveBeenCalled();
    expect(api.sendMessage).not.toHaveBeenCalled();
    opened.mockRestore();
  });

  it("opens another site in a new tab, and sends nothing", () => {
    const opened = vi.spyOn(window, "open").mockImplementation(() => null);
    withAssistant(<LinkCard block={{ type: "link", title: "LinkedIn", icon: "linkedin", url: "https://www.linkedin.com/in/x", label: "Connect" }} />);
    fireEvent.click(screen.getByRole("button", { name: /LinkedIn.*Connect/ }));
    expect(opened).toHaveBeenCalledWith("https://www.linkedin.com/in/x", "_blank", "noopener,noreferrer");
    expect(onNavigate).not.toHaveBeenCalled();
    expect(api.sendMessage).not.toHaveBeenCalled();
    opened.mockRestore();
  });

  it("with nowhere it may go, is a plain row with no action", () => {
    render(<LinkCard block={{ type: "link", title: "Elsewhere", icon: "nonsense", href: "//evil.example", url: "javascript:alert(1)" }} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Open")).toBeNull();
    // An icon it does not know is the plain link.
    expect(document.querySelector("[data-slot='assistant-link'] svg.lucide-link")).toBeTruthy();
  });
});

describe("a navigate reply", () => {
  const replies = {
    primary: { label: "Continue here" },
    secondary: [{ label: "See your club", action: "navigate" as const, href: "/club" }],
  };

  it("opens the page through the host's router, says nothing, and leaves the card answerable", () => {
    const onReply = vi.fn();
    withAssistant(<CardReplies onReply={onReply} replies={replies} />);
    fireEvent.click(screen.getByRole("button", { name: "See your club" }));
    expect(onNavigate).toHaveBeenCalledWith("/club");
    expect(onReply).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Continue here/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "See your club" })).toBeTruthy();
  });

  it("never follows a path that leaves the app", () => {
    withAssistant(
      <CardReplies onReply={vi.fn()} replies={{ primary: { label: "Go", action: "navigate", href: "//evil.example/club" } }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Go/ }));
    expect(onNavigate).not.toHaveBeenCalled();
  });
});

describe("a page of this app", () => {
  it("is a path from the root, and nothing a browser would read as another site", () => {
    expect(appPath("/club?tab=members#top")).toBe("/club?tab=members#top");
    expect(appPath("//evil.example")).toBeNull();
    expect(appPath("/\\evil.example")).toBeNull();
    expect(appPath("/\t/evil.example")).toBeNull();
    expect(appPath("https://ai.country.club/club")).toBeNull();
    expect(appPath("club")).toBeNull();
    expect(appPath(undefined)).toBeNull();
  });
});

describe("the plan: earnings with no single amount", () => {
  it("draws the label above the comparison, then the points, and no amount box", () => {
    const block: EarningsBlock = {
      type: "earnings",
      label: "What your club makes for you, per month, in six months",
      compare: [
        { label: "Worst case", value: "$10K", caption: "One sponsor, a small room" },
        { label: "Likely", value: "$20K", caption: "Two sponsors, a full table", picked: true },
        { label: "Best case", value: "$60K", caption: "Your club at its best" },
      ],
      points: [
        { title: "End to end", text: "The people, the venue, invitations, registration and support" },
        { title: "Secure", text: "Your people, your list and your numbers stay private" },
      ],
      fine_print: "About 20 people at your first dinner.",
    };
    render(<EarningsCard block={block} onReply={vi.fn()} />);
    expect(document.querySelector("[data-slot='assistant-earnings-amount']")).toBeNull();
    expect(document.querySelector("[data-slot='assistant-card-label']")?.textContent).toBe(block.label);
    expect(document.querySelectorAll("[data-picked]").length).toBe(1);
    expect(document.querySelectorAll("[data-slot='assistant-card-checks'] li").length).toBe(2);
    expect(screen.getByText("End to end")).toBeTruthy();
    expect(screen.getByText("About 20 people at your first dinner.")).toBeTruthy();
  });

  it("with an amount, is drawn as before: the label in the amount box, no eyebrow and no points", () => {
    render(<EarningsCard block={{ type: "earnings", label: "Your dinner profit", amount: "$15,000", note: "Per dinner" }} onReply={vi.fn()} />);
    const box = document.querySelector("[data-slot='assistant-earnings-amount']") as HTMLElement;
    expect(box.textContent).toBe("Your dinner profit$15,000Per dinner");
    expect(document.querySelector("[data-slot='assistant-card-label']")).toBeNull();
    expect(document.querySelector("[data-slot='assistant-card-checks']")).toBeNull();
  });
});

describe("in the conversation", () => {
  it("draws a message's hero, text message and tap card, and the tap card never speaks", () => {
    withAssistant(
      <MessageView
        message={{
          id: "m1",
          role: "assistant",
          content: "",
          created_at: "2026-10-18T10:00:00Z",
          blocks: [
            hero,
            { type: "sms", sender: "Country Club", messages: [{ from: "them", text: "Reply YES." }] },
            { type: "link", title: "ai.country.club", href: "/computer" },
          ],
        }}
        settled={false}
      />,
    );
    expect(document.querySelector("[data-slot='assistant-hero']")).toBeTruthy();
    expect(document.querySelector("[data-slot='assistant-sms']")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /ai\.country\.club/ }));
    expect(onNavigate).toHaveBeenCalledWith("/computer");
    expect(api.sendMessage).not.toHaveBeenCalled();
  });
});
