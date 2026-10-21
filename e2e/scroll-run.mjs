// Scroll checks for a tall answer at phone sizes. Build first: ENTRY=scroll-entry.tsx OUT=out-scroll node e2e/build.mjs
//   node e2e/scroll-run.mjs <outDir> <label>      (PLAYWRIGHT_DIR overrides the playwright location)
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(here, process.argv[2] ?? "out-scroll");
const label = process.argv[3] ?? "run";
const shots = resolve(here, "out-shots", label);
mkdirSync(shots, { recursive: true });
const PW = process.env.PLAYWRIGHT_DIR ?? "/Users/emiro/.cache/cc-prod-pass/pw/node_modules/playwright";
const { chromium } = createRequire(resolve(PW, "x.js"))("playwright");

const server = createServer((req, res) => {
  const file = req.url.split("?")[0] === "/" ? "index.html" : req.url.split("?")[0].slice(1);
  try {
    res.writeHead(200, { "Content-Type": file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html" });
    res.end(readFileSync(resolve(dir, file)));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}/`;

const STATE = `(() => {
  const list = document.querySelector("[role='log']");
  const rows = [...list.querySelectorAll("[data-ada-row]")];
  const last = rows[rows.length - 1];
  const lb = list.getBoundingClientRect();
  const composer = document.querySelector("[data-slot='assistant-composer']")?.getBoundingClientRect();
  const lastTop = last ? last.getBoundingClientRect().top : null;
  const bubble = [...list.querySelectorAll("[data-ada-role='assistant']")].pop();
  return { scrollTop: Math.round(list.scrollTop), dist: Math.round(list.scrollHeight - list.scrollTop - list.clientHeight), listTop: Math.round(lb.top), listH: Math.round(lb.height), composerTop: composer ? Math.round(composer.top) : null, lastRowTop: lastTop === null ? null : Math.round(lastTop), lastAssistantTop: bubble ? Math.round(bubble.getBoundingClientRect().top) : null, lastAssistantBottom: bubble ? Math.round(bubble.getBoundingClientRect().bottom) : null };
})()`;

async function scenario(browser, name, size, params, act) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${base}?${params}`);
  await page.waitForSelector("[data-ada-row]");
  await page.waitForTimeout(800);
  const before = await page.evaluate(STATE);
  await act(page);
  const after = await page.evaluate(STATE);
  await page.screenshot({ path: resolve(shots, `${name}-${size.width}x${size.height}.png`) });
  console.log(`${label} | ${name} ${size.width}x${size.height}\n  before ${JSON.stringify(before)}\n  after  ${JSON.stringify(after)}`);
  await ctx.close();
}

const send = async (page, text = "hello there") => {
  const box = page.locator("[data-slot='chat-input'] textarea");
  await box.fill(text);
  await page.keyboard.press("Enter");
};

const browser = await chromium.launch();
for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
  await scenario(browser, "tall-card", size, "people=14&think=300", async (p) => {
    await send(p);
    await p.waitForTimeout(3500);
  });
  await scenario(browser, "short", size, "words=6&think=300", async (p) => {
    await send(p);
    await p.waitForTimeout(2500);
  });
  await scenario(browser, "stream-grows", size, "words=260&think=300&gap=120", async (p) => {
    await send(p);
    await p.waitForTimeout(1200);
    console.log("   mid-stream", JSON.stringify(await p.evaluate(STATE)));
    await p.waitForTimeout(6000);
  });
  await scenario(browser, "scrolled-up", size, "people=14&think=1500", async (p) => {
    await send(p);
    await p.waitForTimeout(400);
    await p.evaluate(() => { const l = document.querySelector("[role='log']"); l.scrollTop = 200; l.dispatchEvent(new Event("scroll")); });
    await p.waitForTimeout(400);
    console.log("   scrolled to", JSON.stringify(await p.evaluate(STATE)));
    await p.waitForTimeout(4000);
  });
}
await browser.close();
server.close();
