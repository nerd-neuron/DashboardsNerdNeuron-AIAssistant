// The signing line on its own, for frames and a frame-rate probe.
//   ENTRY=signature-entry.tsx node e2e/build.mjs   then open ?name=José%20Núñez&theme=dark&slow=900
import { useState } from "react";
import { createRoot } from "react-dom/client";

import { QuestionCard } from "../src/components/blocks/question-card";
import type { QuestionsBlock } from "../src/types";

const q = new URLSearchParams(location.search);
const dark = q.get("theme") === "dark";
const name = q.get("name") ?? "José Núñez";
const slow = Number(q.get("slow") ?? 700);
document.documentElement.dataset.theme = dark ? "dark" : "light";
document.documentElement.classList.toggle("dark", dark);
document.body.style.background = dark ? "#0b0b0c" : "#ffffff";

// The dashboard loads its face with next/font and names it --ada-signature-font; here it is a plain stylesheet.
const link = document.createElement("link");
link.rel = "stylesheet";
link.href = "https://fonts.googleapis.com/css2?family=La+Belle+Aurore&display=swap";
document.head.append(link);
document.documentElement.style.setProperty("--ada-signature-font", '"La Belle Aurore"');

const base: QuestionsBlock = {
  type: "questions",
  request_id: "r1",
  questions: [
    {
      id: "credit_sign:o1",
      header: "Your signature",
      question: "Type your full name to sign",
      options: [{ label: "Not now", description: "Sign it later on your Contract tab" }],
      allow_other: false,
      input: "signature",
      signature: {
        expected_name: name,
        first_name: name.split(" ")[0],
        document: "Credit agreement",
        detail: "$8,000 buys $8,000 of credit for 12 months",
        match: "name",
        later_label: "Not now",
        later_hint: "Sign it later on your Contract tab",
      },
    },
  ],
};

function Harness() {
  const [block, setBlock] = useState(base);
  const w = window as unknown as { calls: { at: number; answers: unknown }[] };
  w.calls = w.calls ?? [];
  return (
    <div style={{ padding: 16, maxWidth: 560, margin: "0 auto" }}>
      <QuestionCard
        block={block}
        onAnswer={async (answers) => {
          w.calls.push({ at: performance.now(), answers });
          await new Promise((resolve) => setTimeout(resolve, slow));
          if (q.get("fail") === "1" && w.calls.length === 1) return false;
          const given = Object.values(answers)[0];
          setBlock({ ...base, answers, answered_at: new Date().toISOString() });
          return given ? true : true;
        }}
      />
    </div>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(<Harness />);
