import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { FocusSwitchCard } from "../src/components/blocks/focus-switch-card";
import type { FocusSwitchBlock } from "../src/types";

const block: FocusSwitchBlock = {
  type: "focus_switch", request_id: "switch-1", reason: "", then_message: "",
  from: { id: "a", title: "Setup" }, to: { id: "b", title: "Dinner", date: null, city: "" },
};

describe("focus confirmation", () => {
  it("waits for confirmation before claiming the dinner opened", async () => {
    let accept!: () => void;
    const onOpen = vi.fn(() => new Promise<void>((resolve) => { accept = resolve; }));
    render(<FocusSwitchCard block={block} onOpen={onOpen} onStay={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Open Dinner" }));
    expect(screen.queryByText("Opened Dinner.")).toBeNull();
    expect(screen.getByRole("button", { name: "Open Dinner" })).toHaveProperty("disabled", true);
    accept();
    await screen.findByText("Opened Dinner.");
  });

  it("shows refusal and preserves the choice without claiming success", async () => {
    render(<FocusSwitchCard block={block} onOpen={vi.fn().mockRejectedValue(new Error("Access changed."))} onStay={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Open Dinner" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Access changed.");
    await waitFor(() => expect(screen.getByRole("button", { name: "Open Dinner" })).toHaveProperty("disabled", false));
    expect(screen.queryByText("Opened Dinner.")).toBeNull();
  });
});
