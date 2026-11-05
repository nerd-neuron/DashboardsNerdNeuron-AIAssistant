import type { AssistantMessage, ProgressBlock } from "./types";

/** A `progress` block read defensively — whole numbers inside their bounds, whatever the backend sent. */
export interface ProgressState {
  /** 1-based current section, 0 when the flow has no sections. */
  step: number;
  steps: number;
  title: string;
  labels: string[];
  /** 1-based question in the section (or the flow); 0 when not given. */
  question: number;
  questions: number;
  percent: number;
}

const whole = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);

export function progressState(block: Partial<ProgressBlock>): ProgressState {
  // More than a few dozen sections is not a bar any more; it is noise.
  const steps = Math.min(whole(block.steps), 24);
  const step = steps ? Math.min(Math.max(whole(block.step), 1), steps) : 0;
  const questions = whole(block.questions);
  const question = questions ? Math.min(Math.max(whole(block.question), 1), questions) : 0;
  const percent = Math.min(100, whole(block.percent));
  const labels = Array.isArray(block.labels) ? block.labels.filter((label): label is string => typeof label === "string") : [];
  const title = (typeof block.title === "string" ? block.title.trim() : "") || (step ? (labels[step - 1] ?? "").trim() : "");
  return { step, steps, title, labels, question, questions, percent };
}

/**
 * What the header says: the left side ("Step 3 of 7 · Products"; just the title in a flow without sections), the right
 * side ("Question 2 of 4" — never "Question 1 of 1") and the whole of it as one sentence for assistive technology.
 */
export function progressWords(state: ProgressState): { step: string | null; title: string | null; question: string | null; label: string } {
  const step = state.steps ? `Step ${state.step} of ${state.steps}` : null;
  const title = state.title || null;
  const question = state.questions > 1 ? `Question ${state.question} of ${state.questions}` : null;
  const parts = [step, title, question ? question[0].toLowerCase() + question.slice(1) : null].filter(Boolean) as string[];
  const label = parts.length ? parts.join(", ") : `${state.percent}% complete`;
  return { step, title, question, label: label[0].toUpperCase() + label.slice(1) };
}

/** A message's progress block, if it carries one. */
export function progressBlockOf(message: AssistantMessage | undefined | null): ProgressBlock | null {
  const block = message?.blocks?.find((item) => item.type === "progress");
  return block ? (block as ProgressBlock) : null;
}

/**
 * The progress the conversation is at: the newest message of hers, when it carries a progress block — and only then.
 * Once she says something outside the setup (no block), the pinned header goes, rather than claiming a step she has
 * moved on from.
 */
export function currentProgress(messages: AssistantMessage[]): { block: ProgressBlock; message: AssistantMessage } | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    // A turn's silent step (a tool call, no words, no card) is not a message of hers anybody sees.
    if (message.role !== "assistant" || message.deleted || (!message.content && !message.blocks?.length)) continue;
    const block = progressBlockOf(message);
    return block ? { block, message } : null;
  }
  return null;
}
