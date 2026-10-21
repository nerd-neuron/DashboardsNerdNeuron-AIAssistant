import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AnimatedMarkdown } from "../src/components/animated-markdown";
import { CopyButton } from "../src/components/copy-button";
import { MOTION_CSS } from "../src/motion";
import { playFlight, setFlight, takeFlight } from "../src/flight";
import { useWordReveal } from "../src/hooks/use-word-reveal";
import { messageFull } from "../src/message-time";
import { REVEAL_CAP_MS, WORD_MS, staggerGap, tokenize } from "../src/words";

function keys(text: string, hook: ReturnType<typeof renderHook<ReturnType<typeof useWordReveal>, string>>) {
  hook.rerender(text);
  return hook.result.current.map((word) => word.key);
}

describe("word reveal keys", () => {
  it("gives a word a key from its index, and keeps it while the text only grows", () => {
    const hook = renderHook((text: string) => useWordReveal(text), { initialProps: "" });
    const a = keys("hello", hook);
    const b = keys("hello wor", hook);
    const c = keys("hello world and more", hook);
    expect(b[0]).toBe(a[0]);
    expect(c.slice(0, 2)).toEqual(b);
    expect(new Set(c).size).toBe(4);
  });

  it("a half-heard word that completes is the same word, not a new one", () => {
    const hook = renderHook((text: string) => useWordReveal(text), { initialProps: "" });
    keys("good mor", hook);
    const before = hook.result.current.map((w) => w.key);
    const after = keys("good morning", hook);
    expect(after).toEqual(before);
  });

  it("a revised earlier word gets a new key; the others keep theirs", () => {
    const hook = renderHook((text: string) => useWordReveal(text), { initialProps: "" });
    const first = keys("I will see you there tomorrow", hook);
    const second = keys("I will see you their tomorrow", hook);
    second.forEach((key, index) => {
      if (index === 4) expect(key).not.toBe(first[index]);
      else expect(key).toBe(first[index]);
    });
  });

  it("staggers a batch and never lets a long one run past the cap", () => {
    expect(staggerGap(1)).toBeLessThanOrEqual(40);
    const words = 600;
    expect((words - 1) * staggerGap(words) + WORD_MS).toBeLessThanOrEqual(REVEAL_CAP_MS + 1);
    expect(tokenize("a b ").open).toBe(false);
    expect(tokenize("a b").open).toBe(true);
  });

  it("gives only the new words a delay, and remembers it", () => {
    const hook = renderHook((text: string) => useWordReveal(text), { initialProps: "one two" });
    const first = hook.result.current.map((w) => w.delay);
    hook.rerender("one two three four five");
    const second = hook.result.current;
    expect(second.slice(0, 2).map((w) => w.delay)).toEqual(first);
    expect(second[3].delay).toBeGreaterThan(second[2].delay);
  });
});

describe("the reveal stylesheet", () => {
  it("animates opacity and blur together in 150-250 ms and turns both off for reduced motion", () => {
    const rule = /\.ada-w \{[^}]*animation: ada-word (\d+)ms cubic-bezier/.exec(MOTION_CSS);
    expect(rule).not.toBeNull();
    const ms = Number(rule?.[1]);
    expect(ms).toBeGreaterThanOrEqual(150);
    expect(ms).toBeLessThanOrEqual(250);
    expect(MOTION_CSS).toMatch(/@keyframes ada-word \{ from \{ opacity: 0; filter: blur\(\d+px\) \} to \{ opacity: 1; filter: blur\(0\) \} \}/);
    const reduced = MOTION_CSS.slice(MOTION_CSS.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain(".ada-w");
    expect(reduced).toContain("animation: none !important");
  });
});

describe("AnimatedMarkdown", () => {
  it("wraps prose words, leaves code literal, and keeps already shown word elements across renders", () => {
    const { container, rerender } = render(<AnimatedMarkdown>{"Hello brave"}</AnimatedMarkdown>);
    const first = [...container.querySelectorAll(".ada-w")];
    expect(first.map((n) => n.textContent)).toEqual(["Hello", "brave"]);
    rerender(<AnimatedMarkdown>{"Hello brave new world"}</AnimatedMarkdown>);
    const second = [...container.querySelectorAll(".ada-w")];
    expect(second.map((n) => n.textContent)).toEqual(["Hello", "brave", "new", "world"]);
    // The same DOM nodes: React did not remount them, so their animation never restarts.
    expect(second[0]).toBe(first[0]);
    expect(second[1]).toBe(first[1]);
    expect((second[2] as HTMLElement).style.getPropertyValue("--ada-d")).toBe("");
    expect(container.textContent).toBe("Hello brave new world");
  });

  it("does not split a code block, and renders lists and bold", () => {
    const { container } = render(<AnimatedMarkdown>{"**Bold** text\n\n- one\n- two\n\n```\nlet a  =  1\n```"}</AnimatedMarkdown>);
    expect(container.querySelector("strong .ada-w")?.textContent).toBe("Bold");
    expect(container.querySelectorAll("li").length).toBe(2);
    expect(container.querySelector("pre")?.textContent).toContain("let a  =  1");
    expect(container.querySelector("pre .ada-w")).toBeNull();
  });
});

describe("copy", () => {
  it("is a named button that copies the text and confirms", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<CopyButton text="Hello there" />);
    fireEvent.click(screen.getByRole("button", { name: "Copy message" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("Hello there"));
    await waitFor(() => expect(document.querySelector("[data-slot='assistant-copied']")?.textContent).toBe("Copied"));
  });

  it("shows a full date and time for the tooltip, empty when there is none", () => {
    expect(messageFull("2026-10-19T10:05:00Z")).toMatch(/2026/);
    expect(messageFull(undefined)).toBe("");
    expect(messageFull("nope")).toBe("");
  });
});

describe("the send flight", () => {
  const element = (rect: Partial<DOMRect>) => {
    const node = document.createElement("div");
    node.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON() {}, ...rect }) as DOMRect;
    node.animate = vi.fn(() => ({}) as Animation);
    document.body.appendChild(node);
    return node;
  };

  it("is taken once, only for the same text", () => {
    setFlight({ text: "hi", from: { left: 0, right: 100, bottom: 500, width: 100, height: 30 }, anchor: null, anchorBottom: 0 });
    expect(takeFlight("other")).toBeNull();
    expect(takeFlight(" hi ")).not.toBeNull();
    expect(takeFlight("hi")).toBeNull();
  });

  it("moves the bubble and the list with transforms and opacity only, in 250-400 ms", () => {
    const bubble = element({ right: 300, bottom: 200 });
    const content = element({});
    const anchor = element({ bottom: 180 });
    playFlight({ text: "hi", from: { left: 0, right: 320, bottom: 600, width: 300, height: 30 }, anchor, anchorBottom: 230, at: Date.now() }, bubble, content, false);
    const frames = (bubble.animate as ReturnType<typeof vi.fn>).mock.calls[0] as [Keyframe[], KeyframeAnimationOptions];
    for (const frame of frames[0]) expect(Object.keys(frame).filter((k) => !["transform", "opacity", "transformOrigin"].includes(k))).toEqual([]);
    expect(frames[1].duration).toBeGreaterThanOrEqual(250);
    expect(frames[1].duration).toBeLessThanOrEqual(400);
    expect((content.animate as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1);
  });

  it("is a plain fade, with no travel, for reduced motion", () => {
    const bubble = element({});
    const content = element({});
    playFlight({ text: "hi", from: { left: 0, right: 320, bottom: 600, width: 300, height: 30 }, anchor: null, anchorBottom: 0, at: Date.now() }, bubble, content, true);
    const frames = (bubble.animate as ReturnType<typeof vi.fn>).mock.calls[0][0] as Keyframe[];
    expect(frames.every((frame) => !("transform" in frame))).toBe(true);
    expect((content.animate as ReturnType<typeof vi.fn>).mock.calls.length).toBe(0);
  });
});

void act;
