// Screenshots of the multi-select card with own entries: node e2e/question-shots.mjs (after the build in question-entry.tsx)
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "out");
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
const sizes = { mobile: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
for (const [size, viewport] of Object.entries(sizes)) {
  for (const theme of ["light", "dark"]) {
    for (const rows of [0, 1]) {
      const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
      await page.goto(`${base}?theme=${theme}&rows=${rows}`);
      await page.getByRole("button", { name: "Meet peers" }).waitFor();
      await page.getByRole("button", { name: "Meet peers" }).click();
      for (const text of ["Find a co-founder", "Hire a chef for the dinners", "Teach a workshop", "Open a second city"]) {
        await page.getByRole("button", { name: /Add your own/ }).click();
        await page.getByLabel(/Your own answer/).fill(text);
        await page.keyboard.press("Enter");
      }
      await page.getByRole("button", { name: /Add your own/ }).click();
      await page.getByLabel(/Your own answer/).fill("find a co-founder");
      await page.keyboard.press("Enter");
      await page.screenshot({ path: resolve(out, `shots/${size}-${theme}-${rows ? "rows" : "chips"}-duplicate.png`) });
      await page.keyboard.press("Escape");
      await page.getByLabel(/Your own answer/).waitFor({ state: "detached" });
      await page.getByRole("button", { name: /Add your own/ }).click();
      await page.getByLabel(/Your own answer/).fill("A fifth one");
      await page.keyboard.press("Enter");
      await page.screenshot({ path: resolve(out, `shots/${size}-${theme}-${rows ? "rows" : "chips"}-full.png`) });
      if (rows === 0 && theme === "light") {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        console.log(size, "horizontal overflow:", overflow);
      }
      await page.close();
    }
  }
}
await browser.close();
server.close();
