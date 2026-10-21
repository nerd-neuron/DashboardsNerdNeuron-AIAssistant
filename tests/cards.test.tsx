import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FocusSwitchCard } from "../src/components/blocks/focus-switch-card";
import { answerText, QuestionCard } from "../src/components/blocks/question-card";
import { typedReady } from "../src/components/blocks/typed-answer";
import type { FocusSwitchBlock, QuestionsBlock } from "../src/types";

const one: QuestionsBlock = {
  type: "questions",
  request_id: "r1",
  questions: [
    {
      id: "size",
      header: "Size",
      question: "How many guests?",
      options: [{ label: "20 guests" }, { label: "30 guests" }],
    },
  ],
};

describe("QuestionCard", () => {
  it("answers a single choice on the tap", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={one} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "20 guests" }));
    expect(onAnswer).toHaveBeenCalledWith({ size: { selected: ["20 guests"] } }, "20 guests");
  });

  it("collects several questions and sends on Continue", () => {
    const onAnswer = vi.fn();
    const two: QuestionsBlock = {
      ...one,
      questions: [
        ...one.questions,
        { id: "city", header: "City", question: "Where?", multi_select: true, options: [{ label: "SF" }, { label: "NYC" }] },
      ],
    };
    render(<QuestionCard block={two} onAnswer={onAnswer} />);
    const cont = screen.getByRole("button", { name: /Continue/ });
    expect(cont).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "30 guests" }));
    fireEvent.click(screen.getByRole("button", { name: "SF" }));
    fireEvent.click(screen.getByRole("button", { name: "NYC" }));
    fireEvent.click(cont);
    expect(onAnswer).toHaveBeenCalledWith(
      { size: { selected: ["30 guests"] }, city: { selected: ["SF", "NYC"] } },
      "Size: 30 guests\nCity: SF, NYC",
    );
  });

  it("opens with pre-filled options ticked, ready to send, and each can be undone", () => {
    const onAnswer = vi.fn();
    const prefilled: QuestionsBlock = {
      ...one,
      questions: [
        {
          id: "meet",
          header: "Who",
          question: "Who do you want to meet?",
          multi_select: true,
          options: [{ label: "Risk leaders", selected: true }, { label: "Data leaders", selected: true }, { label: "Legal" }],
        },
        {
          id: "seniority",
          header: "Seniority",
          question: "Which seniority?",
          multi_select: true,
          options: [{ label: "C-level", selected: true }, { label: "VP", selected: true }, { label: "Director" }],
        },
      ],
    };
    render(<QuestionCard block={prefilled} onAnswer={onAnswer} />);
    const cont = screen.getByRole("button", { name: /Continue/ });
    expect(cont).toHaveProperty("disabled", false);
    expect(screen.getByRole("button", { name: "C-level" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "VP" }));
    fireEvent.click(cont);
    expect(onAnswer).toHaveBeenCalledWith(
      { meet: { selected: ["Risk leaders", "Data leaders"] }, seniority: { selected: ["C-level"] } },
      "Who: Risk leaders, Data leaders\nSeniority: C-level",
    );
  });

  it("takes the person's own words as Other", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={one} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: /Add/ }));
    const field = screen.getByLabelText(/Your own answer/);
    fireEvent.change(field, { target: { value: "About 12" } });
    fireEvent.submit(field.closest("form") as HTMLFormElement);
    expect(onAnswer).toHaveBeenCalledWith({ size: { selected: [], other: "About 12" } }, "About 12");
  });

  it("a typed answer is a field from the start, with the phone's keyboard and Send", () => {
    const onAnswer = vi.fn();
    const phone: QuestionsBlock = {
      type: "questions",
      request_id: "r9",
      questions: [
        {
          id: "phone",
          header: "Your mobile",
          question: "Your mobile number, with the country code",
          input: "tel",
          options: [{ label: "Skip for now", description: "I’ll remind you by email and text" }],
        },
      ],
    };
    render(<QuestionCard block={phone} onAnswer={onAnswer} />);
    const field = screen.getByLabelText("Your mobile number, with the country code");
    expect(field.getAttribute("type")).toBe("tel");
    expect(field.getAttribute("inputmode")).toBe("tel");
    expect(field.getAttribute("autocomplete")).toBe("tel");
    const send = screen.getByRole("button", { name: "Send" });
    fireEvent.change(field, { target: { value: "+1 408" } });
    expect(send).toHaveProperty("disabled", true);
    fireEvent.change(field, { target: { value: "+1 408 555 0100" } });
    expect(send).toHaveProperty("disabled", false);
    fireEvent.click(send);
    expect(onAnswer).toHaveBeenCalledWith({ phone: { selected: [], other: "+1 408 555 0100" } }, "+1 408 555 0100");
  });

  it("a typed answer's way out is a small link that answers at once, without what was half-typed", () => {
    const onAnswer = vi.fn();
    const code: QuestionsBlock = {
      type: "questions",
      request_id: "r10",
      questions: [
        {
          id: "phone_code",
          header: "The code",
          question: "The code I texted you",
          input: "code",
          options: [{ label: "Text me a new code" }, { label: "Skip for now" }],
        },
      ],
    };
    render(<QuestionCard block={code} onAnswer={onAnswer} />);
    expect(screen.getByLabelText("The code I texted you").getAttribute("autocomplete")).toBe("one-time-code");
    fireEvent.change(screen.getByLabelText("The code I texted you"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(onAnswer).toHaveBeenCalledWith({ phone_code: { selected: ["Skip for now"] } }, "Skip for now");
  });

  it("a number or a link has its own keyboard and is sent only once it is one", () => {
    const onAnswer = vi.fn();
    const block: QuestionsBlock = {
      type: "questions",
      request_id: "r12",
      questions: [{ id: "size", header: "Size", question: "How many people on your team?", input: "number", options: [] }],
    };
    render(<QuestionCard block={block} onAnswer={onAnswer} />);
    const field = screen.getByLabelText("How many people on your team?");
    expect(field.getAttribute("inputmode")).toBe("decimal");
    fireEvent.change(field, { target: { value: "about ten" } });
    expect(screen.getByRole("button", { name: "Send" })).toHaveProperty("disabled", true);
    fireEvent.change(field, { target: { value: "1,200" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onAnswer).toHaveBeenCalledWith({ size: { selected: [], other: "1,200" } }, "1,200");
  });

  it("a question with nothing to tap is a field with Send, not an empty card with Add", () => {
    const onAnswer = vi.fn();
    const block: QuestionsBlock = {
      type: "questions",
      request_id: "r13",
      questions: [{ id: "q1", header: "Your name", question: "What should your name read?", options: [] }],
    };
    render(<QuestionCard block={block} onAnswer={onAnswer} />);
    expect(screen.queryByRole("button", { name: /Add/ })).toBeNull();
    fireEvent.change(screen.getByLabelText("What should your name read?"), { target: { value: "Ana Ruiz" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onAnswer).toHaveBeenCalledWith({ q1: { selected: [], other: "Ana Ruiz" } }, "Ana Ruiz");
  });

  it("a typed answer reads back the number that was sent", () => {
    const block: QuestionsBlock = {
      type: "questions",
      request_id: "r11",
      questions: [{ id: "zip", header: "Zip", question: "Your zip code", input: "zip", options: [] }],
      answers: { zip: { selected: [], other: "94107" } },
    };
    render(<QuestionCard block={block} onAnswer={vi.fn()} />);
    expect((screen.getByLabelText("Your zip code") as HTMLInputElement).value).toBe("94107");
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
  });

  it("reads back what was answered", () => {
    render(<QuestionCard block={{ ...one, answers: { size: { selected: ["30 guests"] } } }} onAnswer={vi.fn()} />);
    expect(screen.getByRole("button", { name: /30 guests/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: /Add/ })).toBeNull();
  });

  it("writes one line per question", () => {
    expect(answerText(one.questions, { size: { selected: ["20 guests"], other: "or 24" } })).toBe("20 guests, or 24");
  });
});

describe("FocusSwitchCard", () => {
  const block: FocusSwitchBlock = {
    type: "focus_switch",
    request_id: "s1",
    from: { id: "a", title: "Lumen dinner" },
    to: { id: "b", title: "Northwind dinner", date: "2026-11-12", city: "San Jose" },
    reason: "Northwind is the dinner you asked about.",
    then_message: "Who registered?",
  };

  it("moves only on the person's yes", async () => {
    const onOpen = vi.fn();
    const onStay = vi.fn();
    render(<FocusSwitchCard block={block} onOpen={onOpen} onStay={onStay} />);
    expect(screen.getByText(/You're on/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Open Northwind dinner/ }));
    expect(onOpen).toHaveBeenCalledWith(block);
    expect(await screen.findByText("Opened Northwind dinner.")).toBeTruthy();
  });

  it("can stay", () => {
    const onStay = vi.fn();
    render(<FocusSwitchCard block={block} onOpen={vi.fn()} onStay={onStay} />);
    fireEvent.click(screen.getByRole("button", { name: /Stay on Lumen dinner/ }));
    expect(onStay).toHaveBeenCalledWith(block);
  });

  it("is settled once the conversation moved on", () => {
    render(<FocusSwitchCard block={block} onOpen={vi.fn()} onStay={vi.fn()} settled />);
    expect(screen.queryByRole("button", { name: /Open/ })).toBeNull();
  });
});

describe("ResultNoticeCard", () => {
  it("offers Look now and Later, and settles on the choice", async () => {
    const { ResultNoticeCard } = await import("../src/components/blocks/result-notice-card");
    const onLook = vi.fn();
    const onLater = vi.fn();
    const block = {
      type: "result_notice" as const,
      task_id: "t1",
      title: "Build the guest pool",
      result: "240 people, 38 you know",
      thread: { id: "th1", title: "Sponsor Ana's dinner" },
      then_message: "Show me the result.",
      ready_at: "2026-10-07T10:00:00Z",
    };
    render(<ResultNoticeCard block={block} onLater={onLater} onLook={onLook} />);
    expect(screen.getByText("Build the guest pool")).toBeTruthy();
    expect(screen.getByText("Sponsor Ana's dinner")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(onLater).toHaveBeenCalledWith(block);
    expect(onLook).not.toHaveBeenCalled();
    expect(screen.getByText("Kept in Tasks for later.")).toBeTruthy();
  });
});

describe("the work line", () => {
  it("says how long is left in plain words", async () => {
    const { remainingLabel, secondsLeft } = await import("../src/components/work-line");
    expect(remainingLabel(null)).toBe("");
    expect(remainingLabel(0)).toBe("any moment now");
    expect(remainingLabel(30)).toBe("under a minute");
    expect(remainingLabel(12 * 60)).toBe("about 12 min");
    expect(remainingLabel(95 * 60)).toBe("about 1 h 35 min");
    const now = Date.parse("2026-10-07T10:00:00Z");
    const task = { expected_at: "2026-10-07T10:20:00Z", remaining_seconds: 5 } as never;
    expect(secondsLeft(task, now)).toBe(1200);
  });
});

import { CardReplies } from "../src/components/blocks/card-replies";
import { EarningsCard } from "../src/components/blocks/earnings-card";
import { FactsCard } from "../src/components/blocks/facts-card";
import { OfferCard } from "../src/components/blocks/offer-card";
import { PeopleCard } from "../src/components/blocks/people-card";
import { ProfileCard } from "../src/components/blocks/profile-card";
import { UploadCard } from "../src/components/blocks/upload-card";
import type { EarningsBlock, FactsBlock, OfferBlock, PeopleBlock, ProfileBlock, UploadBlock } from "../src/types";

describe("the demo's cards, in this design system", () => {
  const replies = { primary: { label: "Yes, that’s me" }, secondary: [{ label: "That’s not quite me" }, { label: "Add a note", action: "compose" as const, text: "" }] };

  it("draws what we know: the person, their organization and where they were before, with the replies under it", () => {
    const onReply = vi.fn();
    const block: ProfileBlock = {
      type: "profile",
      note: "Please check it",
      person: { name: "Ana Ruiz", title: "Founder and Principal", company: "Ruiz Risk Advisory", detail: "Since 2024 · Advises banks" },
      organization: { name: "StartX", about: "Stanford's founder community", detail: "Palo Alto · about 2,400 members" },
      career: [{ title: "Chief Data & AI Officer", company: "Meridian Bancorp", years: "2019–2024" }],
      replies,
    };
    render(<ProfileCard block={block} onReply={onReply} />);
    expect(screen.getByText("What we know")).toBeTruthy();
    expect(screen.getByText("Ana Ruiz")).toBeTruthy();
    expect(screen.getByText("Founder and Principal, Ruiz Risk Advisory")).toBeTruthy();
    expect(screen.getByText("StartX")).toBeTruthy();
    expect(screen.getByText("Chief Data & AI Officer")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Yes, that’s me" }));
    expect(onReply).toHaveBeenCalledWith(replies.primary);
    // Spent: the replies are gone and what was said stays.
    expect(screen.queryByRole("button", { name: "That’s not quite me" })).toBeNull();
    expect(screen.getByText("Yes, that’s me")).toBeTruthy();
  });

  it("a compose reply does not spend the card", () => {
    const onReply = vi.fn();
    render(<CardReplies onReply={onReply} replies={replies} />);
    fireEvent.click(screen.getByRole("button", { name: "Add a note" }));
    expect(onReply).toHaveBeenCalledWith(replies.secondary[1]);
    expect(screen.getByRole("button", { name: "Yes, that’s me" })).toBeTruthy();
  });

  it("a settled card offers no replies", () => {
    render(<CardReplies onReply={vi.fn()} replies={replies} settled />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws facts as labelled rows with chips and logos", () => {
    const block: FactsBlock = {
      type: "facts",
      label: "My prediction",
      note: "From your career",
      rows: [
        { title: "Who comes", text: "The people who decide whether GenAI ships", chips: ["Heads of model risk", "AI governance leads"] },
        { title: "Where", logos: [{ name: "JPMorgan Chase" }, { name: "Citi" }] },
        { title: "For you", text: "A community of model risk leaders.", highlight: true },
      ],
    };
    render(<FactsCard block={block} onReply={vi.fn()} />);
    expect(screen.getByText("My prediction")).toBeTruthy();
    expect(screen.getByText("Heads of model risk")).toBeTruthy();
    expect(document.querySelector("[data-slot='assistant-facts-logos']")?.childElementCount).toBe(2);
    expect(screen.getByText("A community of model risk leaders.")).toBeTruthy();
  });

  it("draws an offer: the host, the dinner, what it includes and what it costs", () => {
    const block: OfferBlock = {
      type: "offer",
      note: "Invited by Ana Ruiz",
      host: { name: "Ana Ruiz", title: "Founder", company: "Ruiz Risk Advisory" },
      headline: "Lumen’s dinner · Model risk leaders at US banks",
      detail: "Thursday, November 19 · Zazil, San Jose · 20 guests",
      includes: [{ title: "Lumen’s own dinner", text: "Ana hosts it" }],
      costs: [{ label: "Dinner", value: "$15,000" }, { label: "Each guest who comes", value: "$400" }],
      fine_print: "You pay only for the guests who actually come.",
    };
    render(<OfferCard block={block} onReply={vi.fn()} />);
    expect(screen.getByText("Hosted by")).toBeTruthy();
    expect(screen.getByText("Lumen’s dinner · Model risk leaders at US banks")).toBeTruthy();
    expect(screen.getByText("$15,000")).toBeTruthy();
    expect(screen.getByText("Lumen’s own dinner")).toBeTruthy();
  });

  it("draws earnings: the amount, the comparison with the picked column, the strip", () => {
    const block: EarningsBlock = {
      type: "earnings",
      label: "Your dinner profit",
      amount: "$15,000",
      compare: [{ label: "Once a month", value: "$8,250", caption: "a month", picked: true }, { label: "Twice a month", value: "$16,500" }],
      strip: { items: [{ label: "Sponsored dinner", value: "$15,000" }, { label: "Your guests", value: "20 × $300" }], total: { label: "Per sponsored dinner", value: "$21,000" } },
      fine_print: "An estimate, not a promise.",
    };
    render(<EarningsCard block={block} onReply={vi.fn()} />);
    expect(screen.getByText("Your dinner profit")).toBeTruthy();
    expect(document.querySelectorAll("[data-picked]").length).toBe(1);
    expect(screen.getByText("$21,000")).toBeTruthy();
  });

  it("draws people as name, title and company, with the counts", () => {
    const block: PeopleBlock = {
      type: "people",
      label: "2,400 profiles",
      people: [{ name: "Sam Garcia", title: "Founder", company: "Northwind" }],
      counts: ["Founders · 1,180"],
      more: 2399,
    };
    render(<PeopleCard block={block} onReply={vi.fn()} />);
    expect(screen.getByText("Sam Garcia")).toBeTruthy();
    expect(screen.getByText("Founders · 1,180")).toBeTruthy();
    expect(screen.getByText("+2399 more")).toBeTruthy();
  });

  it("an upload card sends the chosen file", () => {
    const onFiles = vi.fn();
    const block: UploadBlock = { type: "upload", title: "Drop your member list here", hint: "CSV or Excel", enough: "Name · title · company", assurances: ["Only StartX sees its members"] };
    render(<UploadCard block={block} onFiles={onFiles} onReply={vi.fn()} />);
    const input = document.querySelector("input[type=file]") as HTMLInputElement;
    const file = new File(["a,b"], "members.csv", { type: "text/csv" });
    fireEvent.change(input, { target: { files: [file] } });
    expect(onFiles).toHaveBeenCalledWith([file]);
    expect(screen.getByText("Sent members.csv.")).toBeTruthy();
  });
});

describe("described options", () => {
  it("are rows with a mark and their line, side by side when there are two questions", () => {
    const onAnswer = vi.fn();
    const block: QuestionsBlock = {
      type: "questions",
      request_id: "r2",
      questions: [
        {
          id: "freq",
          header: "How often",
          question: "How often?",
          options: [{ label: "Once a month", description: "12 dinners a year", recommended: true }, { label: "Every week", description: "48 a year" }],
        },
        { id: "city", header: "Where", question: "Where? Pick any.", multi_select: true, options: [{ label: "San Jose", description: "Room for 35" }, { label: "Palo Alto", description: "Closer to the tech teams" }] },
      ],
    };
    render(<QuestionCard block={block} onAnswer={onAnswer} />);
    expect(document.querySelector("[data-slot='assistant-questions-grid']")?.className).toContain("sm:grid-cols-2");
    expect(document.querySelectorAll("[data-slot='assistant-question-option']").length).toBe(4);
    expect(screen.getByText("12 dinners a year")).toBeTruthy();
    // On a phone no word is left alone on a line: the question balanced, what an option means wrapped pretty.
    expect(screen.getByText("Where? Pick any.").className).toContain("text-balance");
    expect(screen.getByText("12 dinners a year").className).toContain("text-pretty");
    expect(screen.getByText("Recommended")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Once a month/ }));
    fireEvent.click(screen.getByRole("button", { name: /San Jose/ }));
    fireEvent.click(screen.getByRole("button", { name: /Palo Alto/ }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onAnswer).toHaveBeenCalledWith(
      { freq: { selected: ["Once a month"] }, city: { selected: ["San Jose", "Palo Alto"] } },
      "How often: Once a month\nWhere: San Jose, Palo Alto",
    );
  });

  it("are named by their label alone, with Recommended and their line as the description (production, 2026-10-18)", () => {
    const block: QuestionsBlock = {
      type: "questions",
      request_id: "r3",
      questions: [
        {
          id: "freq",
          header: "How often",
          question: "How often?",
          multi_select: true,
          options: [
            { label: "Once a month", description: "A fixed Thursday, one room, the same people come back", recommended: true },
            { label: "Every week", description: "48 a year" },
            { label: "Whenever", recommended: true },
          ],
        },
      ],
    };
    render(<QuestionCard block={block} onAnswer={vi.fn()} />);
    // Exact names: the badge and the line are not part of them.
    const monthly = screen.getByRole("button", { name: "Once a month", description: "Recommended A fixed Thursday, one room, the same people come back" });
    const weekly = screen.getByRole("button", { name: "Every week", description: "48 a year" });
    expect(screen.getByRole("button", { name: "Whenever", description: "Recommended" })).toBeTruthy();
    // The pressed state is still there.
    expect(monthly.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(monthly);
    expect(screen.getByRole("button", { name: "Once a month", pressed: true })).toBe(monthly);
    expect(screen.getByRole("button", { name: "Every week", pressed: false })).toBe(weekly);
    // Two rows never share an id.
    expect(monthly.getAttribute("aria-labelledby")).not.toBe(weekly.getAttribute("aria-labelledby"));
  });
});

describe("initials", () => {
  it("are read from words, never from a bracket", async () => {
    const { initialsOf } = await import("../src/components/blocks/card-shell");
    expect(initialsOf("StartX (test)")).toBe("S");
    expect(initialsOf("Clearline (test)")).toBe("C");
    expect(initialsOf("Test Hanna Partnerships")).toBe("HP");
    expect(initialsOf("Ruiz Risk Advisory")).toBe("RR");
  });
});

describe("links on a card", () => {
  it("draws a row's link as a button that opens in a new tab, and never a javascript: one", () => {
    render(
      <FactsCard
        block={{
          type: "facts",
          label: "The Chrome extension",
          rows: [
            { title: "Add it", text: "Add the Country Club extension to Chrome.", link: { label: "Add to Chrome", url: "https://chromewebstore.google.com/detail/x" } },
            { title: "Bad", text: "x", link: { label: "Run me", url: "javascript:alert(1)" } },
          ],
        }}
        onReply={() => undefined}
      />,
    );
    const link = screen.getByRole("link", { name: /Add to Chrome/ });
    expect(link.getAttribute("href")).toBe("https://chromewebstore.google.com/detail/x");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(screen.queryByRole("link", { name: /Run me/ })).toBeNull();
  });

  it("makes a web address in a row's words a link", () => {
    render(
      <FactsCard
        block={{ type: "facts", rows: [{ title: "Add it", text: "Add it here: https://example.com/a-very-long-path then done" }] }}
        onReply={() => undefined}
      />,
    );
    const link = screen.getByRole("link", { name: "https://example.com/a-very-long-path" });
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("an open reply opens the page and sends nothing", () => {
    const opened = vi.spyOn(window, "open").mockImplementation(() => null);
    const onReply = vi.fn();
    render(
      <CardReplies
        onReply={onReply}
        replies={{ primary: { label: "Done" }, secondary: [{ label: "Add to Chrome", action: "open", url: "https://example.com/x" }] }}
      />,
    );
    fireEvent.click(screen.getByText("Add to Chrome"));
    expect(opened).toHaveBeenCalledWith("https://example.com/x", "_blank", "noopener,noreferrer");
    expect(onReply).not.toHaveBeenCalled();
    expect(screen.getByText("Done")).toBeTruthy();
    opened.mockRestore();
  });
});
