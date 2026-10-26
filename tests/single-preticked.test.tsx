import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { QuestionCard } from "../src/components/blocks/question-card";
import type { QuestionsBlock } from "../src/types";

// Production QA, 2026-10-27: the theme card arrived with the suggestion ticked and no Continue, so keeping it meant
// tapping the ticked option again, which nobody saw.
const theme: QuestionsBlock = {
  type: "questions",
  request_id: "r-theme",
  questions: [
    {
      id: "theme",
      header: "Theme",
      question: "Your dinner topic",
      options: [
        { label: "Buying commercial real estate together", description: "From what you told me", selected: true },
        { label: "Valuing income-producing buildings", description: "From your years in Credit Risk" },
      ],
    },
  ],
};

const money: QuestionsBlock = {
  type: "questions",
  request_id: "r-money",
  questions: [{ id: "monetize", header: "Money", question: "Do you want to make money from your club?", options: [{ label: "Yes" }, { label: "No" }] }],
};

describe("a one-choice card that arrives with an option ticked", () => {
  it("shows Continue, which keeps the ticked option", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={theme} onAnswer={onAnswer} />);
    const cont = screen.getByRole("button", { name: /Continue/ });
    expect(cont).toHaveProperty("disabled", false);
    fireEvent.click(cont);
    expect(onAnswer).toHaveBeenCalledWith(
      { theme: { selected: ["Buying commercial real estate together"] } },
      "Buying commercial real estate together",
    );
  });

  it("still answers on the tap of another option", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={theme} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: /Valuing income-producing buildings/ }));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith({ theme: { selected: ["Valuing income-producing buildings"] } }, "Valuing income-producing buildings");
    expect(screen.queryByRole("button", { name: /Continue/ })).toBeNull();
  });

  it("sends their own words instead of the tick when they typed some and pressed Continue", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={theme} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: /Add/ }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Owning buildings as a group" } });
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onAnswer).toHaveBeenCalledWith({ theme: { selected: [], other: "Owning buildings as a group" } }, "Owning buildings as a group");
  });
});

describe("a one-choice card with nothing ticked", () => {
  it("stays tap-to-answer, with no Continue (the money Yes/No card)", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={money} onAnswer={onAnswer} />);
    expect(screen.queryByRole("button", { name: /Continue/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(onAnswer).toHaveBeenCalledWith({ monetize: { selected: ["Yes"] } }, "Yes");
  });
});
