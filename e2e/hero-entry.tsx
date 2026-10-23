// The hero card on its own, for screenshots of the photo caption chip with names of different lengths.
//   ENTRY=hero-entry.tsx node e2e/build.mjs && node e2e/hero-shots.mjs
import { createRoot } from "react-dom/client";

import { HeroCard } from "../src/components/blocks/hero-card";

const q = new URLSearchParams(location.search);
const name = q.get("name") ?? "Maya";
const photo = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#e8d9b8"/><circle cx="100" cy="110" r="50" fill="#9c7a4a"/></svg>')}`;

createRoot(document.getElementById("root")!).render(
  <div style={{ padding: 16, maxWidth: 560 }}>
    <HeroCard
      block={{
        type: "hero",
        kicker: `${name}’s Dinner Club`,
        headline: "You set the rules. Agents do the work.",
        footer: "Powered by Country.Club",
        person: { name, caption: "Club Founder", avatar_url: q.get("photo") === "0" ? null : photo },
      } as never}
      onReply={() => {}}
    />
  </div>,
);
