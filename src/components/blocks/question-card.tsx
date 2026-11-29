"use client";

import { Button, ChatChoice, ChatChoices, ChatReply } from "@nerdneuron/ui-react";
import { CheckIcon, PlusIcon, XIcon } from "lucide-react";
import { useId, useRef, useState } from "react";

import { useOptionalAssistant } from "../../context";
import {
  ACCENT_BG,
  ACCENT_BG_6,
  ACCENT_BG_10,
  ACCENT_BORDER,
  ACCENT_BORDER_HOVER_24,
  ACCENT_BORDER_HOVER_32,
  ACCENT_RING,
  ACCENT_TEXT,
  ON_ACCENT,
  ON_ACCENT_BG,
} from "./accent-classes";
import {
  type AssistantQuestion,
  MAX_OWN_ANSWER_LENGTH,
  MAX_OWN_ANSWERS,
  type QuestionAnswer,
  type QuestionAnswers,
  type QuestionInput,
  type QuestionOption,
  type QuestionsBlock,
} from "../../types";
import { linkedinHandle } from "../../linkedin";
import { OwnAnswerField } from "./own-answer-field";
import { SignatureAnswer } from "./signature-answer";
import { TextAreaCard } from "./text-area-card";
import { TypedAnswer, typedReady } from "./typed-answer";
import { textAreaReady, textAreaSettings } from "../../text-area";

export interface QuestionCardProps {
  block: QuestionsBlock;
  /** Send the answers; the text is what the person's bubble says. */
  onAnswer: (answers: QuestionAnswers, text: string) => Promise<boolean | void> | void;
  disabled?: boolean;
}

/** What the person's bubble says for these answers: one line per question, their words. */
export function answerText(questions: AssistantQuestion[], answers: QuestionAnswers): string {
  const lines = questions.map((question) => {
    const answer = answers[question.id];
    const picked = [...(answer?.selected ?? []), ...ownOf(answer)];
    return questions.length === 1 ? picked.join(", ") : `${question.header}: ${picked.join(", ")}`;
  });
  return lines.join("\n");
}

/** Their own words in one answer: the `others` list when there is one (`other` repeats it joined), else the single `other`. */
function ownOf(answer?: QuestionAnswer): string[] {
  if (!answer) return [];
  if (answer.others) return answer.others;
  return answer.other ? [answer.other] : [];
}

/** The entry as it will be stored: trimmed, inner whitespace collapsed. */
function tidy(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_OWN_ANSWER_LENGTH);
}

/** Options with a line under them are drawn as rows (the demo's described options); bare ones as chips. */
function describes(question: AssistantQuestion): boolean {
  return question.options.some((option) => Boolean(option.description));
}

/**
 * The assistant's questions as options (the wiki's front-end rule: single choice, multi-select,
 * or a question card of 2–4 at once; recommended first; always "Other…"). A single one-choice
 * question answers on the tap — and, when it arrives with an option ticked, also shows Continue,
 * which keeps that one; otherwise the person picks and presses Continue. "Other…" is a
 * dashed `+ Add` chip that opens an inline field and becomes a chip of their own words.
 *
 * Two or more questions sit side by side where there is room — the demo's question grid —
 * and an option with a description is a full row with a radio or check mark before it, so
 * what each choice means is read with it.
 */
export function QuestionCard({ block, onAnswer, disabled }: QuestionCardProps) {
  const assistant = useOptionalAssistant();
  const card = useRef<HTMLDivElement>(null);
  const answered = block.answers ?? null;
  // Pre-filled answers start ticked: Continue is ready at once, and every tick can still be undone.
  const [picked, setPicked] = useState<Record<string, string[]>>(() => prefilled(block.questions));
  // A written answer the assistant already understood opens in its field, to be confirmed or edited.
  const [others, setOthers] = useState<Record<string, string>>(() => prefilledText(block.questions));
  const [adding, setAdding] = useState<string | null>(null);
  // A multi-select question's own entries (up to five), by question. A one-choice question keeps its one in `others`.
  const [owns, setOwns] = useState<Record<string, string[]>>({});
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState("");
  const [announce, setAnnounce] = useState("");
  const [sent, setSent] = useState(false);
  const [skippedNow, setSkippedNow] = useState(false);
  const single = block.questions.length === 1 && !block.questions[0].multi_select;
  // A one-choice card that arrives with an option already ticked (the assistant's suggestion) still answers on the tap
  // of another option, but keeping the suggestion needs a Continue: re-tapping the ticked option was the only way and
  // nobody saw it (production QA, 2026-10-27, the theme card). Decided once, from what the card arrived with.
  const [preTicked] = useState(() => single && (prefilled(block.questions)[block.questions[0].id]?.length ?? 0) > 0);

  // What is typed in the open "add your own" field and not yet entered with Enter: Continue takes it as a pick, so
  // it is never silently dropped (production QA, 2026-10-23). Trimmed, no duplicate of an option or an earlier entry,
  // never past the cap; blank adds nothing. Where nothing can be added (answered, spent, no add-own) it is nothing.
  const withPending = (): { owns: Record<string, string[]>; others: Record<string, string> } => {
    const value = tidy(typed);
    const question = block.questions.find((item) => item.id === adding);
    if (!value || !question || question.allow_other === false || question.input || question.options.length === 0) return { owns, others };
    if (question.multi_select) {
      const list = owns[question.id] ?? [];
      const taken = [...question.options.map((option) => option.label), ...list].map((label) => label.trim().toLowerCase());
      if (list.length >= MAX_OWN_ANSWERS || taken.includes(value.toLowerCase())) return { owns, others };
      return { owns: { ...owns, [question.id]: [...list, value] }, others };
    }
    if (others[question.id]) return { owns, others };
    return { owns, others: { ...others, [question.id]: value } };
  };

  const collect = (overrides?: Record<string, string[]>, entries = { owns, others }): QuestionAnswers => {
    const source = overrides ?? picked;
    return Object.fromEntries(
      block.questions.map((question) => {
        const list = question.multi_select && !question.input && question.options.length > 0 ? (entries.owns[question.id] ?? []) : [];
        const typed = entries.others[question.id];
        const single = typed && question.input === "linkedin" ? typedValue("linkedin", typed) : typed;
        return [
          question.id,
          {
            selected: source[question.id] ?? [],
            // `other` repeats the list joined, so a backend that predates `others` still reads every word.
            ...(list.length ? { others: list, other: list.join(", ") } : single ? { other: single } : {}),
          },
        ];
      }),
    );
  };

  // `typed`: sent with Enter (or Send) from a field that is spent with the card. The focus was lost with it, no ring
  // anywhere (production, 2026-10-18). With a real keyboard it moves on to the composer, where the person types next;
  // on a touch phone the field lets it go instead, so the keyboard closes and the next card can be seen — on the
  // composer, the keyboard stayed open over it.
  const submit = (answers: QuestionAnswers, typed = false) => {
    if (sent || disabled) return;
    setSent(true);
    onAnswer(answers, answerText(block.questions, answers));
    if (!typed) return;
    if (hasKeyboard()) {
      assistant?.focusComposer();
    } else {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && card.current?.contains(focused)) focused.blur();
    }
  };

  // The signing line signs by itself once the name is whole: one answer, and its outcome — `false` when the message did
  // not go through, so the line can unlock and offer to try again (everything else is spent with the card).
  const sign = async (id: string, name: string): Promise<boolean> => {
    if (sent || disabled) return false;
    setSent(true);
    const answers: QuestionAnswers = { [id]: { selected: [], other: name } };
    const ok = await onAnswer(answers, answerText(block.questions, answers));
    if (ok === false) {
      setSent(false);
      return false;
    }
    if (hasKeyboard()) {
      assistant?.focusComposer();
    } else {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && card.current?.contains(focused)) focused.blur();
    }
    return true;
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

  const pending = withPending();
  const ready = block.questions.every((question) =>
    (picked[question.id]?.length ?? 0) > 0 ||
    (question.input === "text_area" && question.text_area ? textAreaReady(others[question.id] ?? "", textAreaSettings(question.text_area).required) : false) ||
    (question.input || question.options.length === 0
      ? typedReady(question.input ?? "text", others[question.id] ?? "")
      : question.multi_select
        ? (pending.owns[question.id]?.length ?? 0) > 0
        : Boolean(pending.others[question.id])),
  );

  const several = block.questions.length > 1;
  // "Skip" on a card of one question: answers it with the label, whatever was picked or typed.
  const skipLabel = several ? null : skipOf(block.questions[0]);
  const skipped = Boolean(skipLabel && (skippedNow || answered?.[block.questions[0].id]?.selected?.includes(skipLabel as string)));
  const showContinue = !single || preTicked;

  return (
    <div className="flex w-full flex-col gap-4 rounded-3xl border border-border bg-card p-4 shadow-soft" data-ada-card="" data-slot="assistant-questions" ref={card}>
      <div className={several ? "grid gap-5 sm:grid-cols-2" : "flex flex-col gap-4"} data-slot="assistant-questions-grid">
        {block.questions.map((question) => {
          const chosen = answered?.[question.id];
          const selected = chosen ? [...chosen.selected, ...ownOf(chosen)] : (picked[question.id] ?? []);
          const many = Boolean(question.multi_select);
          // Their own entries here: a list on a multi-select question, at most one on a one-choice question.
          const ownList = many ? (owns[question.id] ?? []) : others[question.id] ? [others[question.id]] : [];
          const full = many && ownList.length >= MAX_OWN_ANSWERS;
          const removeOwn = (entry: string) => {
            if (many) setOwns({ ...owns, [question.id]: ownList.filter((item) => item !== entry) });
            else setOthers({ ...others, [question.id]: "" });
            setAnnounce(`Removed ${entry}`);
          };
          const locked = Boolean(answered) || sent || disabled;
          const rows = describes(question);
          // Nothing to tap: the answer is typed, into a field with Send — not an empty card with a small "Add".
          const input = question.input ?? (question.options.length === 0 ? "text" : undefined);
          if (input === "signature" && question.signature) {
            return (
              <div className="flex min-w-0 flex-col gap-2" key={question.id}>
                <SignatureAnswer
                  answer={chosen ? chosen.other || null : null}
                  answeredAt={block.answered_at}
                  deferred={Boolean(chosen) && !chosen?.other}
                  disabled={Boolean(disabled)}
                  onLater={(label) => submit({ [question.id]: { selected: [label] } })}
                  onSign={(name) => sign(question.id, name)}
                  question={question}
                  spec={question.signature}
                />
              </div>
            );
          }
          if (input === "text_area" && question.text_area) {
            return (
              <div className="flex min-w-0 flex-col gap-2" key={question.id}>
                <TextAreaCard
                  alone={block.questions.length === 1}
                  answer={chosen?.other ? chosen.other : null}
                  locked={Boolean(locked)}
                  onChange={(value) => setOthers({ ...others, [question.id]: value })}
                  onSend={(text) =>
                    submit(
                      text
                        ? { [question.id]: { selected: [], other: text } }
                        : { [question.id]: { selected: [question.text_area?.skip_label || question.skip_label || "Skipped"] } },
                      true,
                    )
                  }
                  onSkip={(label) => submit({ [question.id]: { selected: [label] } })}
                  question={question}
                  skipped={Boolean(chosen) && !chosen?.other}
                  // The question's own `skip_label` becomes the field's quiet link when the field names none of its own.
                  spec={
                    question.text_area.skip_label || !question.skip_label?.trim()
                      ? question.text_area
                      : { ...question.text_area, skip_label: question.skip_label.trim() }
                  }
                  value={others[question.id] ?? ""}
                />
              </div>
            );
          }
          if (input) {
            return (
              <fieldset className="flex min-w-0 flex-col gap-2" key={question.id}>
                <legend className="mb-1 text-balance font-medium text-foreground text-sm leading-snug">{question.question}</legend>
                <TypedAnswer
                  alone={block.questions.length === 1}
                  answer={chosen ? (chosen.other ?? null) : null}
                  locked={Boolean(locked)}
                  onChange={(value) => {
                    setOthers({ ...others, [question.id]: value });
                    // Typing is the answer: a link picked before it no longer is.
                    if (value && picked[question.id]?.length) setPicked({ ...picked, [question.id]: [] });
                  }}
                  onPick={(label) => {
                    // "Skip for now" on its own card answers at once, without whatever was half-typed.
                    if (single) return submit({ [question.id]: { selected: [label] } });
                    setOthers({ ...others, [question.id]: "" });
                    toggle(question, label);
                  }}
                  onSend={() => submit({ [question.id]: { selected: [], other: typedValue(input, others[question.id] ?? "") } }, true)}
                  picked={selected}
                  question={{ ...question, input }}
                  value={others[question.id] ?? ""}
                />
              </fieldset>
            );
          }
          const addField =
            !answered && !sent && question.allow_other !== false && (many ? !full : ownList.length === 0) ? (
              adding === question.id ? (
                <form
                  className={rows ? "flex w-full flex-col gap-1" : "flex flex-col gap-1"}
                  onSubmit={(event) => {
                    event.preventDefault();
                    const value = tidy(typed);
                    if (!value) return;
                    if (many) {
                      const taken = [...question.options.map((option) => option.label), ...ownList];
                      if (taken.some((label) => label.trim().toLowerCase() === value.toLowerCase())) {
                        setProblem(`“${value}” is already there.`);
                        return;
                      }
                      setOwns({ ...owns, [question.id]: [...ownList, value] });
                      setAnnounce(`Added ${value}`);
                    } else {
                      setOthers({ ...others, [question.id]: value });
                    }
                    setAdding(null);
                    setTyped("");
                    setProblem("");
                    if (single) {
                      submit({ [question.id]: { selected: [], other: value } }, true);
                    }
                  }}
                >
                  <OwnAnswerField
                    disabled={Boolean(disabled)}
                    inputProps={{
                      "aria-describedby": problem ? `${question.id}-own-problem` : undefined,
                      "aria-invalid": problem ? true : undefined,
                      "aria-label": `Your own answer to: ${question.question}`,
                      autoFocus: true,
                      className: rows
                        ? "w-full rounded-xl [&>[data-slot=input]]:h-[34px] [&>[data-slot=input]]:leading-[34px]"
                        : "w-44 rounded-full [&>[data-slot=input]]:h-[30px] [&>[data-slot=input]]:leading-[30px]",
                      maxLength: many ? MAX_OWN_ANSWER_LENGTH : undefined,
                      onKeyDown: (event) => {
                        if (event.key === "Escape") {
                          event.stopPropagation();
                          setAdding(null);
                          setTyped("");
                          setProblem("");
                        }
                      },
                      placeholder: question.other_placeholder || "Your answer…",
                    }}
                    key={question.id}
                    onChange={(value) => {
                      setTyped(value);
                      setProblem("");
                    }}
                    value={typed}
                    wide={rows}
                  />
                  {problem ? (
                    <span className="text-destructive text-xs" id={`${question.id}-own-problem`} role="alert">
                      {problem}
                    </span>
                  ) : null}
                </form>
              ) : (
                <button
                  className={
                    rows
                      ? `flex w-full cursor-pointer items-center gap-1.5 rounded-xl border border-border border-dashed px-3.5 py-2.5 text-left text-muted-foreground text-sm transition-colors ${ACCENT_BORDER_HOVER_24} hover:text-foreground disabled:pointer-events-none disabled:opacity-50`
                      : `inline-flex cursor-pointer items-center gap-1 rounded-full border border-border border-dashed px-3 py-1.5 text-muted-foreground text-sm transition-colors ${ACCENT_BORDER_HOVER_24} hover:text-foreground disabled:pointer-events-none disabled:opacity-50`
                  }
                  data-ada-item=""
                  disabled={disabled}
                  onClick={() => {
                    setAdding(question.id);
                    setTyped("");
                    setProblem("");
                  }}
                  type="button"
                >
                  <PlusIcon aria-hidden className="size-3.5" />
                  {question.other_label || "Add"}
                </button>
              )
            ) : null;
          const fullHint =
            full && !answered && !sent && question.allow_other !== false ? (
              <span className="w-full text-muted-foreground text-xs" data-slot="assistant-question-limit">
                You can add up to {MAX_OWN_ANSWERS}.
              </span>
            ) : null;
          return (
            <fieldset className="flex min-w-0 flex-col gap-2" key={question.id}>
              <legend className="mb-1 text-balance font-medium text-foreground text-sm leading-snug">{question.question}</legend>
              {rows ? (
                <div className="flex flex-col gap-1.5" data-multiple={question.multi_select ? "" : undefined} data-slot="assistant-question-rows" role="group">
                  {question.options.map((option) => (
                    <OptionRow
                      disabled={locked}
                      key={option.label}
                      multiple={Boolean(question.multi_select)}
                      onClick={() => toggle(question, option.label)}
                      option={option}
                      selected={selected.includes(option.label)}
                    />
                  ))}
                  {ownList.map((entry) => (
                    <OptionRow
                      key={`own-${entry}`}
                      multiple={many}
                      onClick={() => removeOwn(entry)}
                      option={{ label: entry, description: "Your own · tap to remove" }}
                      selected
                    />
                  ))}
                  {addField}
                  {fullHint}
                </div>
              ) : (
                <ChatChoices multiple={Boolean(question.multi_select)}>
                  {question.options.map((option) => (
                    <ChatChoice
                      data-ada-item=""
                      disabled={locked}
                      key={option.label}
                      onClick={() => toggle(question, option.label)}
                      selected={selected.includes(option.label)}
                      title={option.description || undefined}
                    >
                      {option.label}
                    </ChatChoice>
                  ))}
                  {ownList.map((entry) => (
                    <ChatChoice aria-label={`Remove ${entry}`} key={`own-${entry}`} onClick={() => removeOwn(entry)} selected>
                      {entry}
                      <XIcon aria-hidden className="ml-1 size-3 opacity-70" />
                    </ChatChoice>
                  ))}
                  {addField}
                  {fullHint}
                </ChatChoices>
              )}
            </fieldset>
          );
        })}
      </div>
      <span aria-live="polite" className="sr-only" role="status">
        {announce}
      </span>
      {!answered && !sent && (showContinue || skipLabel) ? (
        <div className="flex flex-wrap items-center justify-end gap-2" data-slot="assistant-question-actions">
          {skipLabel ? (
            <Button
              className="h-10 rounded-full px-4 text-muted-foreground hover:text-foreground sm:h-10"
              data-slot="assistant-question-skip"
              disabled={disabled}
              onClick={() => {
                if (sent || disabled) return;
                setSkippedNow(true);
                submit({ [block.questions[0].id]: { selected: [skipLabel] } });
              }}
              type="button"
              variant="ghost"
            >
              {skipLabel}
            </Button>
          ) : null}
          {showContinue ? (
            <ChatReply
              disabled={!ready || disabled}
              onClick={() => {
                // A one-choice card holds one answer: their own words, typed and not yet entered, replace the tick.
                const own = single ? pending.others[block.questions[0].id] : "";
                submit(own ? { [block.questions[0].id]: { selected: [], other: own } } : collect(undefined, pending));
              }}
              variant="primary"
            >
              Continue
            </ChatReply>
          ) : null}
        </div>
      ) : skipped ? (
        <p className="text-right text-muted-foreground text-xs" data-slot="assistant-question-skipped">
          Skipped
        </p>
      ) : null}
    </div>
  );
}

/**
 * One described option: a radio or check mark, the label, and one line on what picking it means.
 *
 * Its accessible name is the label alone, and "Recommended" and the line are its description: with
 * all three in the button's text its name was "Once a month RECOMMENDED A fixed Thursday, …", and a
 * person finding it by name — a screen reader's list, a test driving the setup by role (production,
 * 2026-10-18) — could not find "Once a month".
 */
function OptionRow({
  option,
  selected,
  multiple,
  onClick,
  disabled,
}: {
  option: QuestionOption;
  selected: boolean;
  multiple: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  const id = useId();
  const describedBy = [option.recommended ? `${id}-recommended` : null, option.description ? `${id}-description` : null].filter(Boolean).join(" ");
  return (
    <button
      aria-describedby={describedBy || undefined}
      aria-labelledby={`${id}-label`}
      aria-pressed={selected}
      className={`grid w-full cursor-pointer grid-cols-[1.125rem_minmax(0,1fr)] items-start gap-x-3 rounded-xl border px-3.5 py-2.5 text-left transition-[background-color,border-color,box-shadow] duration-150 disabled:pointer-events-none disabled:opacity-60 ${
        selected ? `${ACCENT_BORDER} ${ACCENT_BG_6} ring-1 ${ACCENT_RING}` : `border-border bg-background ${ACCENT_BORDER_HOVER_32} hover:bg-accent/40`
      }`}
      data-selected={selected ? "" : undefined}
      data-ada-item=""
      data-slot="assistant-question-option"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <span
        aria-hidden
        className={`mt-0.5 flex size-4.5 items-center justify-center border-[1.5px] ${multiple ? "rounded-[5px]" : "rounded-full"} ${
          selected ? `${ACCENT_BORDER} ${ACCENT_BG} ${ON_ACCENT}` : "border-border bg-background"
        }`}
      >
        {selected ? multiple ? <CheckIcon className="size-3" strokeWidth={3} /> : <span className={`size-1.5 rounded-full ${ON_ACCENT_BG}`} /> : null}
      </span>
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-2 text-balance font-semibold text-foreground text-sm leading-snug">
          {/* An unbroken name (80 letters, a URL) wraps inside the row instead of running out of the card. */}
          <span className="min-w-0 [overflow-wrap:anywhere]" id={`${id}-label`}>
            {option.label}
          </span>
          {option.recommended ? (
            <span className={`rounded-full ${ACCENT_BG_10} px-1.5 py-px font-medium text-[10px] ${ACCENT_TEXT} uppercase tracking-wider`} id={`${id}-recommended`}>
              Recommended
            </span>
          ) : null}
        </span>
        {option.description ? (
          <span className="mt-0.5 block min-w-0 text-pretty text-muted-foreground text-xs leading-relaxed [overflow-wrap:anywhere]" id={`${id}-description`}>
            {option.description}
          </span>
        ) : null}
      </span>
    </button>
  );
}

/**
 * A question's own way out on a card of one question — or none: a `text_area` field draws it as its own quiet link, a
 * signing line with a "later" has that, and an option already named the same is that option.
 */
function skipOf(question: AssistantQuestion): string | null {
  const label = typeof question.skip_label === "string" ? question.skip_label.trim() : "";
  if (!label) return null;
  if (question.input === "text_area" && question.text_area) return null;
  if (question.input === "signature" && question.signature?.later_label) return null;
  if (question.options.some((option) => option.label.trim().toLowerCase() === label.toLowerCase())) return null;
  return label;
}

/** A typed answer as sent: trimmed — and a LinkedIn link always as its handle. */
function typedValue(input: QuestionInput, value: string): string {
  if (input === "linkedin") return linkedinHandle(value).handle ?? value.trim();
  return value.trim();
}

/** A real keyboard and pointer, not a touch screen whose keyboard opens over the conversation. */
function hasKeyboard(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches === true;
}

/** The options a card opens with ticked (`selected`), by question — one at most on a one-choice question. */
/** The pre-filled text of each written question (`text_area.value`), by question; none when it carries nothing. */
function prefilledText(questions: AssistantQuestion[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const question of questions) {
    if (question.input !== "text_area" || !question.text_area) continue;
    const value = textAreaSettings(question.text_area).value;
    if (value) out[question.id] = value;
  }
  return out;
}

function prefilled(questions: AssistantQuestion[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const question of questions) {
    const labels = question.options.filter((option) => option.selected).map((option) => option.label);
    if (labels.length) out[question.id] = question.multi_select ? labels : labels.slice(0, 1);
  }
  return out;
}
