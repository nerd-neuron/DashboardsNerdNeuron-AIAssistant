/**
 * Word-by-word reveal, shared by the dictation caption and Ada's streamed answers. Pure helpers: the components
 * own the DOM, these own the arithmetic, so the rules are testable without a browser.
 */

/** How long one word takes to come in (opacity 0 → 1 and blur → sharp, ease-out). */
export const WORD_MS = 200;
/** The gap between two words that arrive together. */
export const STAGGER_MS = 40;
/** A long answer never takes longer than this to finish revealing, whatever its length. */
export const REVEAL_CAP_MS = 1800;

export interface Tokens {
  words: string[];
  /** The last word has no space after it yet: it may still be growing ("hel" → "hello"). */
  open: boolean;
}

export function tokenize(text: string): Tokens {
  const words = text.split(/\s+/).filter(Boolean);
  return { words, open: words.length > 0 && !/\s$/.test(text) };
}

/**
 * The revision of each word, which is half of its React key. A word keeps its revision while it only grows at the
 * end (a partial becoming whole), and takes the next one when it is REVISED — "there" heard as "their", or an
 * earlier word corrected — so exactly the changed words remount and animate again, and no other word does.
 */
export function nextRevisions(prev: Tokens & { revs: number[] }, next: Tokens): number[] {
  return next.words.map((word, index) => {
    const before = prev.words[index];
    const rev = prev.revs[index] ?? 0;
    if (before === undefined || before === word) return rev;
    const wasGrowing = index === prev.words.length - 1 && prev.open;
    return wasGrowing && word.startsWith(before) ? rev : rev + 1;
  });
}

/**
 * The gap between the starts of `count` words that arrive together: a steady STAGGER_MS, shrinking so the whole
 * batch still ends inside the cap (a long answer arriving at once sweeps in, it does not crawl).
 */
export function staggerGap(count: number, backlogMs = 0): number {
  if (count <= 0) return 0;
  const room = Math.max(0, REVEAL_CAP_MS - WORD_MS - backlogMs);
  return Math.min(STAGGER_MS, room / count);
}

/**
 * Walks the words of an answer in order and says which are NEW (no word at that index before, or a different one)
 * and when each should start. `cursor` is when the previous word was scheduled, so a backlog queues behind it.
 * Pure: the caller keeps `prev` and `cursor` between calls.
 */
export function planReveal(
  prev: string[],
  next: string[],
  births: number[],
  now: number,
  cursor: number,
): { births: number[]; cursor: number; fresh: number } {
  const fresh: number[] = [];
  next.forEach((word, index) => {
    if (prev[index] !== word) fresh.push(index);
  });
  const out = next.map((_, index) => (prev[index] === next[index] ? (births[index] ?? 0) : 0));
  let at = Math.max(now, cursor);
  const gap = staggerGap(fresh.length, Math.max(0, at - now));
  for (const index of fresh) {
    out[index] = at;
    at += gap;
  }
  return { births: out, cursor: fresh.length ? at : cursor, fresh: fresh.length };
}
