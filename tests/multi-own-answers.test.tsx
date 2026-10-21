import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { answerText, QuestionCard } from "../src/components/blocks/question-card";
import type { QuestionsBlock } from "../src/types";

const goals: QuestionsBlock = {
  type: "questions",
  request_id: "r1",
  questions: [
    {
      id: "goals",
      header: "Goals",
      question: "What do you want?",
      multi_select: true,
      allow_other: true,
      other_label: "Add your own",
      options: [{ label: "Meet peers" }, { label: "Raise money" }],
    },
  ],
};

function add(text: string) {
  // After a refusal the field stays open; otherwise the chip opens it.
  if (!screen.queryByLabelText(/Your own answer/)) fireEvent.click(screen.getByRole("button", { name: /Add your own/ }));
  const field = screen.getByLabelText(/Your own answer/);
  fireEvent.change(field, { target: { value: text } });
  fireEvent.submit(field.closest("form") as HTMLFormElement);
}

describe("several own answers on a multi-select card", () => {
  it("adds each entry as a selected chip and sends them as a list, with `other` joined for an older backend", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={goals} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "Meet peers" }));
    add("  Find a   co-founder ");
    add("Hire a chef");
    expect(screen.getByRole("button", { name: "Remove Find a co-founder" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("Added Hire a chef");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onAnswer).toHaveBeenCalledWith(
      { goals: { selected: ["Meet peers"], others: ["Find a co-founder", "Hire a chef"], other: "Find a co-founder, Hire a chef" } },
      "Meet peers, Find a co-founder, Hire a chef",
    );
  });

  it("Continue is ready on own entries alone, and removing the last one disables it again", () => {
    render(<QuestionCard block={goals} onAnswer={vi.fn()} />);
    const cont = screen.getByRole("button", { name: /Continue/ });
    expect(cont).toHaveProperty("disabled", true);
    add("Learn");
    expect(cont).toHaveProperty("disabled", false);
    fireEvent.click(screen.getByRole("button", { name: "Remove Learn" }));
    expect(cont).toHaveProperty("disabled", true);
    expect(screen.getByRole("status").textContent).toBe("Removed Learn");
  });

  it("stops at five: the add chip goes and a hint says why; removing one brings it back", () => {
    render(<QuestionCard block={goals} onAnswer={vi.fn()} />);
    for (const word of ["a1", "b2", "c3", "d4", "e5"]) add(word);
    expect(screen.queryByRole("button", { name: /Add your own/ })).toBeNull();
    expect(screen.getByText("You can add up to 5.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove c3" }));
    expect(screen.getByRole("button", { name: /Add your own/ })).toBeTruthy();
  });

  it("refuses a duplicate of an option or of another entry, in any case, and an empty one", () => {
    render(<QuestionCard block={goals} onAnswer={vi.fn()} />);
    add("meet PEERS");
    expect(screen.getByRole("alert").textContent).toContain("already there");
    add("   ");
    add("Mine");
    add("mine");
    expect(screen.getAllByRole("button", { name: "Remove Mine" })).toHaveLength(1);
    expect(screen.getByRole("alert").textContent).toContain("already there");
  });

  it("caps an entry at 80 characters on the field and in what it keeps", () => {
    render(<QuestionCard block={goals} onAnswer={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Add your own/ }));
    expect(screen.getByLabelText(/Your own answer/).getAttribute("maxlength")).toBe("80");
    const field = screen.getByLabelText(/Your own answer/);
    fireEvent.change(field, { target: { value: "x".repeat(120) } });
    fireEvent.submit(field.closest("form") as HTMLFormElement);
    expect(screen.getByRole("button", { name: `Remove ${"x".repeat(80)}` })).toBeTruthy();
  });

  it("Escape cancels the field and keeps what was added", () => {
    render(<QuestionCard block={goals} onAnswer={vi.fn()} />);
    add("Kept");
    fireEvent.click(screen.getByRole("button", { name: /Add your own/ }));
    fireEvent.keyDown(screen.getByLabelText(/Your own answer/), { key: "Escape" });
    expect(screen.queryByLabelText(/Your own answer/)).toBeNull();
    expect(screen.getByRole("button", { name: "Remove Kept" })).toBeTruthy();
  });

  it("draws own entries as rows on a described card", () => {
    const described: QuestionsBlock = {
      ...goals,
      questions: [{ ...goals.questions[0], options: [{ label: "Meet peers", description: "People like you" }] }],
    };
    const onAnswer = vi.fn();
    render(<QuestionCard block={described} onAnswer={onAnswer} />);
    add("One");
    add("Two");
    expect(screen.getAllByText("Your own · tap to remove")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onAnswer.mock.calls[0][0].goals.others).toEqual(["One", "Two"]);
  });

  it("a one-choice question keeps exactly one own answer and the same payload", () => {
    const onAnswer = vi.fn();
    const single: QuestionsBlock = { ...goals, questions: [{ ...goals.questions[0], multi_select: false }] };
    render(<QuestionCard block={single} onAnswer={onAnswer} />);
    add("Only");
    expect(onAnswer).toHaveBeenCalledWith({ goals: { selected: [], other: "Only" } }, "Only");
  });

  it("reads an answered card from `others`, or from an old `other`", () => {
    expect(answerText(goals.questions, { goals: { selected: ["A"], others: ["b", "c"], other: "b, c" } })).toBe("A, b, c");
    expect(answerText(goals.questions, { goals: { selected: ["A"], other: "b" } })).toBe("A, b");
  });

  it("shows an answered card's own entries as ticked and offers nothing to add", () => {
    render(<QuestionCard block={{ ...goals, answers: { goals: { selected: ["Meet peers"], others: ["Mine", "Yours"] } } }} onAnswer={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Add your own/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Continue/ })).toBeNull();
  });
});
