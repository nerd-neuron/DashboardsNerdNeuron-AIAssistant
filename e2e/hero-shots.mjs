// Screenshots of the hero card's caption chip at 360, 390 and 1440 wide; fails if the label is cut or leaves the photo.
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
const names = ["Maya", "Amirhossein Norozzadeh", "Zoë", "Bartholomew Montgomery-Smythe III", "Test Maya Founder"];
let bad = 0;
for (const width of [360, 390, 1440]) {
  for (const [i, name] of names.entries()) {
    const page = await browser.newPage({ viewport: { width, height: 700 } });
    await page.goto(`${base}?name=${encodeURIComponent(name)}`);
    await page.waitForSelector("[data-slot='assistant-hero-portrait']");
    const m = await page.evaluate(() => {
      const p = document.querySelector("[data-slot='assistant-hero-portrait']").getBoundingClientRect();
      const label = [...document.querySelectorAll("[data-slot='assistant-hero-portrait'] p")].pop();
      const chip = label.parentElement.getBoundingClientRect();
      return { cut: label.scrollWidth > label.clientWidth + 1, lines: Math.round(label.getBoundingClientRect().height / parseFloat(getComputedStyle(label).lineHeight)), inside: chip.left >= p.left && chip.right <= p.right && chip.top >= p.top, text: label.textContent, chipW: Math.round(chip.width), photoW: Math.round(p.width) };
    });
    const ok = !m.cut && m.lines === 1 && m.inside;
    if (!ok) bad++;
    console.log(ok ? "PASS" : "FAIL", width, name, JSON.stringify(m));
    await page.screenshot({ path: resolve(out, `shots/hero-${width}-${i}.png`), clip: { x: 0, y: 0, width, height: 420 } });
    await page.close();
  }
}
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
