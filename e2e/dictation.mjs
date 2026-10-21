// Dictation motion probe: stop latency, jumps while stopping/starting with existing text, icon centring.
//   node e2e/build.mjs && node e2e/dictation.mjs <label>     frames land in e2e/out/dictation-<label>/
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "out");
const label = process.argv[2] ?? "run";
const dir = resolve(out, `dictation-${label}`);
mkdirSync(dir, { recursive: true });
const PW = process.env.PLAYWRIGHT_DIR ?? "/Users/emiro/.cache/cc-prod-pass/pw/node_modules/playwright";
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

const SAMPLER = `
window.__f = []; window.__go = true;
const rc = (b) => [b.left, b.top, b.width, b.height];
const tick = (t) => {
  const ta = document.querySelector("[data-slot='chat-input'] textarea");
  const cap = document.querySelector("[data-slot='assistant-voice-caption']");
  let firstWord = null;
  const src = cap || null;
  if (src && src.firstChild) { const r = document.createRange(); r.setStart(src.firstChild, 0); r.setEnd(src.firstChild, Math.min(1, src.firstChild.textContent.length)); firstWord = rc(r.getBoundingClientRect()); }
  const comp = document.querySelector("[data-slot='assistant-composer']");
  window.__f.push({ t, ta: ta && rc(ta.getBoundingClientRect()), taScroll: ta && ta.scrollTop, taSH: ta && ta.scrollHeight, val: ta && ta.value.length,
    capRect: cap && rc(cap.getBoundingClientRect()), capScroll: cap && cap.scrollTop, capText: cap ? cap.textContent.length : null, firstWord,
    comp: comp && rc(comp.getBoundingClientRect()), voice: comp && comp.getAttribute("data-voice"),
    bar: !!document.querySelector("[data-slot='assistant-voice-bar']") });
  if (window.__go) requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
`;

const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
async function open(query, dpr = 1, scheme = "light") {
  const context = await browser.newContext({ viewport: { width: 700, height: 700 }, deviceScaleFactor: dpr, colorScheme: scheme, permissions: ["microphone"] });
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await page.goto(`${base}${query}`);
  await page.waitForSelector("text=How can I help");
  await page.waitForTimeout(500);
  return { context, page };
}
const ta = "[data-slot='chat-input'] textarea";
const report = {};

// ---- A: stop latency with a slow final transcript (final=2000) ----
{
  const { context, page } = await open("?gap=200&final=2000&speech=" + encodeURIComponent("I would like to plan a dinner for twelve people next Thursday evening please and also remember the vegetarian options for everybody"));
  await page.evaluate(SAMPLER);
  await page.click("button[aria-label='Dictate']");
  await page.waitForSelector("[data-slot='assistant-voice-bar']");
  await page.waitForTimeout(2200);
  const t0 = await page.evaluate(() => performance.now());
  await page.evaluate(() => { window.__stopAt = performance.now(); });
  await page.click("button[aria-label='Stop dictation']");
  for (let i = 0; i < 8; i++) { await page.screenshot({ path: resolve(dir, `A-stop-${String(i).padStart(2, "0")}.png`) }); await page.waitForTimeout(40); }
  await page.waitForTimeout(3600);
  await page.evaluate(() => (window.__go = false));
  const f = await page.evaluate(() => ({ f: window.__f, stopAt: window.__stopAt }));
  const after = f.f.filter((x) => x.t >= f.stopAt);
  const idleAt = after.find((x) => !x.voice && !x.bar);
  report.A_stopToIdleMs = idleAt ? Math.round(idleAt.t - f.stopAt) : null;
  const lastCap = [...after].reverse().find((x) => x.capText !== null);
  report.A_valueAfter = await page.inputValue(ta);
  let maxTaH = 0, maxScrollJump = 0, maxFirstWordDy = 0, maxCapDH = 0;
  for (let i = 1; i < after.length; i++) {
    const a = after[i - 1], b = after[i];
    if (a.ta && b.ta) maxTaH = Math.max(maxTaH, Math.abs(a.ta[3] - b.ta[3]));
    if (a.taScroll != null && b.taScroll != null) maxScrollJump = Math.max(maxScrollJump, Math.abs(a.taScroll - b.taScroll));
    if (a.firstWord && b.firstWord) maxFirstWordDy = Math.max(maxFirstWordDy, Math.abs(a.firstWord[1] - b.firstWord[1]));
    if (a.capRect && b.capRect) maxCapDH = Math.max(maxCapDH, Math.abs(a.capRect[3] - b.capRect[3]));
  }
  Object.assign(report, { A_maxTextareaHeightStep: maxTaH, A_maxScrollStep: maxScrollJump, A_maxFirstWordDy: maxFirstWordDy, A_maxCaptionHeightStep: maxCapDH, A_lastCapLen: lastCap?.capText });
  writeFileSync(resolve(dir, "A-frames.json"), JSON.stringify(after.map(({ t, ta, taScroll, capRect, capText, voice, bar }) => ({ t: Math.round(t - f.stopAt), ta, taScroll, capRect, capText, voice, bar }))));
  await context.close();
}

// ---- B: existing text, then start dictation again ----
for (const [name, existing] of [["short", "Please book the venue"], ["long", "Please book the venue for next Thursday and confirm with the host that the vegetarian menu is ready, then send the reminder to every guest who has not replied yet and ask them about allergies and plus ones as well."]]) {
  const { context, page } = await open("?gap=200&final=80&speech=" + encodeURIComponent("and also invite twelve people next Thursday evening please thank you very much"));
  await page.fill(ta, existing);
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(dir, `B-${name}-before.png`) });
  await page.evaluate(SAMPLER);
  await page.click("button[aria-label='Dictate']");
  for (let i = 0; i < 10; i++) { await page.screenshot({ path: resolve(dir, `B-${name}-start-${String(i).padStart(2, "0")}.png`) }); await page.waitForTimeout(30); }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: resolve(dir, `B-${name}-mid.png`) });
  await page.click("button[aria-label='Stop dictation']");
  await page.waitForTimeout(3500);
  await page.screenshot({ path: resolve(dir, `B-${name}-end.png`) });
  await page.evaluate(() => (window.__go = false));
  const f = await page.evaluate(() => window.__f);
  const live = f.filter((x) => x.capRect);
  // text position: the first word of the caption vs. the textarea's first line before dictation started
  const firstY = live.map((x) => x.firstWord && x.firstWord[1]).filter((v) => v != null);
  const taTop = f.map((x) => x.ta && x.ta[1]);
  let maxStep = 0;
  for (let i = 1; i < f.length; i++) if (f[i].firstWord && f[i - 1].firstWord) maxStep = Math.max(maxStep, Math.abs(f[i].firstWord[1] - f[i - 1].firstWord[1]));
  report[`B_${name}`] = {
    firstWordYMin: Math.min(...firstY), firstWordYMax: Math.max(...firstY), maxFirstWordStep: maxStep,
    maxTextareaHeight: Math.max(...f.filter((x) => x.ta).map((x) => x.ta[3])), minTextareaHeight: Math.min(...f.filter((x) => x.ta).map((x) => x.ta[3])),
    taTopSpread: Math.max(...taTop.filter((v) => v != null)) - Math.min(...taTop.filter((v) => v != null)),
    maxTaScroll: Math.max(...f.map((x) => x.taScroll ?? 0)),
    final: (await page.inputValue(ta)).length,
  };
  writeFileSync(resolve(dir, `B-${name}-frames.json`), JSON.stringify(f.map(({ t, ta, taScroll, firstWord, capRect, voice }) => ({ t: Math.round(t), ta, taScroll, firstWord, capRect, voice }))));
  await context.close();
}

// ---- C: icon centring (idle mic, listening stop square, send arrow) at 1x/2x, light/dark ----
report.C = [];
for (const dpr of [1, 2]) for (const scheme of ["light", "dark"]) {
  const { context, page } = await open("?gap=200", dpr, scheme);
  await page.fill(ta, "hello");
  const measure = () => page.evaluate(() => {
    const centre = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const res = {};
    const mic = document.querySelector("[data-slot='chat-input-end'] button");
    const svgs = [...mic.querySelectorAll("svg")];
    const bc = centre(mic);
    res.micButton = [bc[0], bc[1]];
    res.svgOffsets = svgs.map((s) => { const c = centre(s); return [Number((c[0] - bc[0]).toFixed(2)), Number((c[1] - bc[1]).toFixed(2))]; });
    const send = document.querySelector("button[aria-label='Send message']");
    if (send) { const sc = centre(send); const sv = send.querySelector("svg"); const c = centre(sv); res.sendOffset = [Number((c[0] - sc[0]).toFixed(2)), Number((c[1] - sc[1]).toFixed(2))]; }
    return res;
  });
  const idle = await measure();
  await page.click("button[aria-label='Dictate']");
  await page.waitForSelector("[data-slot='assistant-voice-bar']");
  await page.waitForTimeout(900);
  const listening = await measure();
  await page.screenshot({ path: resolve(dir, `C-${dpr}x-${scheme}-listening.png`), clip: { x: 0, y: 520, width: 700, height: 180 } });
  report.C.push({ dpr, scheme, idle: idle.svgOffsets, sendOffset: idle.sendOffset, listening: listening.svgOffsets });
  await context.close();
}

console.log(JSON.stringify(report, null, 1));
writeFileSync(resolve(dir, "report.json"), JSON.stringify(report, null, 1));
await browser.close();
server.close();
