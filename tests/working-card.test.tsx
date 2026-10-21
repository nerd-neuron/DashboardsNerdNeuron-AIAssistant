import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { WorkingCard } from "../src/components/blocks/working-card";
import type { WorkingBlock } from "../src/types";

const working: WorkingBlock = {
  type: "working",
  title: "Matching you with founders for your goal",
  hints: ["Reading your goal", "Looking across our founders", "Choosing the closest fits", "A fourth is dropped"],
};

describe("WorkingCard", () => {
  it("shows the title as a status and at most three phases, with no numbers", () => {
    const { container } = render(<WorkingCard block={working} onReply={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toBe(working.title);
    expect(container.querySelectorAll("[data-hint]")).toHaveLength(3);
    expect(container.textContent).not.toMatch(/\d/);
  });

  it("settles into one quiet line once something follows it", () => {
    const { container } = render(<WorkingCard block={working} onReply={vi.fn()} settled />);
    expect(container.querySelector("[data-state='done']")).not.toBeNull();
    expect(container.querySelector("[data-hint]")).toBeNull();
  });

  it("is a calm retry card whose reply sends the person's try again", () => {
    const onReply = vi.fn();
    const block: WorkingBlock = {
      type: "working",
      title: "The match didn't finish",
      state: "retry",
      text: "Your goal is saved.",
      replies: { primary: { label: "Try again" } },
    };
    render(<WorkingCard block={block} onReply={onReply} />);
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onReply).toHaveBeenCalledWith(expect.objectContaining({ label: "Try again" }));
  });
});
