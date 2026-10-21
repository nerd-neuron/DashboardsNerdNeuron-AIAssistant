// The question card on its own, for screenshots of a multi-select card with several entries of the person's own.
//   ENTRY=question-entry.tsx node e2e/build.mjs && node e2e/question-shots.mjs
import { createRoot } from "react-dom/client";

import { QuestionCard } from "../src/components/blocks/question-card";

const q = new URLSearchParams(location.search);
const rows = q.get("rows") === "1";
const dark = q.get("theme") === "dark";
document.documentElement.dataset.theme = dark ? "dark" : "light";
document.documentElement.classList.toggle("dark", dark);
document.body.style.background = dark ? "#0b0b0c" : "#ffffff";

const labels = ["Grow the community", "Meet peers", "Raise money for it", "Find sponsors", "Learn from other hosts"];
const block = {
  type: "questions" as const,
  request_id: "r1",
  questions: [
    {
      id: "goals",
      header: "Goals",
      question: "The goals I think you have. Pick any, or add your own.",
      multi_select: true,
      allow_other: true,
      other_label: "Add your own",
      options: labels.map((label) => ({ label, ...(rows ? { description: "What picking this means." } : {}) })),
    },
  ],
};

createRoot(document.getElementById("root") as HTMLElement).render(
  <div style={{ padding: 16, maxWidth: 720 }}>
    <QuestionCard block={block} onAnswer={(answers) => ((window as unknown as { sent: unknown }).sent = answers)} />
  </div>,
);
