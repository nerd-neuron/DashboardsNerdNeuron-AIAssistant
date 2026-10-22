import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { QuestionCard } from "../src/components/blocks/question-card";
import type { QuestionsBlock } from "../src/types";

const companies: QuestionsBlock = {
  type: "questions",
  request_id: "r1",
  questions: [
    {
      id: "companies",
      header: "Companies",
      question: "Which companies?",
      multi_select: true,
      allow_other: true,
      other_label: "Add a company",
      options: [{ label: "Acme" }, { label: "Beta" }],
    },
  ],
};

/** Opens the add-own field and types into it WITHOUT pressing Enter. */
function typeOnly(text: string) {
  if (!screen.queryByLabelText(/Your own answer/)) fireEvent.click(screen.getByRole("button", { name: /Add a company/ }));
  fireEvent.change(screen.getByLabelText(/Your own answer/), { target: { value: text } });
}

describe("a typed entry that was not entered with Enter", () => {
  it("Continue takes it as a pick, trimmed, beside what was ticked", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={companies} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "Acme" }));
    typeOnly("   Fieldmark   Advisory  ");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onAnswer).toHaveBeenCalledWith(
      { companies: { selected: ["Acme"], others: ["Fieldmark Advisory"], other: "Fieldmark Advisory" } },
      "Acme, Fieldmark Advisory",
    );
  });

  it("makes Continue ready on its own, and a blank field adds nothing", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={companies} onAnswer={onAnswer} />);
    const cont = screen.getByRole("button", { name: /Continue/ });
    typeOnly("   ");
    expect(cont).toHaveProperty("disabled", true);
    typeOnly("Gamma");
    expect(cont).toHaveProperty("disabled", false);
    fireEvent.click(cont);
    expect(onAnswer.mock.calls[0][0].companies.others).toEqual(["Gamma"]);
  });

  it("does not repeat an option, or an entry already added", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={companies} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "Beta" }));
    typeOnly("acme");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onAnswer.mock.calls[0][0].companies).toEqual({ selected: ["Beta"] });
  });

  it("does not repeat an earlier entry", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={companies} onAnswer={onAnswer} />);
    typeOnly("Gamma");
    fireEvent.submit(screen.getByLabelText(/Your own answer/).closest("form") as HTMLFormElement);
    typeOnly("gamma");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onAnswer.mock.calls[0][0].companies.others).toEqual(["Gamma"]);
  });

  it("stops at the five-entry cap", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={companies} onAnswer={onAnswer} />);
    for (const word of ["a1", "b2", "c3", "d4"]) {
      typeOnly(word);
      fireEvent.submit(screen.getByLabelText(/Your own answer/).closest("form") as HTMLFormElement);
    }
    typeOnly("e5");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onAnswer.mock.calls[0][0].companies.others).toEqual(["a1", "b2", "c3", "d4", "e5"]);
  });

  it("a one-choice question with a half-typed answer sends it", () => {
    const onAnswer = vi.fn();
    const two: QuestionsBlock = {
      ...companies,
      questions: [
        { ...companies.questions[0], multi_select: false },
        { id: "when", header: "When", question: "When?", options: [{ label: "Soon" }, { label: "Later" }], allow_other: false },
      ],
    };
    render(<QuestionCard block={two} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "Soon" }));
    typeOnly("Zeta");
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onAnswer.mock.calls[0][0].companies).toEqual({ selected: [], other: "Zeta" });
  });

  it("an unbroken name wraps inside its row", () => {
    const long = "L".repeat(80);
    const rows: QuestionsBlock = {
      ...companies,
      questions: [{ ...companies.questions[0], options: [{ label: long, description: "Where you were CMO" }] }],
    };
    render(<QuestionCard block={rows} onAnswer={vi.fn()} />);
    const label = screen.getByText(long);
    expect(label.className).toContain("[overflow-wrap:anywhere]");
    expect(label.className).toContain("min-w-0");
    expect(screen.getByText("Where you were CMO").className).toContain("[overflow-wrap:anywhere]");
  });
});
