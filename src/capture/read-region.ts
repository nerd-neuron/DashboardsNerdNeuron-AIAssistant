import type { CaptureItem, CaptureRegion, CaptureSection } from "../types";

const MAX_SECTIONS = 8;
const MAX_ITEMS = 40;
const MAX_TEXT = 2400;
const MAX_VALUE = 300;
const MAX_CARD_TEXT = 500;

/**
 * What can be an item on the page: a table's row, an element the page names for its assistant
 * (`data-agent-id`, `data-capture-item`), a record card (`data-offer`, `data-payment`, …), an article
 * or a list entry. Sections and rail tabs are containers, not items.
 */
const ITEMS = [
  "tbody tr",
  "[data-capture-item]",
  "[data-agent-id]:not([data-agent-id^='section:']):not([data-agent-id^='tab:'])",
  "[data-offer]",
  "[data-payment]",
  "[data-agreement]",
  "[data-payout]",
  "[data-post]",
  "article",
  "li",
].join(", ");

/** The ids a page puts on its records, read as `kind:id`. */
const REFS = ["data-capture-item", "data-agent-id", "data-offer", "data-payment", "data-agreement", "data-payout", "data-post"];

const squash = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();
const cap = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit - 1)}…` : text);
const outsidePane = (el: Element) => !el.closest("[data-slot=assistant-pane]");

/** How much of a box lies inside the region, as a share of the box (0–1). */
export function shareInside(box: DOMRect, region: CaptureRegion): number {
  const width = Math.min(box.right, region.x + region.width) - Math.max(box.left, region.x);
  const height = Math.min(box.bottom, region.y + region.height) - Math.max(box.top, region.y);
  if (width <= 0 || height <= 0) return 0;
  const area = box.width * box.height;
  return area > 0 ? (width * height) / area : 0;
}

/** How much of the region lies inside a box, as a share of the region (0–1). */
function regionInside(box: DOMRect, region: CaptureRegion): number {
  const width = Math.min(box.right, region.x + region.width) - Math.max(box.left, region.x);
  const height = Math.min(box.bottom, region.y + region.height) - Math.max(box.top, region.y);
  if (width <= 0 || height <= 0) return 0;
  const area = region.width * region.height;
  return area > 0 ? (width * height) / area : 0;
}

/** Elements the selection holds: at least two fifths of them inside it, or the selection mostly inside one. */
function chosen(elements: Element[], region: CaptureRegion): Element[] {
  const picked = elements.filter((el) => {
    const box = el.getBoundingClientRect();
    return shareInside(box, region) >= 0.4 || regionInside(box, region) >= 0.6;
  });
  // The innermost win: a card holding a chosen row is the row's context, not a second item.
  return picked.filter((el) => !picked.some((other) => other !== el && el.contains(other)));
}

function rowItem(row: Element): CaptureItem {
  const table = row.closest("table");
  const headers = table ? [...table.querySelectorAll("thead th")].map((th) => squash(th.textContent)) : [];
  const cells = [...row.querySelectorAll("td, th")];
  const fields: Record<string, string> = {};
  cells.forEach((cell, index) => {
    const value = squash((cell as HTMLElement).innerText ?? cell.textContent);
    if (!value) return;
    const header = headers[index] || `Column ${index + 1}`;
    fields[header] = cap(value, MAX_VALUE);
  });
  return Object.keys(fields).length
    ? { kind: "row", fields }
    : { kind: "row", text: cap(squash((row as HTMLElement).innerText ?? row.textContent), MAX_CARD_TEXT) };
}

function refOf(el: Element): string | undefined {
  for (const name of REFS) {
    const value = el.getAttribute(name);
    if (value) return name === "data-agent-id" || name === "data-capture-item" ? value : `${name.slice(5)}:${value}`;
  }
  return undefined;
}

function cardItem(el: Element): CaptureItem {
  // Labelled values the page drew as a definition list are kept as fields.
  const fields: Record<string, string> = {};
  for (const term of el.querySelectorAll("dt")) {
    const value = term.nextElementSibling?.tagName === "DD" ? squash(term.nextElementSibling.textContent) : "";
    const label = squash(term.textContent);
    if (label && value) fields[label] = cap(value, MAX_VALUE);
  }
  const item: CaptureItem = { kind: "card", text: cap(squash((el as HTMLElement).innerText ?? el.textContent), MAX_CARD_TEXT) };
  if (Object.keys(fields).length) item.fields = fields;
  const ref = refOf(el);
  if (ref) item.ref = ref;
  return item;
}

function itemOf(el: Element): CaptureItem {
  return el.matches("tbody tr") ? rowItem(el) : cardItem(el);
}

/** The text inside the region, in reading order: every text node with a line drawn mostly inside it. */
export function textInside(root: Element, region: CaptureRegion, limit = MAX_TEXT): string {
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      const parent = node.parentElement;
      if (!parent || !outsidePane(parent) || !squash(node.textContent)) return NodeFilter.FILTER_REJECT;
      if (parent.closest("script, style, [aria-hidden=true]")) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const parts: string[] = [];
  let total = 0;
  for (let node = walker.nextNode(); node && total < limit; node = walker.nextNode()) {
    const range = doc.createRange();
    range.selectNodeContents(node);
    const rects = typeof range.getClientRects === "function" ? [...range.getClientRects()] : [];
    if (!rects.some((rect) => shareInside(rect, region) >= 0.5)) continue;
    const text = squash(node.textContent);
    if (parts[parts.length - 1] === text) continue;
    parts.push(text);
    total += text.length + 1;
  }
  return cap(parts.join(" "), limit);
}

function titleOf(section: Element): string {
  return (
    squash(section.getAttribute("data-agent-label")) ||
    squash(section.querySelector("h1, h2, h3")?.textContent) ||
    squash(section.getAttribute("aria-label")) ||
    "Section"
  );
}

/**
 * What a region of the page holds, as the page itself describes it: the sections it covers
 * (`data-section`, titled by `data-agent-label`), and inside each the rows — by their column headers —
 * and the record cards it holds, else the text it holds. The assistant's pane is never read.
 */
export function readRegion(
  root: Element,
  region: CaptureRegion,
  options: { items?: string; fallbackTitle?: string } = {},
): { sections: CaptureSection[]; text: string } {
  const selector = options.items ? `${ITEMS}, ${options.items}` : ITEMS;
  const touching = [...root.querySelectorAll("[data-section]")].filter(
    (el) => outsidePane(el) && shareInside(el.getBoundingClientRect(), region) > 0,
  );
  const innermost = touching.filter((el) => !touching.some((other) => other !== el && el.contains(other)));
  const containers = innermost.length ? innermost.slice(0, MAX_SECTIONS) : [root];
  let budget = MAX_ITEMS;
  const sections: CaptureSection[] = [];
  for (const container of containers) {
    const items = chosen([...container.querySelectorAll(selector)].filter(outsidePane), region)
      .slice(0, Math.max(0, budget))
      .map(itemOf);
    budget -= items.length;
    if (!items.length) {
      const text = textInside(container, region, MAX_CARD_TEXT);
      if (text) items.push({ kind: "text", text });
    }
    // A section the box covers is named even with nothing readable inside it: where they pointed is the point.
    if (!items.length && container === root) continue;
    const section: CaptureSection = {
      title: container === root ? options.fallbackTitle || "This page" : titleOf(container),
      items,
    };
    const key = container === root ? null : container.getAttribute("data-section");
    if (key) section.key = key;
    sections.push(section);
  }
  return { sections, text: textInside(root, region) };
}

/** What the chip says: the section and how much of it — "Members · 3 rows", "Offers, Payments". */
export function captureLabel(sections: CaptureSection[], fallback = "Part of the page"): string {
  if (!sections.length) return fallback;
  if (sections.length > 1) {
    const names = sections.map((section) => section.title);
    return names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(", ");
  }
  const [section] = sections;
  const rows = section.items.filter((item) => item.kind === "row").length;
  const cards = section.items.filter((item) => item.kind === "card").length;
  if (rows) return `${section.title} · ${rows} ${rows === 1 ? "row" : "rows"}`;
  if (cards) return `${section.title} · ${cards} ${cards === 1 ? "item" : "items"}`;
  return section.title;
}
