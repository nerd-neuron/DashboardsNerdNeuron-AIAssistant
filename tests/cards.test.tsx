import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FocusSwitchCard } from "../src/components/blocks/focus-switch-card";
import { answerText, QuestionCard } from "../src/components/blocks/question-card";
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

  it("takes the person's own words as Other", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={one} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: /Add/ }));
    const field = screen.getByLabelText(/Your own answer/);
    fireEvent.change(field, { target: { value: "About 12" } });
    fireEvent.submit(field.closest("form") as HTMLFormElement);
    expect(onAnswer).toHaveBeenCalledWith({ size: { selected: [], other: "About 12" } }, "About 12");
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

  it("moves only on the person's yes", () => {
    const onOpen = vi.fn();
    const onStay = vi.fn();
    render(<FocusSwitchCard block={block} onOpen={onOpen} onStay={onStay} />);
    expect(screen.getByText(/You're on/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Open Northwind dinner/ }));
    expect(onOpen).toHaveBeenCalledWith(block);
    expect(screen.getByText("Opened Northwind dinner.")).toBeTruthy();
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
