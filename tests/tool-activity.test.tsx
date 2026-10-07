import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { groupActivity, ToolActivityList, ToolActivityPill, type ToolActivityItem } from "../src/components/tool-activity";

const three: ToolActivityItem[] = [
  { id: "a", label: "Searching your community", running: false },
  { id: "b", label: "Searching your community", running: false },
  { id: "c", label: "Searching your community", running: false },
];

function Harness({ items }: { items: ToolActivityItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      {open ? <ToolActivityList id="tools" items={items} /> : null}
      <ToolActivityPill controls="tools" items={items} onToggle={() => setOpen((value) => !value)} open={open} />
    </div>
  );
}

describe("what Ada used, as one pill", () => {
  it("says how many tools in one word, and lists them only when asked", () => {
    render(<Harness items={three} />);
    const pill = screen.getByRole("button", { name: /3 tools/ });
    expect(pill.getAttribute("aria-expanded")).toBe("false");
    expect(document.querySelector("[data-slot='assistant-tools-list']")).toBeNull();
    fireEvent.click(pill);
    expect(pill.getAttribute("aria-expanded")).toBe("true");
    const list = document.querySelector("[data-slot='assistant-tools-list']") as HTMLElement;
    // Three identical searches are one line with a count, not three rows.
    expect(list.querySelectorAll("li")).toHaveLength(1);
    expect(list.textContent).toContain("Searching your community");
    expect(list.textContent).toContain("×3");
  });

  it("is singular for one tool and spins while any is still running", () => {
    render(<Harness items={[{ id: "a", label: "Reading the brief", running: true }]} />);
    const pill = screen.getByRole("button", { name: /1 tool$/ });
    expect(pill.hasAttribute("data-running")).toBe(true);
  });

  it("keeps distinct tools apart and in the order they ran", () => {
    expect(
      groupActivity([
        { id: "a", label: "Reading the brief", running: false },
        { id: "b", label: "Searching your community", running: true },
        { id: "c", label: "Reading the brief", running: false },
      ]),
    ).toEqual([
      { label: "Reading the brief", count: 2, running: false },
      { label: "Searching your community", count: 1, running: true },
    ]);
  });
});
