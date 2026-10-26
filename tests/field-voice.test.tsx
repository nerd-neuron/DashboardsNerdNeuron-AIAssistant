import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { QuestionsBlock, TextAreaSpec } from "../src/types";

// The shared dictation, driven by the test: which field pressed its mic, and the words it hears.
const voice = {
  supported: true,
  listening: false,
  state: "idle" as const,
  live: true,
  levelRef: { current: 0 },
  seconds: 0,
  problem: null as string | null,
  start: vi.fn(),
  stop: vi.fn(),
};
let hear: (text: string) => void = () => undefined;
vi.mock("../src/hooks/use-voice-input", () => ({
  useVoiceInput: (onText: (text: string) => void) => {
    // the most recently pressed field's callback is the one that hears
    const start = () => {
      hear = onText;
      voice.start();
    };
    return { ...voice, start };
  },
}));

import { QuestionCard } from "../src/components/blocks/question-card";

function areaSpec(extra: Partial<TextAreaSpec> = {}): TextAreaSpec {
  return { examples: ["Pooling a deal flow"], min_rows: 2, max_rows: 3, rotate_ms: 2500, max_chars: 600, submit_label: "Continue", skip_label: null, required: true, ...extra };
}

const about: QuestionsBlock = {
  type: "questions",
  request_id: "r1",
  questions: [
    { id: "club_about", header: "Your club", question: "What is your dinner club about?", options: [], allow_other: false, input: "text_area", text_area: areaSpec() },
  ],
};

const typed = (input: "text" | "tel" | "email" | "code"): QuestionsBlock => ({
  type: "questions",
  request_id: "r2",
  questions: [{ id: "q", header: "Q", question: "Which city?", options: [], input }],
});

const goals: QuestionsBlock = {
  type: "questions",
  request_id: "r3",
  questions: [
    { id: "goals", header: "Goals", question: "What do you want?", multi_select: true, allow_other: true, other_label: "Add your own", options: [{ label: "Meet peers" }] },
  ],
};

beforeEach(() => {
  voice.start.mockClear();
  voice.stop.mockClear();
  voice.listening = false;
  voice.problem = null;
  hear = () => undefined;
});

describe("voice in every text field of a card", () => {
  it("the text area card: dictated words go into the field, nothing is sent", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={about} onAnswer={onAnswer} />);
    const field = screen.getByLabelText("What is your dinner club about?") as HTMLTextAreaElement;
    fireEvent.click(screen.getByRole("button", { name: "Dictate your answer" }));
    expect(voice.start).toHaveBeenCalledTimes(1);
    act(() => hear("Founders who"));
    act(() => hear("Founders who build in Austin"));
    expect(field.value).toBe("Founders who build in Austin");
    expect(onAnswer).not.toHaveBeenCalled();
    // the person then edits and Continues as with typing
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(onAnswer).toHaveBeenCalledWith({ club_about: { selected: [], other: "Founders who build in Austin" } }, "Founders who build in Austin");
  });

  it("puts the words at the caret, between what is already written", () => {
    render(<QuestionCard block={about} onAnswer={vi.fn()} />);
    const field = screen.getByLabelText("What is your dinner club about?") as HTMLTextAreaElement;
    fireEvent.change(field, { target: { value: "Founders in Austin" } });
    field.setSelectionRange(8, 8); // after "Founders"
    fireEvent.click(screen.getByRole("button", { name: "Dictate your answer" }));
    act(() => hear("who build"));
    expect(field.value).toBe("Founders who build in Austin");
  });

  it("keeps what the person types while it listens, adding only the new words after it", () => {
    render(<QuestionCard block={about} onAnswer={vi.fn()} />);
    const field = screen.getByLabelText("What is your dinner club about?") as HTMLTextAreaElement;
    fireEvent.click(screen.getByRole("button", { name: "Dictate your answer" }));
    act(() => hear("We host"));
    fireEvent.change(field, { target: { value: "We host (monthly)" } });
    act(() => hear("We host founders"));
    expect(field.value).toBe("We host (monthly) founders");
  });

  it("a typed word answer (a city, a name) has the mic; a phone, an email or a code does not", () => {
    const { unmount } = render(<QuestionCard block={typed("text")} onAnswer={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Dictate your answer" }));
    act(() => hear("Austin"));
    expect((screen.getByLabelText("Which city?") as HTMLInputElement).value).toBe("Austin");
    unmount();
    for (const input of ["tel", "email", "code"] as const) {
      const view = render(<QuestionCard block={typed(input)} onAnswer={vi.fn()} />);
      expect(screen.queryByRole("button", { name: "Dictate your answer" })).toBeNull();
      view.unmount();
    }
  });

  it("the 'add your own' field on an option card has the mic, and the words go into it", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={goals} onAnswer={onAnswer} />);
    expect(screen.queryByRole("button", { name: "Dictate your answer" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Add your own/ }));
    fireEvent.click(screen.getByRole("button", { name: "Dictate your answer" }));
    act(() => hear("Find a co-founder"));
    expect((screen.getByLabelText(/Your own answer/) as HTMLInputElement).value).toBe("Find a co-founder");
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onAnswer).toHaveBeenCalledWith(
      { goals: { selected: [], others: ["Find a co-founder"], other: "Find a co-founder" } },
      "Find a co-founder",
    );
  });

  it("stops listening when the card is sent, and writes nothing it hears afterwards", () => {
    const view = render(<QuestionCard block={about} onAnswer={vi.fn()} />);
    const field = screen.getByLabelText("What is your dinner club about?") as HTMLTextAreaElement;
    fireEvent.click(screen.getByRole("button", { name: "Dictate your answer" }));
    act(() => hear("Founders"));
    voice.listening = true;
    view.rerender(<QuestionCard block={about} disabled onAnswer={vi.fn()} />);
    expect(voice.stop).toHaveBeenCalled();
    act(() => hear("Founders and their late words"));
    expect(field.value).toBe("Founders");
  });

  it("says why when a dictation had to stop", () => {
    voice.problem = "The microphone was taken by another app (a call?). What you said is kept — press the mic to go on.";
    render(<QuestionCard block={about} onAnswer={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toMatch(/taken by another app/);
  });
});
