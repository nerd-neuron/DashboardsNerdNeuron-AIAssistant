import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const api = {
  conversation: vi.fn(async () => ({ conversation_id: "c-1", conversation: { id: "c-1", last_seq: 0 }, messages: [], has_more: false })),
  resume: vi.fn(async () => ({ status: "success", ran: false })),
  resumeTurn: vi.fn(),
  tasks: vi.fn(async () => null),
  sendMessage: vi.fn(async () => undefined),
  resolveApproval: vi.fn(),
  completeTask: vi.fn(),
  socketUrl: vi.fn(async () => null),
};
vi.mock("../src/api/client", () => ({ AssistantApi: vi.fn(() => api), AssistantApiError: class extends Error {} }));
vi.mock("../src/api/realtime", () => ({
  AssistantRealtime: vi.fn(() => ({ connect: vi.fn(async () => undefined), close: vi.fn() })),
}));
vi.mock("../src/capture/thumbnail", () => ({ thumbnailOf: vi.fn(async () => "data:image/jpeg;base64,AAAA") }));

import { captureLabel, readRegion } from "../src/capture/read-region";
import { Composer } from "../src/components/composer";
import { AssistantProvider } from "../src/context";
import type { AssistantConfig } from "../src/types";

/** jsdom has no layout: every element gets the box the test gives it. */
function place(el: Element, x: number, y: number, width: number, height: number) {
  (el as HTMLElement).getBoundingClientRect = () =>
    ({ x, y, left: x, top: y, width, height, right: x + width, bottom: y + height, toJSON: () => ({}) }) as DOMRect;
}

function members(): HTMLElement {
  const root = document.createElement("main");
  root.innerHTML = `
    <section data-section="community.members" data-agent-label="Members">
      <h2>Members</h2>
      <table><thead><tr><th>Name</th><th>Title</th><th>Company</th></tr></thead>
      <tbody>
        <tr><td>Rana Aziz</td><td>VP Engineering</td><td>Northwind</td></tr>
        <tr><td>Omar Haddad</td><td>CEO</td><td>Lattice Bio</td></tr>
        <tr><td>Mei Lin</td><td>Head of Product</td><td>Quanta</td></tr>
      </tbody></table>
    </section>
    <section data-section="community.requests" data-agent-label="Requests"><p>Nobody waiting</p></section>
    <div data-slot="assistant-pane"><section data-section="pane.secret" data-agent-label="Never read">secret</section></div>`;
  document.body.appendChild(root);
  place(root, 0, 0, 1000, 900);
  const [list, requests] = root.querySelectorAll("section");
  place(list, 0, 0, 800, 300);
  place(requests, 0, 400, 800, 100);
  place(root.querySelector("[data-section='pane.secret']") as Element, 0, 0, 1000, 900);
  root.querySelectorAll("tbody tr").forEach((row, index) => place(row, 0, 60 + index * 40, 800, 40));
  return root;
}

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

describe("reading what the person pointed at", () => {
  it("names the section and keeps each row by its columns — and never reads the assistant's own pane", () => {
    const root = members();
    // A box over the first two rows of the Members table.
    const { sections } = readRegion(root, { x: 0, y: 55, width: 800, height: 85 });
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({ key: "community.members", title: "Members" });
    expect(sections[0].items).toEqual([
      { kind: "row", fields: { Name: "Rana Aziz", Title: "VP Engineering", Company: "Northwind" } },
      { kind: "row", fields: { Name: "Omar Haddad", Title: "CEO", Company: "Lattice Bio" } },
    ]);
    expect(captureLabel(sections)).toBe("Members · 2 rows");
    expect(JSON.stringify(sections)).not.toContain("secret");
  });

  it("names every section a box covers", () => {
    const root = members();
    const { sections } = readRegion(root, { x: 0, y: 250, width: 800, height: 200 });
    expect(sections.map((section) => section.title)).toEqual(["Members", "Requests"]);
    expect(captureLabel(sections)).toBe("Members, Requests");
  });
});

/** jsdom has no PointerEvent: a mouse event that says it came from a mouse. */
function pointer(type: string, init: MouseEventInit & { buttons?: number }) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, "pointerType", { value: "mouse" });
  return event;
}

function page() {
  const root = members();
  const config: AssistantConfig = {
    clientId: "agm_x",
    apiBaseUrl: "http://api",
    getAccessToken: () => "t",
    capture: { root: () => root, context: () => ({ page: "Club", tab: { key: "community", title: "Club" } }) },
  };
  render(
    <AssistantProvider config={config}>
      <Composer />
    </AssistantProvider>,
  );
  return root.querySelector("tbody tr") as HTMLElement;
}

describe("dragging with the right button", () => {
  it("adds what is inside to the message, unsent, with its picture; the message then carries it", async () => {
    const row = page();
    act(() => {
      row.dispatchEvent(pointer("pointerdown", { button: 2, buttons: 2, clientX: 2, clientY: 55 }));
      window.dispatchEvent(pointer("pointermove", { buttons: 2, clientX: 400, clientY: 140 }));
    });
    expect(screen.getByText("Release to add it to your message")).toBeTruthy();
    expect(screen.getByText("Left-click or Esc to cancel")).toBeTruthy();
    act(() => {
      window.dispatchEvent(pointer("pointerup", { button: 2, buttons: 0, clientX: 800, clientY: 140 }));
    });
    expect(await screen.findByText("Members · 2 rows")).toBeTruthy();
    expect(api.sendMessage).not.toHaveBeenCalled();
    await waitFor(() => expect(document.querySelector("[data-slot=assistant-capture-chip] img")).toBeTruthy());
    const box = screen.getByPlaceholderText("Ask Ada about what you selected…");
    fireEvent.change(box, { target: { value: "Who should I invite first?" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalled());
    const [text, extras] = api.sendMessage.mock.calls[0] as unknown as [string, { captures: { label: string; sections: unknown[]; thumbnail: string }[] }];
    expect(text).toBe("Who should I invite first?");
    expect(extras.captures[0]).toMatchObject({ label: "Members · 2 rows", thumbnail: "data:image/jpeg;base64,AAAA" });
    // Sent: the composer holds no capture any more.
    await waitFor(() => expect(document.querySelector("[data-slot=assistant-composer] [data-slot=assistant-capture-chip]")).toBeNull());
  });

  it("is cancelled by a left click while the right button is held, and by Esc", async () => {
    const row = page();
    act(() => {
      row.dispatchEvent(pointer("pointerdown", { button: 2, buttons: 2, clientX: 2, clientY: 55 }));
      window.dispatchEvent(pointer("pointermove", { buttons: 2, clientX: 400, clientY: 140 }));
      window.dispatchEvent(pointer("mousedown", { button: 0, buttons: 3, clientX: 400, clientY: 140 }));
      window.dispatchEvent(pointer("pointerup", { button: 2, buttons: 0, clientX: 400, clientY: 140 }));
    });
    expect(screen.getByText("Selection cancelled")).toBeTruthy();
    expect(document.querySelector("[data-slot=assistant-capture-chip]")).toBeNull();
    act(() => {
      row.dispatchEvent(pointer("pointerdown", { button: 2, buttons: 2, clientX: 2, clientY: 55 }));
      window.dispatchEvent(pointer("pointermove", { buttons: 2, clientX: 400, clientY: 140 }));
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      window.dispatchEvent(pointer("pointerup", { button: 2, buttons: 0, clientX: 400, clientY: 140 }));
    });
    expect(document.querySelector("[data-slot=assistant-capture-chip]")).toBeNull();
  });

  it("takes a plain right click for a click: nothing is added", () => {
    const row = page();
    act(() => {
      row.dispatchEvent(pointer("pointerdown", { button: 2, buttons: 2, clientX: 20, clientY: 70 }));
      window.dispatchEvent(pointer("pointerup", { button: 2, buttons: 0, clientX: 22, clientY: 71 }));
    });
    expect(document.querySelector("[data-slot=assistant-capture-chip]")).toBeNull();
  });
});

describe("the approval card", () => {
  it("reads like a person, never like the tool's arguments", async () => {
    const { approvalLines } = await import("../src/components/blocks/approval-card");
    const lines = approvalLines({
      event_id: "1b0f4a52-8d2e-4a1f-9c55-0d8c2b5e8a11",
      tag_type: "invitation",
      name: "VIP guests",
      is_public: false,
      company_ids: ["a", "b"],
      tags: ["Fintech", "Banks"],
      page_context: { dashboard: true },
    });
    expect(lines).toEqual(["Tag type: invitation", "Name: VIP guests", "Is public: No", "Tags: Fintech, Banks"]);
  });
});
