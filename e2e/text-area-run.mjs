// Real-browser proof of the multi-line card: screenshots (desktop 1440, phone 390, light and dark, mid-transition) and a
// frame-sampling performance run at 4x CPU throttle.
//   ENTRY=text-area-entry.tsx OUT=out-textarea node e2e/build.mjs && node e2e/text-area-run.mjs
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "out-textarea");
const shots = resolve(out, "shots");
mkdirSync(shots, { recursive: true });
const PW = process.env.PLAYWRIGHT_DIR ?? "/Users/emiro/.npm/_npx/705bc6b22212b352/node_modules/playwright";
const { chromium } = createRequire(resolve(PW, "x.js"))("playwright");

const server = createServer((req, res) => {
  const file = req.url?.split("?")[0] === "/" ? "index.html" : req.url.split("?")[0].slice(1);
  try {
    const body = readFileSync(resolve(out, file));
    res.writeHead(200, { "Content-Type": file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

// Frames of the swap, so the motion can be read: the same instant of every transition, 40ms apart.
for (const [label, width, height, theme] of [
  ["desktop-light", 1440, 700, "light"],
  ["desktop-dark", 1440, 700, "dark"],
  ["phone-light", 390, 800, "light"],
  ["phone-dark", 390, 800, "dark"],
]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
  await page.clock.install();
  await page.goto(`${base}?theme=${theme}`);
  await page.waitForSelector("[data-slot=assistant-textarea-field]");
  const card = page.locator("[data-slot=assistant-textarea]");
  await card.screenshot({ path: resolve(shots, `${label}-rest.png`) });
  // Wait for the swap (2500 ms after the card opened), freeze its animations and scrub them: the same instants every run.
  // The page's timers are the browser clock's, so the leaving example stays on the page while the animations are scrubbed.
  await page.clock.runFor(2520);
  await page.waitForFunction(() => document.getAnimations().some((a) => a.animationName === "ta-out"), null, { timeout: 5000, polling: "raf" });
  for (const t of [0, 80, 160, 240, 320, 380]) {
    await page.evaluate((time) => {
      for (const a of document.getAnimations()) {
        if (a.animationName === "ta-out" || a.animationName === "ta-in") {
          a.pause();
          a.currentTime = time;
        }
      }
    }, t);
    await card.screenshot({ path: resolve(shots, `${label}-swap-${String(t).padStart(3, "0")}ms.png`), animations: "allow" });
  }
  await page.fill("[data-slot=assistant-textarea-field]", "Commercial real estate, and the people who buy it together.\nA monthly table for twelve.");
  await card.screenshot({ path: resolve(shots, `${label}-typed.png`) });
  await page.close();
}

// Layout shift: the card's box must not move while examples (of different lengths) change.
{
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await page.goto(`${base}?theme=light`);
  await page.waitForSelector("[data-slot=assistant-textarea-field]");
  const heights = new Set();
  for (let i = 0; i < 40; i++) {
    heights.add(await page.evaluate(() => Math.round(document.querySelector(".ta-frame").getBoundingClientRect().height * 10) / 10));
    await page.waitForTimeout(300);
  }
  check("field height identical across all 4 examples over 12 s (phone)", heights.size === 1, [...heights].join(","));
  const font = await page.evaluate(() => getComputedStyle(document.querySelector("textarea")).fontSize);
  check("field font is 16px (iOS no-zoom)", font === "16px", font);
  // grows to three lines then scrolls
  await page.fill("textarea", Array.from({ length: 8 }, (_, i) => `line ${i}`).join("\n"));
  const g = await page.evaluate(() => {
    const t = document.querySelector("textarea");
    return { frame: document.querySelector(".ta-frame").getBoundingClientRect().height, scroll: t.scrollHeight > t.clientHeight };
  });
  check("eight lines: frame stays at three rows (24*3+22+2) and scrolls", Math.abs(g.frame - 96) < 1.5 && g.scroll, JSON.stringify(g));
  await page.close();
}

// Frame sampling at 4x CPU throttle, over six swaps, against a control that never moves (one example).
const sample = async (query) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 700 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto(`${base}?${query}`);
  await page.waitForSelector("[data-slot=assistant-textarea-field]");
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.__long = [];
    window.__frames = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ entryTypes: ["longtask"] });
    let last = performance.now();
    const tick = (t) => {
      window.__frames.push(t - last);
      last = t;
      if (window.__go !== false) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.waitForTimeout(10000);
  const r = await page.evaluate(() => {
    window.__go = false;
    const f = window.__frames.slice(2).sort((a, b) => a - b);
    return { n: f.length, worst: Math.max(...f), p95: f[Math.floor(f.length * 0.95)], median: f[Math.floor(f.length / 2)], over20: f.filter((x) => x > 20).length, long: window.__long };
  });
  await page.close();
  return r;
};
const moving = await sample("theme=dark&rotate=1500");
const control = await sample("theme=dark&examples=1");
console.log("moving ", JSON.stringify(moving));
console.log("control", JSON.stringify(control));
check("no long tasks in 10 s (about six swaps) at 4x throttle", moving.long.length === 0, `${moving.long.length}`);
check("worst frame under 18 ms, or within 1 ms of the idle control (60 Hz vsync jitter)", moving.worst < 18 || moving.worst <= control.worst + 1, `${moving.worst.toFixed(1)}ms vs control ${control.worst.toFixed(1)}ms`);
check("no dropped frame (none over 20 ms)", moving.over20 === 0, `${moving.over20}`);

// Submit round trip and the collapsed answer.
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 700 } });
  await page.goto(`${base}?theme=light`);
  await page.waitForSelector("textarea");
  await page.fill("textarea", "Buying commercial real estate together");
  await page.keyboard.press("Control+Enter");
  await page.waitForSelector("[data-slot=assistant-textarea-answer]");
  const calls = await page.evaluate(() => window.calls);
  check("Ctrl+Enter sends one answer and the card collapses to it", calls.length === 1 && calls[0].club_about.other === "Buying commercial real estate together");
  await page.close();
}

await browser.close();
server.close();
process.exit(results.every(Boolean) ? 0 : 1);
