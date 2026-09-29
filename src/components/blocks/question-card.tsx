"use client";

import { ChatChoice, ChatChoices, ChatReply, Input } from "@momentumworld/ui-react";
import { PlusIcon } from "lucide-react";
import { useState } from "react";

import type { AssistantQuestion, QuestionAnswers, QuestionsBlock } from "../../types";

export interface QuestionCardProps {
  block: QuestionsBlock;
  /** Send the answers; the text is what the person's bubble says. */
  onAnswer: (answers: QuestionAnswers, text: string) => void;
  disabled?: boolean;
}

/** What the person's bubble says for these answers: one line per question, their words. */
export function answerText(questions: AssistantQuestion[], answers: QuestionAnswers): string {
  const lines = questions.map((question) => {
    const answer = answers[question.id];
    const picked = [...(answer?.selected ?? []), ...(answer?.other ? [answer.other] : [])];
    return questions.length === 1 ? picked.join(", ") : `${question.header}: ${picked.join(", ")}`;
  });
  return lines.join("\n");
}

/**
 * The assistant's questions as options (the wiki's front-end rule: single choice, multi-select,
 * or a question card of 2–4 at once; recommended first; always "Other…"). A single one-choice
 * question answers on the tap; otherwise the person picks and presses Continue. "Other…" is a
 * dashed `+ Add` chip that opens an inline field and becomes a chip of their own words.
 */
export function QuestionCard({ block, onAnswer, disabled }: QuestionCardProps) {
  const answered = block.answers ?? null;
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [others, setOthers] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [sent, setSent] = useState(false);
  const single = block.questions.length === 1 && !block.questions[0].multi_select;

  const collect = (overrides?: Record<string, string[]>): QuestionAnswers => {
    const source = overrides ?? picked;
    return Object.fromEntries(
      block.questions.map((question) => [
        question.id,
        { selected: source[question.id] ?? [], ...(others[question.id] ? { other: others[question.id] } : {}) },
      ]),
    );
  };

  const submit = (answers: QuestionAnswers) => {
    if (sent || disabled) return;
    setSent(true);
    onAnswer(answers, answerText(block.questions, answers));
  };

  const toggle = (question: AssistantQuestion, label: string) => {
    if (answered || sent) return;
    const current = picked[question.id] ?? [];
    const next = question.multi_select
      ? current.includes(label)
        ? current.filter((item) => item !== label)
        : [...current, label]
      : [label];
    const updated = { ...picked, [question.id]: next };
    setPicked(updated);
    if (single) submit(collect(updated));
  };

  const ready = block.questions.every(
    (question) => (picked[question.id]?.length ?? 0) > 0 || Boolean(others[question.id]),
  );

  return (
    <div className="flex w-full flex-col gap-4 rounded-2xl border border-border bg-card p-4" data-slot="assistant-questions">
      {block.questions.map((question) => {
        const chosen = answered?.[question.id];
        const selected = chosen ? [...chosen.selected, ...(chosen.other ? [chosen.other] : [])] : picked[question.id] ?? [];
        const own = others[question.id];
        return (
          <fieldset className="flex flex-col gap-2" key={question.id}>
            <legend className="mb-1 font-medium text-foreground text-sm leading-snug">{question.question}</legend>
            <ChatChoices multiple={Boolean(question.multi_select)}>
              {question.options.map((option) => (
                <ChatChoice
                  disabled={Boolean(answered) || sent || disabled}
                  key={option.label}
                  onClick={() => toggle(question, option.label)}
                  selected={selected.includes(option.label)}
                  title={option.description || undefined}
                >
                  {option.label}
                </ChatChoice>
              ))}
              {own ? (
                <ChatChoice onClick={() => setOthers({ ...others, [question.id]: "" })} selected>
                  {own}
                </ChatChoice>
              ) : null}
              {!answered && !sent && question.allow_other !== false && !own ? (
                adding === question.id ? (
                  <form
                    className="flex items-center gap-1.5"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const value = typed.trim();
                      if (!value) return;
                      const updated = { ...others, [question.id]: value };
                      setOthers(updated);
                      setAdding(null);
                      setTyped("");
                      if (single) {
                        submit({ [question.id]: { selected: [], other: value } });
                      }
                    }}
                  >
                    <Input
                      aria-label={`Your own answer to: ${question.question}`}
                      autoFocus
                      className="h-8 w-44 rounded-full"
                      onChange={(event) => setTyped(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") setAdding(null);
                      }}
                      placeholder="Your answer…"
                      value={typed}
                    />
                  </form>
                ) : (
                  <button
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border border-dashed px-3 py-1.5 text-muted-foreground text-sm transition-colors hover:border-primary/24 hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
                    disabled={disabled}
                    onClick={() => setAdding(question.id)}
                    type="button"
                  >
                    <PlusIcon aria-hidden className="size-3.5" />
                    Add
                  </button>
                )
              ) : null}
            </ChatChoices>
          </fieldset>
        );
      })}
      {!answered && !sent && !single ? (
        <div className="flex justify-end">
          <ChatReply disabled={!ready || disabled} onClick={() => submit(collect())} variant="primary">
            Continue
          </ChatReply>
        </div>
      ) : null}
    </div>
  );
}
