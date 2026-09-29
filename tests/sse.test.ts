import { describe, expect, it } from "vitest";

import { createSseParser } from "../src/api/sse";
import type { StreamEvent } from "../src/types";

describe("createSseParser", () => {
  it("emits one event per frame, across chunk boundaries", () => {
    const events: StreamEvent[] = [];
    const parser = createSseParser((event) => events.push(event));
    parser.push('data: {"type":"text_delta","delta":"Hel"}\n\ndata: {"type":"text_');
    parser.push('delta","delta":"lo"}\n\n');
    parser.end();
    expect(events).toEqual([
      { type: "text_delta", delta: "Hel" },
      { type: "text_delta", delta: "lo" },
    ]);
  });

  it("skips keep-alive comments and malformed frames", () => {
    const events: StreamEvent[] = [];
    const parser = createSseParser((event) => events.push(event));
    parser.push(": open\n\ndata: not json\n\ndata: {\"type\":\"done\"}\r\n\r\n");
    parser.end();
    expect(events).toEqual([{ type: "done" }]);
  });

  it("flushes a final frame with no trailing blank line", () => {
    const events: StreamEvent[] = [];
    const parser = createSseParser((event) => events.push(event));
    parser.push('data: {"type":"done","conversation_id":"c1"}');
    parser.end();
    expect(events).toEqual([{ type: "done", conversation_id: "c1" }]);
  });

  it("keeps a frame whose CRLF was split between two chunks", () => {
    const events: StreamEvent[] = [];
    const parser = createSseParser((event) => events.push(event));
    parser.push('data: {"type":"text_delta","delta":"a"}\r\n\r');
    parser.push('\ndata: {"type":"text_delta","delta":"b"}\r\n\r\n');
    parser.end();
    expect(events).toEqual([
      { type: "text_delta", delta: "a" },
      { type: "text_delta", delta: "b" },
    ]);
  });
});
