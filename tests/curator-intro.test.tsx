import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CuratorIntroCard } from "../src/components/blocks/curator-intro-card";
import type { CuratorIntroBlock } from "../src/types";

describe("Curator introduction cards", () => {
  const base: CuratorIntroBlock = {
    type: "curator_intro", step: "network", kicker: "Step 1 of 3 · Your network grows",
    title: "150 new connections, every week", tiles: [{ title: "Picked for you", text: "The leaders in your area" }],
    replies: { primary: { label: "Got it" } },
  };
  it("draws the network copy and sends a reply only on a press", () => {
    const reply = vi.fn();
    render(<CuratorIntroCard block={base} onReply={reply} />);
    expect(screen.getByText(base.title)).toBeTruthy();
    expect(screen.getByText("Picked for you")).toBeTruthy();
    expect(reply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Got it/ }));
    expect(reply).toHaveBeenCalledWith({ label: "Got it" });
  });
  it("draws the five weekdays and the approval rule", () => {
    render(<CuratorIntroCard block={{ ...base, step: "brand", days: [{ day: "Mon", title: "Insight" }, { day: "Tue", title: "Story" }, { day: "Wed", title: "Question" }, { day: "Thu", title: "News take" }, { day: "Fri", title: "Lesson" }], footer: "Nothing is posted without your OK." }} onReply={vi.fn()} />);
    expect(screen.getByText("Fri")).toBeTruthy();
    expect(screen.getByText("Nothing is posted without your OK.")).toBeTruthy();
  });
  it("draws sponsorship rather than payment for attendance", () => {
    render(<CuratorIntroCard block={{ ...base, step: "earn", tiles: [], chain: ["A company in your network", "sponsors a club dinner", "you get paid"], range: [{ value: "$1K", caption: "Smaller company, smaller buy" }, { value: "$4K", caption: "Bigger company, bigger buy" }] }} onReply={vi.fn()} />);
    expect(screen.getByText("sponsors a club dinner")).toBeTruthy();
    expect(screen.getByText("$4K")).toBeTruthy();
  });
});
