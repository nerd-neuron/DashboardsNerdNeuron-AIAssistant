import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuestionCard } from "../src/components/blocks/question-card";
import { SCAN_MS, SETTLE_MS, VERIFIED_MS, VERIFIED_REDUCED_MS } from "../src/components/blocks/signature-answer";
import { nameMatches, normalName } from "../src/signature";
import type { QuestionsBlock } from "../src/types";

const NAME = "José Núñez";

function block(extra: Partial<QuestionsBlock> = {}): QuestionsBlock {
  return {
    type: "questions",
    request_id: "r1",
    questions: [
      {
        id: "credit_sign:o1",
        header: "Your signature",
        question: "Type your full name to sign",
        options: [{ label: "Not now", description: "Sign it later on your Contract tab" }],
        allow_other: false,
        input: "signature",
        signature: {
          expected_name: NAME,
          first_name: "José",
          document: "Credit agreement",
          detail: "$8,000 buys $8,000 of credit for 12 months",
          match: "name",
          later_label: "Not now",
          later_hint: "Sign it later on your Contract tab",
        },
      },
    ],
    ...extra,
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

const field = () => screen.getByLabelText("Type your full name to sign") as HTMLInputElement;
const state = () => document.querySelector("[data-slot=assistant-signature]")?.getAttribute("data-state");
const type = (value: string) => fireEvent.change(field(), { target: { value } });
// In small steps, each flushed: a phase's timer is only started after the render the previous one caused.
const wait = async (ms: number) => {
  for (let left = ms; left > 0; left -= 25) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(25, left));
    });
  }
};

beforeEach(() => {
  vi.useFakeTimers();
  reduceMotion(false);
});
afterEach(() => {
  vi.useRealTimers();
  reduceMotion(false);
});

describe("the name rule", () => {
  it("folds case, accents, spacing and curly punctuation, and nothing else", () => {
    expect(normalName("  JOSÉ   O’Brien–Núñez ")).toBe("jose o'brien-nunez");
    expect(nameMatches("jose nunez", NAME)).toBe(true);
    expect(nameMatches("Jose", NAME)).toBe(false);
    expect(nameMatches("Josef Nunez", NAME)).toBe(false);
    expect(nameMatches("", "")).toBe(false);
  });
});

describe("the signing line", () => {
  it("shows the expected name as a faint ghost on the line, with what is being signed", () => {
    render(<QuestionCard block={block()} onAnswer={vi.fn()} />);
    expect(screen.getByText("Credit agreement")).toBeTruthy();
    expect(screen.getByText(/\$8,000 buys/)).toBeTruthy();
    const ink = document.querySelector("[data-slot=assistant-signature-ink]");
    expect(ink?.textContent).toBe(NAME);
    expect(ink?.querySelector(".sig-ghost")).toBeTruthy();
    expect(field().value).toBe("");
    expect(field().className).toContain("sig-input");
    expect(screen.getByText("Sign here")).toBeTruthy();
  });

  it("inks what is typed and leaves only the rest of the name as ghost", () => {
    render(<QuestionCard block={block()} onAnswer={vi.fn()} />);
    type("Jos");
    const ink = document.querySelector("[data-slot=assistant-signature-ink]");
    expect(ink?.querySelectorAll(".sig-ch")).toHaveLength(3);
    expect(ink?.querySelector(".sig-ghost")?.textContent).toBe("é Núñez");
  });

  it("never signs for a partial or a wrong name", async () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    type("José");
    await wait(5000);
    type("José Nuñes");
    await wait(5000);
    type("Maria Garcia");
    await wait(5000);
    expect(onAnswer).not.toHaveBeenCalled();
    expect(state()).toBe("idle");
    expect(document.querySelector(".sig-field")?.getAttribute("data-state")).toBe("idle");
  });

  it("points at the name gently after a pause, never in an alarm colour", async () => {
    render(<QuestionCard block={block()} onAnswer={vi.fn()} />);
    type("Maria Garcia");
    expect(screen.queryByText(/This should match your name/)).toBeNull();
    await wait(1500);
    const hint = screen.getByText(/This should match your name/);
    expect(hint.textContent).toContain(NAME);
    expect(hint.className).not.toMatch(/destructive|red/);
  });

  it("scans a whole name after a settle, then signs exactly once", async () => {
    const onAnswer = vi.fn(async () => true);
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    type(NAME);
    expect(state()).toBe("settling");
    await wait(SETTLE_MS - 50);
    expect(state()).toBe("settling");
    await wait(60);
    expect(state()).toBe("scanning");
    expect(screen.getByText("Checking your signature")).toBeTruthy();
    expect(onAnswer).not.toHaveBeenCalled();
    await wait(SCAN_MS);
    expect(state()).toBe("verified");
    expect(screen.getByText(`Verified: ${NAME}`)).toBeTruthy();
    expect(field().readOnly).toBe(true);
    expect(onAnswer).not.toHaveBeenCalled();
    await wait(VERIFIED_MS + 10);
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith({ "credit_sign:o1": { selected: [], other: NAME } }, NAME);
    expect(state()).toBe("signed");
    expect(screen.getByText("Signed. Thank you, José.")).toBeTruthy();
    await wait(10000);
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it("restarts the settle when typing continues, so a trailing typo can still be fixed", async () => {
    const onAnswer = vi.fn(async () => true);
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    type(NAME);
    await wait(300);
    type(`${NAME}x`);
    await wait(2000);
    expect(state()).toBe("idle");
    expect(onAnswer).not.toHaveBeenCalled();
    type(NAME);
    await wait(SETTLE_MS + SCAN_MS + VERIFIED_MS + 50);
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it("accepts the name without accents, in any case and spacing", async () => {
    const onAnswer = vi.fn(async () => true);
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    type("jose   nunez");
    await wait(SETTLE_MS + SCAN_MS + VERIFIED_MS + 50);
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith({ "credit_sign:o1": { selected: [], other: "jose nunez" } }, "jose nunez");
  });

  it("shows progress while a slow send is out and the field stays locked", async () => {
    let finish: (ok: boolean) => void = () => {};
    const onAnswer = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    type(NAME);
    await wait(SETTLE_MS + SCAN_MS + VERIFIED_MS + 10);
    expect(state()).toBe("signing");
    expect(screen.getByText("Signing")).toBeTruthy();
    expect(field().readOnly).toBe(true);
    await wait(8000);
    expect(onAnswer).toHaveBeenCalledTimes(1);
    await act(async () => finish(true));
    expect(state()).toBe("signed");
  });

  it("unlocks with a message when the send fails, and Try again runs it once more", async () => {
    const onAnswer = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    type(NAME);
    await wait(SETTLE_MS + SCAN_MS + VERIFIED_MS + 10);
    expect(state()).toBe("error");
    expect(screen.getByText(/didn’t go through/)).toBeTruthy();
    expect(field().readOnly).toBe(false);
    expect(onAnswer).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(state()).toBe("scanning");
    await wait(SCAN_MS + VERIFIED_MS + 10);
    expect(onAnswer).toHaveBeenCalledTimes(2);
    expect(state()).toBe("signed");
  });

  it("does not send twice under StrictMode", async () => {
    const onAnswer = vi.fn(async () => true);
    render(
      <StrictMode>
        <QuestionCard block={block()} onAnswer={onAnswer} />
      </StrictMode>,
    );
    type(NAME);
    await wait(SETTLE_MS + SCAN_MS + VERIFIED_MS + 50);
    await wait(5000);
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it("Not now is the old option: the same answer, and nothing is signed", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "Sign it later on your Contract tab" }));
    expect(onAnswer).toHaveBeenCalledWith({ "credit_sign:o1": { selected: ["Not now"] } }, "Not now");
  });

  it("with less motion: no sweep, a 600 ms confirmation, then it signs", async () => {
    reduceMotion(true);
    const onAnswer = vi.fn(async () => true);
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    type(NAME);
    await wait(SETTLE_MS + 10);
    expect(state()).toBe("verified");
    expect(onAnswer).not.toHaveBeenCalled();
    await wait(VERIFIED_REDUCED_MS - 20);
    expect(onAnswer).not.toHaveBeenCalled();
    await wait(40);
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it("after a reload draws the signed receipt from the saved answer, with no field", () => {
    render(
      <QuestionCard
        block={block({ answers: { "credit_sign:o1": { selected: [], other: NAME } }, answered_at: "2026-10-22T08:30:00Z" })}
        onAnswer={vi.fn()}
      />,
    );
    expect(state()).toBe("signed");
    expect(screen.queryByLabelText("Type your full name to sign")).toBeNull();
    expect(document.querySelector("[data-slot=assistant-signature-ink]")?.textContent).toBe(NAME);
    expect(screen.getByText("Signed")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /later/ })).toBeNull();
  });

  it("after Not now draws that it waits, with nothing to type", () => {
    render(
      <QuestionCard
        block={block({ answers: { "credit_sign:o1": { selected: ["Not now"] } }, answered_at: "2026-10-22T08:30:00Z" })}
        onAnswer={vi.fn()}
      />,
    );
    expect(screen.getByText(/Not signed yet/)).toBeTruthy();
    expect(screen.queryByLabelText("Type your full name to sign")).toBeNull();
  });

  it("is a plain typed question when the card carries no signature payload", () => {
    const plain = block();
    plain.questions[0].signature = undefined;
    render(<QuestionCard block={plain} onAnswer={vi.fn()} />);
    expect(document.querySelector("[data-slot=assistant-signature]")).toBeNull();
    expect(document.querySelector("[data-slot=assistant-question-typed]")).toBeTruthy();
  });

  it("keeps the field at 16 px or more on a phone", () => {
    render(<QuestionCard block={block()} onAnswer={vi.fn()} />);
    const css = document.querySelector("style[data-assistant-signature]")?.textContent ?? "";
    expect(css).toMatch(/clamp\(1\.3rem/);
  });
});
