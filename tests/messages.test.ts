import { describe, expect, it } from "vitest";

import { initialMessages, isSystemLine, merge, messagesReducer, openQuestionMessage, unansweredIndex } from "../src/state/messages";
import type { AssistantMessage } from "../src/types";

const message = (id: string, seq: number | null, extra: Partial<AssistantMessage> = {}): AssistantMessage => ({
  id,
  role: "assistant",
  content: id,
  created_at: `2026-09-29T10:00:0${seq ?? 9}Z`,
  seq,
  ...extra,
});

describe("messages", () => {
  it("merges by id and keeps seq order, whatever order they arrive in", () => {
    const merged = merge([message("b", 2)], [message("a", 1), message("b", 2, { content: "b2" }), message("c", 3)]);
    expect(merged.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(merged[1].content).toBe("b2");
  });

  it("replaces the optimistic bubble with the server's copy", () => {
    let state = messagesReducer(initialMessages, {
      type: "optimistic",
      message: { ...message("local-k", null, { role: "user" }), client_key: "k" },
    });
    state = messagesReducer(state, { type: "confirm", clientKey: "k", message: message("m1", 5, { role: "user" }) });
    expect(state.messages.map((item) => item.id)).toEqual(["m1"]);
    state = messagesReducer(state, { type: "delta", text: "Hi" });
    state = messagesReducer(state, { type: "delta", text: " there" });
    expect(state.streaming).toBe("Hi there");
    expect(messagesReducer(state, { type: "stream_end" }).streaming).toBe("");
  });

  it("knows the schedule's lines and the open question", () => {
    const system = message("s", 1, { role: "user", sender: { id: "system:", name: "Ada's schedule", source: "system" } });
    expect(isSystemLine(system)).toBe(true);
    const question = message("q", 2, {
      role: "tool",
      blocks: [{ type: "questions", request_id: "r", questions: [], answers: null }],
    });
    expect(openQuestionMessage([system, question])?.id).toBe("q");
    const answered = [question, message("u", 3, { role: "user" })];
    expect(openQuestionMessage(answered)).toBeNull();
  });

  it("takes a decided approval off the CURRENT list, so the next write the turn proposed stays", () => {
    const approval = (id: string) => ({ id, tool_name: "hosts_wave_launch", arguments: {}, created_at: "" });
    let state = messagesReducer(initialMessages, { type: "approvals", approvals: [approval("a")] });
    state = messagesReducer(state, { type: "approval_resolved", id: "a" });
    // The continued turn proposes a second write while the first is being decided.
    state = messagesReducer(state, { type: "approvals", approvals: [approval("c")] });
    state = messagesReducer(state, { type: "approval_resolved", id: "a" });
    expect(state.approvals.map((item) => item.id)).toEqual(["c"]);
  });

  it("finds the person's last message when nothing answered it — and only then", () => {
    const person = (id: string, seq: number) => message(id, seq, { role: "user", sender: { id: "u", name: "Amir" } });
    const schedule = message("s", 3, { role: "user", sender: { id: "system:", name: "Ada's schedule", source: "system" } });
    expect(unansweredIndex([person("a", 1)])).toBe(0);
    expect(unansweredIndex([person("a", 1), schedule])).toBe(0);
    expect(unansweredIndex([person("a", 1), message("b", 2)])).toBe(-1);
    expect(unansweredIndex([{ ...person("a", 1), client_key: "k" }])).toBe(-1);
    expect(unansweredIndex([])).toBe(-1);
  });
});
