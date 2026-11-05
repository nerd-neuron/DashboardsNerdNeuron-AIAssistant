import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { QuestionCard } from "../src/components/blocks/question-card";
import { typedReady } from "../src/components/blocks/typed-answer";
import { linkedinHandle } from "../src/linkedin";
import type { QuestionsBlock } from "../src/types";

describe("linkedinHandle", () => {
  it("takes a bare id as it is", () => {
    expect(linkedinHandle("jane-doe-123")).toEqual({ handle: "jane-doe-123", notProfile: false });
  });

  it("reads a full profile link, trailing slash and all", () => {
    expect(linkedinHandle("https://www.linkedin.com/in/jane-doe-123/")).toEqual({ handle: "jane-doe-123", notProfile: false });
  });

  it("drops a query string", () => {
    expect(linkedinHandle("linkedin.com/in/jane?trk=x")).toEqual({ handle: "jane", notProfile: false });
  });

  it("reads a country subdomain and drops a fragment", () => {
    expect(linkedinHandle("uk.linkedin.com/in/jane#about")).toEqual({ handle: "jane", notProfile: false });
  });

  it("takes the segment after /in/ and nothing past it", () => {
    expect(linkedinHandle("http://linkedin.com/in/jane/details/experience/")).toEqual({ handle: "jane", notProfile: false });
    expect(linkedinHandle("/in/jane")).toEqual({ handle: "jane", notProfile: false });
    expect(linkedinHandle("in/jane")).toEqual({ handle: "jane", notProfile: false });
  });

  it("strips whitespace and @", () => {
    expect(linkedinHandle("  @jane doe  ")).toEqual({ handle: "janedoe", notProfile: false });
  });

  it("says a company page is not a profile", () => {
    expect(linkedinHandle("https://www.linkedin.com/company/acme/")).toEqual({ handle: null, notProfile: true });
    expect(linkedinHandle("linkedin.com/company/acme")).toEqual({ handle: null, notProfile: true });
  });

  it("finds nothing in garbage or another site", () => {
    expect(linkedinHandle("")).toEqual({ handle: null, notProfile: false });
    expect(linkedinHandle("!!!")).toEqual({ handle: null, notProfile: false });
    expect(linkedinHandle("https://twitter.com/in/jane")).toEqual({ handle: null, notProfile: false });
  });

  it("decodes a URL-encoded handle", () => {
    expect(linkedinHandle("https://www.linkedin.com/in/j%C3%B6rg-m%C3%BCller-7a1/")).toEqual({ handle: "jörg-müller-7a1", notProfile: false });
  });

  it("is ready at 3–100 handle characters", () => {
    expect(typedReady("linkedin", "jd")).toBe(false);
    expect(typedReady("linkedin", "jane")).toBe(true);
    expect(typedReady("linkedin", "https://www.linkedin.com/in/jane/")).toBe(true);
    expect(typedReady("linkedin", "a".repeat(101))).toBe(false);
    expect(typedReady("linkedin", "linkedin.com/company/acme")).toBe(false);
  });
});

function block(): QuestionsBlock {
  return {
    type: "questions",
    request_id: "r1",
    questions: [{ id: "li", header: "LinkedIn", question: "Your LinkedIn profile?", options: [], input: "linkedin" }],
  };
}

describe("the LinkedIn field", () => {
  it("draws the fixed prefix and keeps only the handle of a pasted link", () => {
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    expect(screen.getByText("linkedin.com/in/")).toBeTruthy();
    const field = screen.getByLabelText("Your LinkedIn profile?") as HTMLInputElement;
    fireEvent.paste(field);
    fireEvent.change(field, { target: { value: "https://www.linkedin.com/in/jane-doe-123/?utm=1" } });
    expect(field.value).toBe("jane-doe-123");
  });

  it("sends the handle as the answer", () => {
    const onAnswer = vi.fn();
    render(<QuestionCard block={block()} onAnswer={onAnswer} />);
    const field = screen.getByLabelText("Your LinkedIn profile?");
    fireEvent.change(field, { target: { value: "uk.linkedin.com/in/jane#about" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onAnswer).toHaveBeenCalledWith({ li: { selected: [], other: "jane" } }, "jane");
  });

  it("says a pasted company page is not a profile, and keeps Send off", () => {
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    const field = screen.getByLabelText("Your LinkedIn profile?");
    fireEvent.paste(field);
    fireEvent.change(field, { target: { value: "https://www.linkedin.com/company/acme/" } });
    expect(screen.getByRole("alert").textContent).toBe("That’s a company page — paste your own profile link");
    expect((screen.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("says nothing while a link is typed out by hand", () => {
    render(<QuestionCard block={block()} onAnswer={() => {}} />);
    const field = screen.getByLabelText("Your LinkedIn profile?");
    fireEvent.change(field, { target: { value: "linkedin.com" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("a website typed without a scheme", () => {
  it("is sent: the browser's own url check never refuses acme.com", () => {
    const onAnswer = vi.fn();
    const website: QuestionsBlock = {
      type: "questions",
      request_id: "w",
      questions: [{ id: "site", header: "Website", question: "Its website?", options: [], input: "url" }],
    };
    const { container } = render(<QuestionCard block={website} onAnswer={onAnswer} />);
    expect((container.querySelector("form") as HTMLFormElement).noValidate).toBe(true);
    fireEvent.change(screen.getByLabelText("Its website?"), { target: { value: "acme.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onAnswer).toHaveBeenCalledWith({ site: { selected: [], other: "acme.com" } }, "acme.com");
  });
});
