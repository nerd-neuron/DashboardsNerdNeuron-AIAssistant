import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuestionCard } from "../src/components/blocks/question-card";
import { textAreaReady, textAreaSettings } from "../src/text-area";
import type { QuestionsBlock, TextAreaSpec } from "../src/types";

const EXAMPLES = ["Buying commercial real estate together", "Pooling a deal flow for seed-stage founders", "Sharing what we learn about hiring"];

function spec(extra: Partial<TextAreaSpec> = {}): TextAreaSpec {
  return { examples: EXAMPLES, min_rows: 2, max_rows: 3, rotate_ms: 2500, max_chars: 600, submit_label: "Continue", skip_label: null, required: true, ...extra };
}

function block(extra: Partial<TextAreaSpec> = {}, over: Partial<QuestionsBlock> = {}): QuestionsBlock {
  return {
    type: "questions",
    request_id: "r1",
    questions: [
      { id: "club_about", header: "Your club", question: "What is your dinner club about?", options: [], allow_other: false, input: "text_area", text_area: spec(extra) },
    ],
    ...over,
  };
}

function reduceMotion(on: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: on && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const field = () => screen.getByLabelText("What is your dinner club about?") as HTMLTextAreaElement;
const shown = () => [...document.querySelectorAll("[data-slot=assistant-textarea-examples] .ta-layer")].map((el) => `${el.getAttribute("data-phase")}:${el.textContent}`);
const current = () => document.querySelector("[data-slot=assistant-textarea-examples] .ta-layer[data-phase]:not([data-phase=out])")?.textContent;
const tick = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
const setVisibility = (state: "visible" | "hidden") => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  reduceMotion(false);
});
afterEach(() => {
  setVisibility("visible");
  vi.useRealTimers();
});

describe("the multi-line card", () => {
  it("is a real textarea of two rows whose own placeholder is the first example, with the question as its label", () => {
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    expect(field().tagName).toBe("TEXTAREA");
    expect(field().rows).toBe(2);
    expect(field().placeholder).toBe(EXAMPLES[0]);
    expect(field().maxLength).toBe(600);
    expect(current()).toBe(EXAMPLES[0]);
  });

  it("rotates to the next example every rotate_ms, the old one leaving while the new comes in, and wraps round", async () => {
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    await tick(2499);
    expect(current()).toBe(EXAMPLES[0]);
    await tick(2);
    expect(shown()).toEqual([`out:${EXAMPLES[0]}`, `in:${EXAMPLES[1]}`]);
    await tick(400);
    expect(shown()).toEqual([`in:${EXAMPLES[1]}`]);
    await tick(2500);
    await tick(2500);
    expect(current()).toBe(EXAMPLES[0]);
  });

  it("honours a different rotate_ms", async () => {
    render(<QuestionCard block={block({ rotate_ms: 4000 })} onAnswer={() => {}} />);
    await tick(3900);
    expect(current()).toBe(EXAMPLES[0]);
    await tick(200);
    expect(current()).toBe(EXAMPLES[1]);
  });

  it("hides the examples the moment something is typed, and stops rotating", async () => {
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    fireEvent.change(field(), { target: { value: "A" } });
    expect(document.querySelector("[data-slot=assistant-textarea-examples]")).toBeNull();
    await tick(10000);
    expect(document.querySelector("[data-slot=assistant-textarea-examples]")).toBeNull();
  });

  it("brings the examples back when the field is cleared, on the example it was on, and resumes", async () => {
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    await tick(2600);
    expect(current()).toBe(EXAMPLES[1]);
    fireEvent.change(field(), { target: { value: "x" } });
    await tick(8000);
    fireEvent.change(field(), { target: { value: "" } });
    expect(current()).toBe(EXAMPLES[1]);
    await tick(2600);
    expect(current()).toBe(EXAMPLES[2]);
  });

  it("pauses while the tab is hidden and resumes when it is back", async () => {
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    setVisibility("hidden");
    await tick(12000);
    expect(current()).toBe(EXAMPLES[0]);
    setVisibility("visible");
    await tick(2600);
    expect(current()).toBe(EXAMPLES[1]);
  });

  it("keeps rotating while the empty field is focused", async () => {
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    field().focus();
    await tick(2600);
    expect(current()).toBe(EXAMPLES[1]);
  });

  it("is a plain crossfade, no blur or travel, under reduced motion", async () => {
    reduceMotion(true);
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    expect(document.querySelector("[data-slot=assistant-textarea]")?.getAttribute("data-reduced")).toBe("true");
    const css = document.querySelector("style[data-assistant-textarea]")?.textContent ?? "";
    expect(css).toMatch(/\[data-reduced="true"\] \.ta-layer\[data-phase="in"\] \{ animation: ta-fade-in/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });

  it("reserves the room of the tallest example and wraps long ones to the row cap, so nothing shifts as they change", () => {
    const long = "A very long example sentence ".repeat(12);
    render(<QuestionCard block={block({ examples: ["Short", long] })} onAnswer={() => {}} />);
    const mirrors = [...document.querySelectorAll("[data-slot=assistant-textarea-sizer] .ta-text")].map((el) => el.textContent);
    expect(mirrors).toContain(long.trim());
    expect(mirrors).toContain("Short");
    const root = document.querySelector("[data-slot=assistant-textarea]") as HTMLElement;
    expect(root.style.getPropertyValue("--ta-max")).toBe("3");
    expect(root.style.getPropertyValue("--ta-min")).toBe("2");
    expect(document.querySelector("style[data-assistant-textarea]")?.textContent).toMatch(/max-height: calc\(var\(--ta-max\)/);
    expect(document.querySelector("style[data-assistant-textarea]")?.textContent).toMatch(/-webkit-line-clamp: var\(--ta-max\)/);
  });

  it("caps the rows at max_rows, never below min_rows", () => {
    expect(textAreaSettings({ examples: ["a"], min_rows: 3, max_rows: 2 }).maxRows).toBe(3);
    expect(textAreaSettings({ examples: ["a"], max_rows: 3 }).maxRows).toBe(3);
  });

  it("starts with Continue disabled and enables it for non-blank text only", () => {
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    const button = screen.getByRole("button", { name: "Continue" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(field(), { target: { value: "   \n " } });
    expect(button.disabled).toBe(true);
    fireEvent.change(field(), { target: { value: "Real estate" } });
    expect(button.disabled).toBe(false);
  });

  it("sends the trimmed text, newlines kept, through the card's own answer path", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    fireEvent.change(field(), { target: { value: "  Line one\nLine two  " } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith({ club_about: { selected: [], other: "Line one\nLine two" } }, "Line one\nLine two");
  });

  it("Enter is a new line; Cmd+Enter and Ctrl+Enter send, once", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    fireEvent.change(field(), { target: { value: "Hello" } });
    expect(fireEvent.keyDown(field(), { key: "Enter" })).toBe(true);
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.keyDown(field(), { key: "Enter", metaKey: true });
    fireEvent.keyDown(field(), { key: "Enter", ctrlKey: true });
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it("Cmd+Enter on an empty required field sends nothing", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    fireEvent.keyDown(field(), { key: "Enter", metaKey: true });
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("shows the counter only near the limit", () => {
    render(<QuestionCard block={block({ max_chars: 100 })} onAnswer={() => {}} />);
    fireEvent.change(field(), { target: { value: "x".repeat(50) } });
    expect(document.querySelector("[data-slot=assistant-textarea-count]")).toBeNull();
    fireEvent.change(field(), { target: { value: "x".repeat(90) } });
    expect(document.querySelector("[data-slot=assistant-textarea-count]")?.textContent).toBe("90 / 100");
  });

  it("offers a skip link only when there is a label, and sends it as the selected option", () => {
    const onAnswer = vi.fn();
    const { unmount } = render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    expect(screen.queryByRole("button", { name: "Skip for now" })).toBeNull();
    unmount();
    render(<QuestionCard block={block({ skip_label: "Skip for now" })} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(onAnswer).toHaveBeenCalledWith({ club_about: { selected: ["Skip for now"] } }, "Skip for now");
  });

  it("with required false, Continue works on an empty field and sends the skip label", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block({ required: false, skip_label: "Nothing to add" })} onAnswer={onAnswer} />);
    const button = screen.getByRole("button", { name: "Continue" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(onAnswer).toHaveBeenCalledWith({ club_about: { selected: ["Nothing to add"] } }, "Nothing to add");
  });

  it("is spent after sending: no second send, no rotation", async () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    fireEvent.change(field(), { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.keyDown(field(), { key: "Enter", metaKey: true });
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("collapses to the person's answer once answered, and runs no timer", async () => {
    render(
      <QuestionCard
        block={block({}, { answers: { club_about: { selected: [], other: "Commercial real estate\nand its people" } }, answered_at: "2026-10-23T10:00:00Z" })}
        onAnswer={() => {}}
      />,
    );
    expect(document.querySelector("textarea")).toBeNull();
    expect(document.querySelector("[data-slot=assistant-textarea-answer]")?.textContent).toBe("Commercial real estate\nand its people");
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows the skip label when it was skipped", () => {
    render(<QuestionCard block={block({ skip_label: "Skip for now" }, { answers: { club_about: { selected: ["Skip for now"] } } })} onAnswer={() => {}} />);
    expect(document.querySelector("textarea")).toBeNull();
    expect(screen.getByText("Skip for now")).toBeTruthy();
  });

  it("clears its timers when it unmounts", () => {
    const { unmount } = render(<QuestionCard block={block()} onAnswer={() => {}} />);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a single example does not rotate", async () => {
    render(<QuestionCard block={block({ examples: ["Only one"] })} onAnswer={() => {}} />);
    await tick(10000);
    expect(current()).toBe("Only one");
    expect(shown()).toEqual(["rest:Only one"]);
  });

  it("falls back to a plain typed question when the kind has no payload", () => {
    const plain: QuestionsBlock = { type: "questions", request_id: "r", questions: [{ id: "q", header: "h", question: "Say it", options: [], input: "text_area" }] };
    render(<QuestionCard block={plain} onAnswer={() => {}} />);
    expect(document.querySelector("[data-slot=assistant-question-typed]")).not.toBeNull();
    expect(document.querySelector("[data-slot=assistant-textarea]")).toBeNull();
    expect((screen.getByLabelText("Say it") as HTMLInputElement).tagName).toBe("INPUT");
  });

  it("an unknown input kind still draws the plain typed question", () => {
    const odd = { type: "questions", request_id: "r", questions: [{ id: "q", header: "h", question: "Say it", options: [], input: "hologram" }] } as unknown as QuestionsBlock;
    render(<QuestionCard block={odd} onAnswer={() => {}} />);
    expect((screen.getByLabelText("Say it") as HTMLInputElement).tagName).toBe("INPUT");
  });

  it("reads a hand-built payload defensively", () => {
    const s = textAreaSettings({ examples: ["  a ", "", 5 as unknown as string, "b", "c", "d", "e", "f", "g"], rotate_ms: 5, max_chars: -3 });
    expect(s.examples).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(s.rotateMs).toBe(1200);
    expect(s.maxChars).toBe(1);
    expect(textAreaSettings(undefined).examples).toEqual([]);
    expect(textAreaReady("  ", true)).toBe(false);
    expect(textAreaReady("", false)).toBe(true);
  });
});

describe("a pre-filled answer", () => {
  const DRAFT = "Tech executives in the Bay Area";

  it("opens in the field, with no examples over it and Continue ready, and sends as it is", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block({ value: `  ${DRAFT} ` })} onAnswer={onAnswer} />);
    expect(field().value).toBe(DRAFT);
    expect(current()).toBeUndefined();
    const button = screen.getByRole("button", { name: "Continue" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(onAnswer).toHaveBeenCalledWith({ club_about: { selected: [], other: DRAFT } }, DRAFT);
  });

  it("is edited like anything typed: the edit is what is sent", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block({ value: DRAFT })} onAnswer={onAnswer} />);
    fireEvent.change(field(), { target: { value: "CTOs in San Francisco" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(onAnswer).toHaveBeenCalledWith({ club_about: { selected: [], other: "CTOs in San Francisco" } }, "CTOs in San Francisco");
  });

  it("is nothing when empty, blank or not text, and never longer than max_chars", () => {
    expect(textAreaSettings(spec({ value: "" })).value).toBe("");
    expect(textAreaSettings(spec({ value: null })).value).toBe("");
    expect(textAreaSettings(spec({ value: 7 as unknown as string })).value).toBe("");
    expect(textAreaSettings(spec({ value: "abcdef", max_chars: 3 })).value).toBe("abc");
    render(<QuestionCard block={block({ value: "   " })} onAnswer={() => {}} />);
    expect(field().value).toBe("");
    expect(current()).toBe(EXAMPLES[0]);
  });
});
