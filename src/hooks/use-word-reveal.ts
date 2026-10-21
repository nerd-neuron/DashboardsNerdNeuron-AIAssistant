"use client";

import { useRef } from "react";

import { type Tokens, nextRevisions, staggerGap, tokenize } from "../words";

export interface RevealWord {
  /** Stable per word index and revision: a word already on screen keeps its element, so it never animates again. */
  key: string;
  text: string;
  /** Milliseconds to wait before this word's animation — fixed when it first appears, never changed after. */
  delay: number;
}

/**
 * The words of a growing text, each with a stable key. Only a word that is new, or was revised, gets a new key —
 * so React mounts (and the stylesheet animates) exactly those. Reading the previous words from a ref during
 * render is what lets the keys come out of the same pass that draws them. Words that arrive in one batch are
 * staggered; the stagger is remembered per key so a later render never restarts a running animation.
 */
export function useWordReveal(text: string): RevealWord[] {
  const previous = useRef<Tokens & { revs: number[] }>({ words: [], open: false, revs: [] });
  const delays = useRef(new Map<string, number>());
  const next = tokenize(text);
  const revs = nextRevisions(previous.current, next);
  previous.current = { ...next, revs };

  const keys = next.words.map((_, index) => `${index}.${revs[index]}`);
  const fresh = keys.filter((key) => !delays.current.has(key));
  const gap = staggerGap(fresh.length);
  fresh.forEach((key, order) => delays.current.set(key, order * gap));
  if (delays.current.size > keys.length * 2 + 64) {
    const live = new Set(keys);
    for (const key of delays.current.keys()) if (!live.has(key)) delays.current.delete(key);
  }
  return next.words.map((word, index) => ({ key: keys[index], text: word, delay: delays.current.get(keys[index]) ?? 0 }));
}
