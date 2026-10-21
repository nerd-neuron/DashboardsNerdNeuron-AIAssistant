"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { AssistantApi } from "../api/client";

const SAMPLE_RATE = 24000;
/** How long after Stop the socket stays open for the final text of the last words. */
const LATE_RESULT_MS = 8000;
const REALTIME_URL = "wss://api.openai.com/v1/realtime?intent=transcription";

/** Turns the microphone's float samples into 16-bit PCM and hands them to the page in small chunks. */
const WORKLET = `
class Pcm extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) {
      const out = new Int16Array(channel.length);
      for (let i = 0; i < channel.length; i++) {
        const v = Math.max(-1, Math.min(1, channel[i]));
        out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
      }
      this.port.postMessage(out.buffer, [out.buffer]);
    }
    return true;
  }
}
registerProcessor("pcm-capture", Pcm);
`;

function base64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export type LiveDictationState = "idle" | "connecting" | "listening";

/**
 * Live dictation: the microphone streams to OpenAI's realtime transcription, and the words land in the
 * composer as they are spoken. It listens until the person stops it — silence never ends it (only the
 * provider's session limit does). The browser holds a short-lived key minted by the backend, never the
 * provider's own.
 *
 * `levelRef` is the live microphone level (0–1), updated every frame, for a meter to read without re-rendering.
 */
export function useLiveDictation(api: AssistantApi, onText: (text: string) => void) {
  const [state, setState] = useState<LiveDictationState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const levelRef = useRef(0);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const socket = useRef<WebSocket | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const context = useRef<AudioContext | null>(null);
  const frame = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finished = useRef("");
  const partial = useRef("");
  const wanted = useRef(false);
  const [supported, setSupported] = useState(false);

  useEffect(
    () =>
      setSupported(
        typeof navigator !== "undefined" &&
          !!navigator.mediaDevices?.getUserMedia &&
          typeof AudioWorkletNode !== "undefined" &&
          typeof WebSocket !== "undefined",
      ),
    [],
  );

  const emit = useCallback(() => {
    const joined = `${finished.current}${finished.current && partial.current ? " " : ""}${partial.current}`;
    onTextRef.current(joined);
  }, []);

  // A socket kept open after Stop, only to receive the final text of what was said last (see `stop`).
  const late = useRef<WebSocket | null>(null);
  const lateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Which dictation the words belong to: a late result of a finished one is never written into a new one.
  const run = useRef(0);

  const closeLate = useCallback(() => {
    if (lateTimer.current) clearTimeout(lateTimer.current);
    lateTimer.current = null;
    const ws = late.current;
    late.current = null;
    if (ws && ws.readyState <= 1) ws.close();
  }, []);

  const teardown = useCallback(
    (keepSocket = false) => {
      cancelAnimationFrame(frame.current);
      if (timer.current) clearInterval(timer.current);
      if (limit.current) clearTimeout(limit.current);
      timer.current = null;
      limit.current = null;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      void context.current?.close().catch(() => undefined);
      context.current = null;
      const ws = socket.current;
      socket.current = null;
      if (keepSocket && ws && ws.readyState === 1) {
        late.current = ws;
        lateTimer.current = setTimeout(closeLate, LATE_RESULT_MS);
      } else if (ws && ws.readyState <= 1) ws.close();
      levelRef.current = 0;
      wanted.current = false;
      setState("idle");
      setSeconds(0);
    },
    [closeLate],
  );

  // Stopping is immediate: the microphone is released and the state is idle in this same call, and the words heard
  // so far are already in the box (every delta was emitted as it arrived). What the recognizer was still working on
  // is committed, and its final text — which can take seconds — is written into the same text when it lands, over
  // a socket kept just for that. Nothing waits for it and nothing about the layout depends on it.
  const stop = useCallback(() => {
    const ws = socket.current;
    const open = !!ws && ws.readyState === 1 && wanted.current;
    if (open) ws.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
    teardown(open);
  }, [teardown]);

  const start = useCallback(
    async () => {
      if (state !== "idle") return;
      setError(null);
      closeLate();
      run.current += 1;
      const mine = run.current;
      setState("connecting");
      finished.current = "";
      partial.current = "";
      wanted.current = true;
      try {
        const [session, media] = await Promise.all([
          api.transcribeSession(),
          navigator.mediaDevices.getUserMedia({
            audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          }),
        ]);
        stream.current = media;
        if (!wanted.current) throw new Error("cancelled");

        const audio = new AudioContext({ sampleRate: SAMPLE_RATE });
        context.current = audio;
        const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
        await audio.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        const source = audio.createMediaStreamSource(media);
        const analyser = audio.createAnalyser();
        analyser.fftSize = 512;
        const node = new AudioWorkletNode(audio, "pcm-capture");
        source.connect(analyser);
        source.connect(node);

        const ws = new WebSocket(REALTIME_URL, ["realtime", `openai-insecure-api-key.${session.client_secret}`]);
        socket.current = ws;
        await new Promise<void>((resolve, reject) => {
          ws.onopen = () => resolve();
          ws.onerror = () => reject(new Error("Could not reach voice."));
        });
        ws.send(
          JSON.stringify({
            type: "session.update",
            session: {
              type: "transcription",
              audio: {
                input: {
                  format: { type: "audio/pcm", rate: SAMPLE_RATE },
                  transcription: { model: session.model },
                  turn_detection: null,
                },
              },
            },
          }),
        );
        ws.onmessage = (message) => {
          if (run.current !== mine) return;
          let event: { type?: string; delta?: string; transcript?: string };
          try {
            event = JSON.parse(String(message.data));
          } catch {
            return;
          }
          if (event.type === "conversation.item.input_audio_transcription.delta" && event.delta) {
            partial.current += event.delta;
            emit();
          } else if (event.type === "conversation.item.input_audio_transcription.completed") {
            const text = (event.transcript ?? partial.current).trim();
            if (text) finished.current = `${finished.current}${finished.current ? " " : ""}${text}`;
            partial.current = "";
            emit();
          }
        };
        ws.onclose = () => {
          if (socket.current === ws) teardown();
        };
        node.port.onmessage = (chunk) => {
          if (ws.readyState === WebSocket.OPEN && wanted.current) {
            ws.send(JSON.stringify({ type: "input_audio_buffer.append", audio: base64(chunk.data as ArrayBuffer) }));
          }
        };

        const levels = new Uint8Array(analyser.fftSize);
        const read = () => {
          analyser.getByteTimeDomainData(levels);
          let peak = 0;
          for (const value of levels) peak = Math.max(peak, Math.abs(value - 128));
          levelRef.current = Math.min(1, peak / 64);
          frame.current = requestAnimationFrame(read);
        };
        read();
        const started = Date.now();
        timer.current = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
        limit.current = setTimeout(stop, Math.max(30, session.max_seconds) * 1000);
        setState("listening");
      } catch (failure) {
        const denied = failure instanceof DOMException && failure.name === "NotAllowedError";
        const message =
          failure instanceof Error && failure.message === "cancelled"
            ? null
            : denied
              ? "Allow the microphone to dictate."
              : failure instanceof Error && failure.message
                ? failure.message
                : "Voice is not available right now.";
        teardown();
        setError(message);
      }
    },
    [api, closeLate, emit, state, stop, teardown],
  );

  useEffect(
    () => () => {
      teardown();
      closeLate();
    },
    [closeLate, teardown],
  );

  return { supported, state, listening: state === "listening", error, seconds, levelRef, start, stop };
}
