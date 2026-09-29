import type { StreamEvent } from "../types";

/**
 * Split a Server-Sent Events byte stream into events. Frames end with a blank line; each
 * `data:` line of a frame is part of one JSON payload. Comment and keep-alive frames
 * (`: open`) and malformed payloads are skipped rather than thrown — a stream that sends
 * one bad frame must not lose the turn.
 */
export function createSseParser(onEvent: (event: StreamEvent) => void) {
  let buffer = "";

  const flush = (frame: string) => {
    const data = frame
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart());
    if (data.length === 0) return;
    try {
      onEvent(JSON.parse(data.join("\n")) as StreamEvent);
    } catch {
      // Not JSON — ignore.
    }
  };

  return {
    push(chunk: string) {
      // Normalise over the whole buffer, not the chunk: a CRLF can arrive split across two
      // chunks. A trailing "\r" waits for the next chunk to say whether a "\n" follows it.
      buffer = (buffer + chunk).replace(/\r\n/g, "\n");
      const pendingCr = buffer.endsWith("\r");
      if (pendingCr) buffer = buffer.slice(0, -1);
      buffer = buffer.replace(/\r/g, "\n");
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        flush(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf("\n\n");
      }
      if (pendingCr) buffer += "\r";
    },
    end() {
      buffer = buffer.replace(/\r/g, "\n");
      if (buffer.trim()) flush(buffer);
      buffer = "";
    },
  };
}
