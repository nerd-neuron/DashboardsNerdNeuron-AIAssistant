import { describe, expect, it } from "vitest";

import { initialMessages, isSystemLine, merge, messagesReducer, openQuestionMessage, unansweredIndex } from "../src/state/messages";
import { settledFlags } from "../src/components/message-list";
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

describe("one bubble per message, whichever copy arrives first", () => {
  const bubble = { id: "local-k", client_key: "k", role: "user" as const, content: "Hello", created_at: "2026-10-06T10:00:00Z", seq: null };
  const sent = (extra: Record<string, unknown> = {}) => ({
    id: "m9",
    role: "user" as const,
    content: "Hello",
    created_at: "2026-10-06T10:00:01Z",
    seq: 9,
    ...extra,
  });

  it("the socket's copy takes the bubble's place, under the bubble's key", () => {
    let state = messagesReducer(initialMessages, { type: "optimistic", message: bubble });
    state = messagesReducer(state, { type: "upsert", messages: [sent({ idempotency_key: "k" })] });
    expect(state.messages.map((m) => [m.id, m.render_key])).toEqual([["m9", "local-k"]]);
    state = messagesReducer(state, { type: "confirm", clientKey: "k", message: sent() });
    expect(state.messages.map((m) => [m.id, m.render_key])).toEqual([["m9", "local-k"]]);
  });

  it("a server that does not echo the key is matched by the text", () => {
    let state = messagesReducer(initialMessages, { type: "optimistic", message: bubble });
    state = messagesReducer(state, { type: "upsert", messages: [sent()] });
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0].render_key).toBe("local-k");
  });

  it("another device's message with the same words is not taken for this one", () => {
    let state = messagesReducer(initialMessages, { type: "optimistic", message: bubble });
    state = messagesReducer(state, { type: "upsert", messages: [sent({ idempotency_key: "other" })] });
    expect(state.messages.map((m) => m.id)).toEqual(["m9", "local-k"]);
  });

  it("the stream's copy first, then the socket's: still one", () => {
    let state = messagesReducer(initialMessages, { type: "optimistic", message: bubble });
    state = messagesReducer(state, { type: "confirm", clientKey: "k", message: sent() });
    state = messagesReducer(state, { type: "upsert", messages: [sent({ idempotency_key: "k" })] });
    expect(state.messages.map((m) => [m.id, m.render_key])).toEqual([["m9", "local-k"]]);
  });
});

describe("a whole read", () => {
  it("is counted, so what it brings is drawn as history", () => {
    const loaded = (state: typeof initialMessages) =>
      messagesReducer(state, { type: "loaded", messages: [], hasMore: false, oldestSeq: null, approvals: [] });
    const once = loaded(initialMessages);
    expect(once.loads).toBe(1);
    expect(loaded(once).loads).toBe(2);
    expect(messagesReducer(once, { type: "upsert", messages: [] }).loads).toBe(1);
  });
});


describe("settledFlags", () => {
  const msg = (id: string, role: "user" | "assistant", blocks: unknown[] = [], content = "x", sender?: unknown) =>
    ({ id, role, content, blocks, sender, created_at: "2026-10-19T00:00:00Z" }) as never;
  const sms = { type: "sms", replies: { primary: { label: "I replied YES" } } };
  const replies = { type: "replies", primary: { label: "I’ve signed in to LinkedIn" } };

  it("spends a card's buttons once the person speaks after it", () => {
    expect(settledFlags([msg("a", "assistant", [sms]), msg("b", "user")])).toEqual([true, false]);
  });

  it("spends them once a newer message asks something of its own, with no line of theirs between", () => {
    const flags = settledFlags([msg("a", "assistant", [sms]), msg("b", "assistant", [replies])]);
    expect(flags).toEqual([true, false]);
    const question = { type: "questions", questions: [] };
    expect(settledFlags([msg("a", "assistant", [sms]), msg("b", "assistant", [question])])).toEqual([true, false]);
  });

  it("keeps them live under a line that asks nothing, a system line, or an answered question", () => {
    const answered = { type: "questions", questions: [], answers: { q: ["x"] } };
    const system = msg("s", "user", [], "LinkedIn connected", { source: "system", reason: "event" });
    expect(settledFlags([msg("a", "assistant", [sms]), msg("b", "assistant"), system, msg("c", "assistant", [answered])])).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
