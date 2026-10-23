// The multi-line card on its own, for frames and a frame-rate probe.
//   ENTRY=text-area-entry.tsx OUT=out-textarea node e2e/build.mjs   then node e2e/text-area-run.mjs
//   open ?theme=dark&rotate=2500&examples=n
import { useState } from "react";
import { createRoot } from "react-dom/client";

import { QuestionCard } from "../src/components/blocks/question-card";
import type { QuestionsBlock } from "../src/types";

const q = new URLSearchParams(location.search);
const dark = q.get("theme") === "dark";
document.documentElement.dataset.theme = dark ? "dark" : "light";
document.documentElement.classList.toggle("dark", dark);
document.body.style.background = dark ? "#0b0b0c" : "#ffffff";
document.body.style.fontFamily = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";

const EXAMPLES = [
  "e.g., buying commercial real estate together",
  "e.g., founders who want to pool deal flow and share what is working in seed-stage hiring this year",
  "e.g., a monthly table for operators scaling past their first hundred customers",
  "e.g., investors and builders in climate, comparing notes before the market does",
];
const n = Number(q.get("examples") ?? 4);

const base: QuestionsBlock = {
  type: "questions",
  request_id: "r1",
  questions: [
    {
      id: "club_about",
      header: "Your club",
      question: "What is your dinner club about?",
      options: [],
      allow_other: false,
      input: "text_area",
      text_area: {
        examples: EXAMPLES.slice(0, n),
        min_rows: 2,
        max_rows: 3,
        rotate_ms: Number(q.get("rotate") ?? 2500),
        max_chars: Number(q.get("max") ?? 600),
        submit_label: "Continue",
        skip_label: q.get("skip") === "0" ? null : "Skip for now",
        required: true,
      },
    },
  ],
};

function Harness() {
  const [block, setBlock] = useState(base);
  const w = window as unknown as { calls: unknown[] };
  w.calls = w.calls ?? [];
  return (
    <div style={{ padding: 16, maxWidth: 560, margin: "0 auto" }}>
      <div>
        <QuestionCard
          block={block}
          onAnswer={(answers) => {
            w.calls.push(answers);
            setBlock({ ...base, answers, answered_at: new Date().toISOString() });
          }}
        />
      </div>
    </div>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(<Harness />);
