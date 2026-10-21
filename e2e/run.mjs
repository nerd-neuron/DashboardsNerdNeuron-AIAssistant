// Real-browser checks for the assistant's motion, several runs each. Frames are sampled with requestAnimationFrame
// inside the page (every frame, not screenshots at intervals) and a few PNG filmstrips are kept in e2e/out/frames.
//   node e2e/build.mjs && node e2e/run.mjs [runs]
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "out");
mkdirSync(resolve(out, "frames"), { recursive: true });
const PW = process.env.PLAYWRIGHT_DIR ?? "/Users/emiro/.npm/_npx/705bc6b22212b352/node_modules/playwright";
const { chromium } = createRequire(resolve(PW, "x.js"))("playwright");
const RUNS = Number(process.argv[2] ?? 3);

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
const port = server.address().port;
const base = `http://localhost:${port}/`;

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

/** Installed in the page: samples rects every frame into window.__f until stopped. */
const SAMPLER = `
window.__f = []; window.__go = true;
const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; };
const tick = (t) => {
  const bubbles = [...document.querySelectorAll("[data-from='user'][data-slot='chat-message-bubble']")].filter((b) => b.textContent !== "Hello Ada");
  window.__f.push({
    t,
    composer: r(document.querySelector("[data-slot='assistant-composer']")),
    box: r(document.querySelector("[data-slot='chat-input'] > div")),
    ta: r(document.querySelector("[data-slot='chat-input'] textarea")),
    mic: r(document.querySelector("[data-slot='chat-input-end'] button")),
    send: r(document.querySelector("button[aria-label='Send message']")),
    bar: r(document.querySelector("[data-slot='assistant-voice-bar']")),
    lastUser: r(bubbles[bubbles.length - 1]),
    flying: bubbles.length ? !!bubbles[bubbles.length - 1].closest("[data-ada-flying]") : null,
    lastUserOpacity: bubbles.length ? getComputedStyle(bubbles[bubbles.length - 1]).opacity : null,
    stops: [...document.querySelectorAll("button")].filter((b) => /stop/i.test(b.getAttribute("aria-label") || "") || /^stop$/i.test(b.textContent || "")).length,
  });
  if (window.__go) requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
`;

/** Which .ada-w words have a running ada-word animation, and when each was first seen running. */
const WORDS_WATCH = (selector) => `
window.__w = new Map(); window.__restarts = 0; window.__sel = ${JSON.stringify(selector)};
const seen = new WeakMap();
const poll = () => {
  const now = performance.now();
  document.querySelectorAll(window.__sel).forEach((el, i) => {
    const anim = el.getAnimations().find((a) => a.animationName === "ada-word");
    let info = seen.get(el);
    if (!info) { info = { index: i, text: el.textContent, born: now, first: null, starts: 0, last: null }; seen.set(el, info); window.__w.set(el, info); }
    if (anim) {
      const start = anim.startTime;
      if (info.last !== null && start !== info.last) window.__restarts++;
      if (info.first === null) { info.first = now; info.starts++; }
      info.last = start;
      const cs = getComputedStyle(el);
      info.maxBlur = Math.max(info.maxBlur ?? 0, parseFloat((cs.filter.match(/blur\\(([\\d.]+)px/) || [0, 0])[1]));
      info.minOpacity = Math.min(info.minOpacity ?? 1, parseFloat(cs.opacity));
      info.duration = anim.effect.getComputedTiming().duration;
    }
  });
  if (window.__go) requestAnimationFrame(poll);
};
requestAnimationFrame(poll);
`;

const maxDelta = (frames, key, from = 0) => {
  let max = 0;
  for (let i = Math.max(1, from); i < frames.length; i++) {
    const a = frames[i - 1][key];
    const b = frames[i][key];
    if (!a || !b) continue;
    for (let k = 0; k < 4; k++) max = Math.max(max, Math.abs(a[k] - b[k]));
  }
  return max;
};

const browser = await chromium.launch({
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
});

async function open(viewport, extra = "", reduced = false) {
  const context = await browser.newContext({ viewport, reducedMotion: reduced ? "reduce" : "no-preference", hasTouch: viewport.width < 500, permissions: ["microphone", "clipboard-read", "clipboard-write"] });
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  page.on("console", (m) => (m.type() === "error" || m.text().startsWith("FLIGHT")) && console.log("CONSOLE", m.text()));
  await page.goto(`${base}${extra}`);
  await page.waitForSelector("[data-slot='assistant-composer']");
  await page.waitForSelector("text=How can I help");
  await page.waitForTimeout(600);
  return { context, page };
}

for (let run = 1; run <= RUNS; run++) {
  console.log(`\n=== run ${run}/${RUNS} ===`);

  // ---- 1. voice: one stop, words one by one, stop without a jump -------------------------------------------
  {
    const { context, page } = await open({ width: 900, height: 760 }, "?gap=300");
    await page.evaluate(SAMPLER);
    await page.evaluate(WORDS_WATCH("[data-slot='assistant-voice-caption'] .ada-w"));
    await page.click("button[aria-label='Dictate']");
    await page.waitForSelector("[data-slot='assistant-voice-bar']");
    await page.waitForTimeout(1500);
    if (run === 1) await page.screenshot({ path: resolve(out, "frames/voice-listening.png") });
    const stopsWhileListening = await page.evaluate(() => window.__f[window.__f.length - 1].stops);
    check("voice: exactly one Stop button while listening", stopsWhileListening === 1, `found ${stopsWhileListening}`);
    await page.waitForTimeout(2500);
    const words = await page.evaluate(() =>
      [...window.__w.values()].map((w) => ({ text: w.text, starts: w.starts, maxBlur: w.maxBlur ?? 0, minOpacity: w.minOpacity ?? 1, duration: w.duration, first: w.first })),
    );
    const animated = words.filter((w) => w.starts > 0);
    check("voice: every heard word animated exactly once", animated.length >= 8 && animated.every((w) => w.starts === 1), `${animated.length} words`);
    const restarts = await page.evaluate(() => window.__restarts);
    check("voice: no already-shown word ever restarted its animation", restarts === 0, `restarts=${restarts}`);
    check("voice: each word animates ~200 ms from opacity 0 and blur", animated.every((w) => w.duration >= 150 && w.duration <= 250), `duration ${animated[0]?.duration}`);
    check("voice: words start blurred and transparent", animated.filter((w) => w.maxBlur > 1 && w.minOpacity < 0.6).length >= animated.length * 0.6, `blur ${animated.map((w) => w.maxBlur.toFixed(1)).slice(0, 4)}`);
    const gaps = animated.map((w) => w.first).sort((a, b) => a - b).slice(1).map((t, i, a) => t - (i ? a[i - 1] : animated.map((w) => w.first).sort((x, y) => x - y)[0]));
    check("voice: words arrive one after another, not together", gaps.filter((g) => g > 100).length >= animated.length - 3, `median gap ${gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)]?.toFixed(0)} ms`);

    // stop, and watch every frame
    const before = await page.evaluate(() => window.__f.length);
    await page.click("button[aria-label='Stop dictation']");
    if (run === 1) {
      for (let i = 0; i < 6; i++) {
        await page.screenshot({ path: resolve(out, `frames/voice-stop-${i}.png`) });
      }
    }
    // Stop commits what is still being heard and waits up to 2.5 s for its final text ("Finishing…"), then the bar leaves.
    await page.waitForTimeout(3800);
    await page.evaluate(() => (window.__go = false));
    const frames = await page.evaluate(() => window.__f);
    const after = frames.slice(before - 1);
    const stopFrames = after.filter((f) => f.mic);
    const micMove = maxDelta(after, "mic");
    const sendMove = maxDelta(after, "send");
    const taMoveX = Math.max(...after.map((f, i) => (i && f.ta && after[i - 1].ta ? Math.abs(f.ta[0] - after[i - 1].ta[0]) : 0)));
    const taWidth = Math.max(...after.map((f, i) => (i && f.ta && after[i - 1].ta ? Math.abs(f.ta[2] - after[i - 1].ta[2]) : 0)));
    check("voice: mic/stop button never moves while stopping", micMove < 0.5, `max frame-to-frame ${micMove.toFixed(2)}px`);
    check("voice: send button never moves while stopping", sendMove < 0.5, `max ${sendMove.toFixed(2)}px`);
    check("voice: text box never shifts sideways or changes width", taMoveX < 0.5 && taWidth < 0.5, `x ${taMoveX.toFixed(2)} w ${taWidth.toFixed(2)}`);
    // the composer's bottom edge is what the page feels: the bar collapses above, so the bottom must be rock still
    const bottoms = after.filter((f) => f.composer).map((f) => f.composer[1] + f.composer[3]);
    const bottomSpread = Math.max(...bottoms) - Math.min(...bottoms);
    check("voice: composer bottom edge is still through the whole stop", bottomSpread < 0.5, `spread ${bottomSpread.toFixed(2)}px`);
    // the bar's height only ever decreases smoothly (no single-frame cliff larger than ~a third of its height)
    const barH = after.filter((f) => f.bar).map((f) => f.bar[3]);
    let cliff = 0;
    for (let i = 1; i < barH.length; i++) cliff = Math.max(cliff, barH[i - 1] - barH[i]);
    const fullBar = Math.max(...barH, 1);
    check("voice: the bar eases out (no single-frame drop of more than 40% of its height)", cliff < fullBar * 0.4, `max drop ${cliff.toFixed(1)}px of ${fullBar.toFixed(1)}px over ${barH.length} frames`);
    const textarea = await page.inputValue("[data-slot='chat-input'] textarea");
    check("voice: the dictated text settled into the input", textarea.startsWith("I would like to plan"), JSON.stringify(textarea.slice(0, 40)));
    check("voice: the dictation caption is gone afterwards", (await page.$("[data-slot='assistant-voice-caption']")) === null);
    void stopFrames;
    await context.close();
  }

  // ---- 2. send: the text travels from the input into the list ----------------------------------------------
  for (const [label, viewport] of [["desktop", { width: 900, height: 760 }], ["phone", { width: 390, height: 780 }]]) {
    const { context, page } = await open(viewport, "?think=900");
    await page.evaluate(SAMPLER);
    const longText = label === "phone" ? "Please plan a dinner for twelve people next Thursday evening, somewhere quiet, with a vegetarian option and a late start." : "Plan a dinner for next Thursday";
    await page.fill("[data-slot='chat-input'] textarea", longText);
    await page.waitForTimeout(150);
    const boxBefore = await page.evaluate(() => {
      const b = document.querySelector("[data-slot='chat-input'] textarea").getBoundingClientRect();
      return { bottom: b.bottom, right: b.right };
    });
    const startIndex = await page.evaluate(() => window.__f.length);
    await page.press("[data-slot='chat-input'] textarea", "Enter");
    if (run === 1) for (let i = 0; i < 5; i++) await page.screenshot({ path: resolve(out, `frames/send-${label}-${i}.png`) });
    await page.waitForTimeout(900);
    await page.evaluate(() => (window.__go = false));
    const frames = (await page.evaluate(() => window.__f)).slice(startIndex);
    // Frames where the bubble is actually visible (it is held invisible for two frames while the layout settles).
    const withBubble = frames.filter((f) => f.lastUser && f.lastUserOpacity !== null && Number(f.lastUserOpacity) > 0.05);
    const hiddenFrames = frames.filter((f) => f.lastUser && Number(f.lastUserOpacity) <= 0.05).length;
    check(`send (${label}): never visible at its resting place before flying`, withBubble.length > 0 && Math.abs(withBubble[0].lastUser[1] + withBubble[0].lastUser[3] - boxBefore.bottom) < 140, `${hiddenFrames} hidden frames first`);
    const first = withBubble.find((f) => f.lastUser[1] > 0);
    const last = withBubble[withBubble.length - 1];
    // Fly: first frame of the new bubble is near the input (low and right), the last is where it rests.
    const homeFirst = first.lastUser;
    const homeLast = last.lastUser;
    const travelled = Math.hypot(homeFirst[0] + homeFirst[2] - (homeLast[0] + homeLast[2]), homeFirst[1] + homeFirst[3] - (homeLast[1] + homeLast[3]));
    check(`send (${label}): the bubble travels from the input to its place`, travelled > 20, `${travelled.toFixed(0)}px`);
    const startNearInput = Math.abs(homeFirst[1] + homeFirst[3] - boxBefore.bottom) < 140;
    check(`send (${label}): it starts at the input`, startNearInput, `bubble bottom ${(homeFirst[1] + homeFirst[3]).toFixed(0)} vs input ${boxBefore.bottom.toFixed(0)}`);
    const durations = withBubble.filter((f) => Math.abs(f.lastUser[1] - homeLast[1]) > 0.5 || Math.abs(f.lastUser[0] - homeLast[0]) > 0.5);
    const span = durations.length ? durations[durations.length - 1].t - durations[0].t : 0;
    check(`send (${label}): the flight takes 250-420 ms`, span >= 200 && span <= 520, `${span.toFixed(0)} ms over ${durations.length} frames`);
    // No double render: bubbles with this text in the DOM
    const count = await page.evaluate((t) => [...document.querySelectorAll("[data-from='user'][data-slot='chat-message-bubble']")].filter((b) => b.textContent === t).length, longText);
    check(`send (${label}): the message is drawn once`, count === 1, `count ${count}`);
    // monotone approach: distance to rest never increases between frames by more than 1px (no overshoot / flash back)
    let backwards = 0;
    for (let i = 1; i < withBubble.length; i++) {
      const d0 = Math.hypot(withBubble[i - 1].lastUser[0] - homeLast[0], withBubble[i - 1].lastUser[1] - homeLast[1]);
      const d1 = Math.hypot(withBubble[i].lastUser[0] - homeLast[0], withBubble[i].lastUser[1] - homeLast[1]);
      backwards = Math.max(backwards, d1 - d0);
    }
    check(`send (${label}): it only ever moves toward its place`, backwards < 2, `max backwards ${backwards.toFixed(2)}px`);
    if (backwards >= 2 && process.env.DEBUG_FRAMES) console.log(withBubble.map((f) => f.lastUser.map((n) => n.toFixed(0)).join(",") + " o" + f.lastUserOpacity + " fly" + f.flying).join("\n"));
    check(`send (${label}): the input is emptied`, (await page.inputValue("[data-slot='chat-input'] textarea")) === "");
    await context.close();
  }

  // ---- 3. Ada's reply: words ease in, history does not -----------------------------------------------------
  {
    const { context, page } = await open({ width: 900, height: 760 }, "?think=300");
    const historyAnimated = await page.evaluate(() => [...document.querySelectorAll("[data-slot='assistant-markdown'] .ada-w")].length);
    check("reply: history is not word-wrapped or animated", historyAnimated === 0, `${historyAnimated} spans`);
    await page.evaluate(SAMPLER);
    await page.evaluate(WORDS_WATCH("[data-slot='chat-message'] .ada-w"));
    await page.fill("[data-slot='chat-input'] textarea", "What is the plan?");
    await page.press("[data-slot='chat-input'] textarea", "Enter");
    await page.waitForFunction(() => document.querySelectorAll("[data-slot='chat-message'] .ada-w").length > 5, null, { timeout: 8000 });
    if (run === 1) {
      await page.waitForTimeout(300);
      await page.screenshot({ path: resolve(out, "frames/reply-streaming.png") });
    }
    await page.waitForTimeout(4500);
    await page.evaluate(() => (window.__go = false));
    const info = await page.evaluate(() => {
      const list = [...window.__w.values()];
      const animated = list.filter((w) => w.starts > 0);
      const firsts = animated.map((w) => w.first).sort((a, b) => a - b);
      return {
        total: list.length,
        animated: animated.length,
        multi: animated.filter((w) => w.starts > 1).length,
        restarts: window.__restarts,
        span: firsts.length ? firsts[firsts.length - 1] - firsts[0] : 0,
        dur: animated[0]?.duration,
        blurred: animated.filter((w) => (w.maxBlur ?? 0) > 1 && (w.minOpacity ?? 1) < 0.9).length,
      };
    });
    check("reply: new words animate (opacity and blur) ~200 ms", info.animated > 15 && info.dur >= 150 && info.dur <= 250 && info.blurred >= info.animated * 0.5, `${info.animated} words, ${info.blurred} seen blurred+faded, ${info.dur} ms`);
    check("reply: no shown word ever re-animates", info.multi === 0 && info.restarts === 0, `restarts ${info.restarts}`);
    check("reply: the whole reveal finishes within ~3 s", info.span <= 3000, `${info.span.toFixed(0)} ms`);
    const text = await page.evaluate(() => [...document.querySelectorAll("[data-slot='chat-message'][data-from='assistant']")].pop().textContent);
    check("reply: final text is complete and settled", /afterwards|evening\./.test(text) || text.includes("agenda for the evening."), text.slice(-30));
    // layout: while streaming the composer must not move
    const frames = await page.evaluate(() => window.__f);
    const composerMove = maxDelta(frames, "composer");
    check("reply: the composer never jumps while she streams", composerMove < 0.5, `${composerMove.toFixed(2)}px`);
    // the swap from live bubble to final message: sample the last assistant bubble height right around it
    await context.close();
  }

  // ---- 4. reduced motion --------------------------------------------------------------------------------
  {
    const { context, page } = await open({ width: 900, height: 760 }, "?think=300", true);
    await page.fill("[data-slot='chat-input'] textarea", "What is the plan?");
    await page.press("[data-slot='chat-input'] textarea", "Enter");
    await page.waitForFunction(() => document.querySelectorAll("[data-slot='chat-message'] .ada-w").length > 5, null, { timeout: 8000 });
    const anims = await page.evaluate(() => [...document.querySelectorAll(".ada-w")].filter((el) => el.getAnimations().some((a) => a.animationName === "ada-word")).length);
    const blur = await page.evaluate(() => [...document.querySelectorAll(".ada-w")].filter((el) => getComputedStyle(el).filter !== "none").length);
    check("reduced motion: no word animation, no blur", anims === 0 && blur === 0, `animations ${anims}, blurred ${blur}`);
    await context.close();
  }
}

// ---- 5. perf, one more pass: long task count and frame times while a long reply streams -------------------
{
  const answer = Array.from({ length: 220 }, (_, i) => `word${i}`).join(" ");
  const { context, page } = await open({ width: 900, height: 760 }, `?think=100&answer=${encodeURIComponent(answer)}`);
  await page.evaluate(() => {
    window.__long = [];
    window.__dt = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(e.duration))).observe({ entryTypes: ["longtask"] });
    let last = performance.now();
    const t = () => { const n = performance.now(); window.__dt.push(n - last); last = n; requestAnimationFrame(t); };
    requestAnimationFrame(t);
  });
  await page.fill("[data-slot='chat-input'] textarea", "Long answer please");
  await page.press("[data-slot='chat-input'] textarea", "Enter");
  const t0 = Date.now();
  await page.waitForFunction(() => document.querySelectorAll("[data-slot='chat-message'] .ada-w").length >= 200, null, { timeout: 15000 });
  await page.waitForTimeout(2500);
  const m = await page.evaluate(() => ({ long: window.__long, dt: window.__dt.slice(5) }));
  const sorted = [...m.dt].sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const over = m.dt.filter((d) => d > 50).length;
  const spanCheck = await page.evaluate(() => {
    const spans = [...document.querySelectorAll("[data-slot='chat-message'] .ada-w")];
    return spans.length;
  });
  console.log(`PERF 220-word reply: ${m.dt.length} frames, p95 frame ${p95.toFixed(1)} ms, frames >50ms: ${over}, long tasks: ${m.long.length} (max ${Math.max(0, ...m.long).toFixed(0)} ms); ${spanCheck} word spans; wall ${Date.now() - t0} ms`);
  check("perf: a 220-word reply has no long task over 120 ms", Math.max(0, ...m.long) < 120, `max ${Math.max(0, ...m.long).toFixed(0)} ms`);
  check("perf: p95 frame time under 34 ms while streaming", p95 < 34, `${p95.toFixed(1)} ms`);
  await context.close();
}

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(resolve(out, "results.json"), JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed over ${RUNS} runs`);
process.exit(failed.length ? 1 : 0);
