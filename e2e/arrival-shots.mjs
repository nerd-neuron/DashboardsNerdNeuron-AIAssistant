// Screenshots of the light moving to each new message: ENTRY=arrival-entry.tsx node e2e/build.mjs && node e2e/arrival-shots.mjs
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, process.env.OUT ?? "out");
mkdirSync(resolve(out, "shots"), { recursive: true });
const PW = process.env.PLAYWRIGHT_DIR ?? "/Users/emiro/.npm/_npx/705bc6b22212b352/node_modules/playwright";
const { chromium } = createRequire(resolve(PW, "x.js"))("playwright");
const server = createServer((req, res) => {
  const file = req.url?.split("?")[0] === "/" ? "index.html" : req.url.split("?")[0].slice(1);
  try {
    res.writeHead(200, { "Content-Type": file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html" });
    res.end(readFileSync(resolve(out, file)));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();
const lit = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-ada-attention]")].map((el) => [
      el.closest("[data-row-key]")?.getAttribute("data-row-key"),
      el.getAttribute("data-ada-attention"),
    ]),
  );
const push = (page, message) => page.evaluate((m) => window.__push(m), message);
const now = () => new Date().toISOString();

for (const reduce of [false, true]) {
  const tag = reduce ? "reduced" : "motion";
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: reduce ? "reduce" : "no-preference" });
  await page.goto(base);
  await page.getByText("Your private computer is being made").waitFor();
  await page.mouse.move(200, 400); // the person is on the dashboard, not in the pane
  await page.waitForTimeout(800);
  console.log(tag, "history:", JSON.stringify(await lit(page)));
  await page.screenshot({ path: resolve(out, `shots/arrival-${tag}-0-history.png`) });

  await push(page, { id: "a1", role: "assistant", content: "Your computer is ready. Open it from the Computer tab.", created_at: now(), seq: 3 });
  await page.waitForTimeout(reduce ? 300 : 1000);
  console.log(tag, "first:", JSON.stringify(await lit(page)));
  await page.screenshot({ path: resolve(out, `shots/arrival-${tag}-1-first.png`) });

  await push(page, {
    id: "s1",
    role: "user",
    content: "LinkedIn connected",
    sender: { id: "system:", name: "Country Club", source: "system", reason: "event", tone: "done" },
    created_at: now(),
    seq: 4,
  });
  await push(page, {
    id: "a2",
    role: "assistant",
    content: "Great: LinkedIn is connected on your computer. Which of these Wednesdays are you NOT available for your first dinner?",
    created_at: now(),
    seq: 5,
  });
  await page.waitForTimeout(reduce ? 300 : 1000);
  console.log(tag, "second:", JSON.stringify(await lit(page)));
  await page.screenshot({ path: resolve(out, `shots/arrival-${tag}-2-second.png`) });

  // A touch of the pane ends it (once it has been on screen a moment: `minVisibleMs`).
  await page.waitForTimeout(800);
  await page.mouse.move(1100, 300);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(200);
  console.log(tag, "after a touch:", JSON.stringify(await lit(page)));
  await page.screenshot({ path: resolve(out, `shots/arrival-${tag}-3-touched.png`) });
  await page.close();
}
await browser.close();
server.close();
