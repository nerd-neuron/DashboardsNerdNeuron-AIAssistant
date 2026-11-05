import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { QuestionCard } from "../src/components/blocks/question-card";
import type { AssistantQuestion, QuestionsBlock } from "../src/types";

function block(question: Partial<AssistantQuestion>, extra: Partial<QuestionsBlock> = {}): QuestionsBlock {
  return {
    type: "questions",
    request_id: "r1",
    questions: [{ id: "q", header: "Products", question: "What do you sell?", options: [], ...question }],
    ...extra,
  };
}

const OPTIONS = [{ label: "Software" }, { label: "Services" }, { label: "Hardware" }];

describe("an optional question (skip_label)", () => {
  it("shows a quiet Skip on a one-choice card that answers on the tap, and sends the label", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block({ options: OPTIONS, skip_label: "Skip" })} onAnswer={onAnswer} />);
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onAnswer).toHaveBeenCalledWith({ q: { selected: ["Skip"] } }, "Skip");
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    expect(screen.getByText("Skipped")).toBeTruthy();
  });

  it("sits beside Continue on a multi-select card, and skips whatever was ticked", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block({ options: OPTIONS, multi_select: true, skip_label: "Not now" })} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("button", { name: "Software" }));
    expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(onAnswer).toHaveBeenCalledWith({ q: { selected: ["Not now"] } }, "Not now");
  });

  it("skips a typed answer without what was half-typed", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block({ input: "linkedin", skip_label: "Skip" })} onAnswer={onAnswer} />);
    fireEvent.change(screen.getByLabelText("What do you sell?"), { target: { value: "jan" } });
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onAnswer).toHaveBeenCalledWith({ q: { selected: ["Skip"] } }, "Skip");
  });

  it("becomes a text area's own quiet link when it names none, and is never drawn twice", () => {
    const onAnswer = vi.fn();
    const text_area = { examples: ["One", "Two"], required: true };
    const { unmount } = render(<QuestionCard block={block({ input: "text_area", text_area, skip_label: "Skip" })} onAnswer={onAnswer} />);
    expect(screen.getAllByRole("button", { name: "Skip" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(onAnswer).toHaveBeenCalledWith({ q: { selected: ["Skip"] } }, "Skip");
    unmount();
    render(<QuestionCard block={block({ input: "text_area", text_area: { ...text_area, skip_label: "Later" }, skip_label: "Skip" })} onAnswer={() => {}} />);
    expect(screen.getByRole("button", { name: "Later" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  });

  it("draws nothing extra without it, or once answered", () => {
    render(<QuestionCard block={block({ options: OPTIONS })} onAnswer={() => {}} />);
    expect(document.querySelector("[data-slot=assistant-question-skip]")).toBeNull();
  });

  it("says Skipped on a card answered with it", () => {
    render(<QuestionCard block={block({ options: OPTIONS, skip_label: "Skip" }, { answers: { q: { selected: ["Skip"] } }, answered_at: "2026-11-05T10:00:00Z" })} onAnswer={() => {}} />);
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    expect(screen.getByText("Skipped")).toBeTruthy();
  });
});
