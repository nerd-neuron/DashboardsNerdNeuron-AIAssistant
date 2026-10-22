import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PersonLine } from "../src/components/blocks/card-shell";

describe("a person's line on a card", () => {
  const person = {
    name: "Awinash Sinha",
    title: "Chief Digital Information Officer & Growth Lead",
    company: "Acme",
    detail: "Your revenue operations expertise fits this table, and guests here are advisors near your SaaS.",
  };

  it("gives the title and the reason two lines each, with the whole text on hover", () => {
    render(<PersonLine person={person} />);
    const title = screen.getByText("Chief Digital Information Officer & Growth Lead, Acme");
    expect(title.className).toContain("line-clamp-2");
    expect(title.className).not.toContain("truncate");
    expect(title.getAttribute("title")).toBe("Chief Digital Information Officer & Growth Lead, Acme");
    const reason = screen.getByText(person.detail);
    expect(reason.className).toContain("line-clamp-2");
    expect(reason.getAttribute("title")).toBe(person.detail);
  });

  it("keeps the name on one line, with its full text on hover", () => {
    render(<PersonLine person={person} />);
    const name = screen.getByText("Awinash Sinha");
    expect(name.className).toContain("truncate");
    expect(name.getAttribute("title")).toBe("Awinash Sinha");
  });
});
