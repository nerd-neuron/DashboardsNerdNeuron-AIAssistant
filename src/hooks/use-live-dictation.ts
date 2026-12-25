"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { AssistantApi } from "../api/client";
import { DICTATION_LIMIT, MAX_DICTATION_SECONDS, MIC_DENIED, MIC_LOST, VOICE_DROPPED } from "../voice";

const SAMPLE_RATE = 24000;
/** How long after Stop the socket stays open for the final text of the last words. */
const LATE_RESULT_MS = 8000;
const REALTIME_URL = "wss://api.openai.com/v1/realtime?intent=transcription";
/** When the microphone's track ends under us (a call took the device, it was unplugged), the waits before asking again. */
export const REACQUIRE_DELAYS_MS = [300, 1000, 2500];
/** When the provider's socket closes under us, how many fresh sessions are tried before stopping. */
export const RECONNECT_ATTEMPTS = 2;

const CONSTRAINTS: MediaStreamConstraints = {
  audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
};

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

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type LiveDictationState = "idle" | "connecting" | "listening";

/** `url` is the socket the key opens; a backend that names none means OpenAI's own. */
type Session = { client_secret: string; model: string; max_seconds: number; url?: string };

/**
 * Live dictation: the microphone streams to live transcription, and the words land in the field as they are spoken.
 * The browser holds a short-lived key minted by the backend, never the provider's own.
 *
 * It listens until the person stops it. Silence never ends it. What can end it under them is handled instead of
 * ending it: when the microphone's track ends (a Google Meet call taking the device, a headset unplugged) the
 * microphone is asked for again and the words so far are kept; when the provider's socket closes, a fresh session is
 * opened and the words so far are kept. Only when that fails, at the cap (`MAX_DICTATION_SECONDS`), or when the
 * microphone is refused does it stop by itself — and `stopReason` says why.
 *
 * `levelRef` is the live microphone level (0–1), updated every frame, for a meter to read without re-rendering.
 */
export function useLiveDictation(api: AssistantApi | null, onText: (text: string) => void) {
  const [state, setState] = useState<LiveDictationState>("idle");
  const stateRef = useRef<LiveDictationState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [stopReason, setStopReason] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const levelRef = useRef(0);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const socket = useRef<WebSocket | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const context = useRef<AudioContext | null>(null);
  const source = useRef<MediaStreamAudioSourceNode | null>(null);
  const sink = useRef<{ analyser: AnalyserNode; node: AudioWorkletNode } | null>(null);
  const frame = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finished = useRef("");
  const partial = useRef("");
  const wanted = useRef(false);
  const [supported, setSupported] = useState(false);

  const move = useCallback((next: LiveDictationState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  useEffect(
    () =>
      setSupported(
        api !== null &&
          typeof navigator !== "undefined" &&
          !!navigator.mediaDevices?.getUserMedia &&
          typeof AudioWorkletNode !== "undefined" &&
          typeof WebSocket !== "undefined",
      ),
    [api],
  );

  const emit = useCallback(() => {
    const joined = `${finished.current}${finished.current && partial.current ? " " : ""}${partial.current}`;
    onTextRef.current(joined);
  }, []);

  /** What was still being heard becomes heard: nothing said is lost when a socket goes. */
  const keepPartial = useCallback(() => {
    const text = partial.current.trim();
    if (text) finished.current = `${finished.current}${finished.current ? " " : ""}${text}`;
    partial.current = "";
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

  const releaseMic = useCallback(() => {
    for (const track of stream.current?.getTracks() ?? []) {
      (track as MediaStreamTrack).onended = null;
      track.stop();
    }
    stream.current = null;
  }, []);

  const teardown = useCallback(
    (keepSocket = false, reason: string | null = null) => {
      cancelAnimationFrame(frame.current);
      if (timer.current) clearInterval(timer.current);
      if (limit.current) clearTimeout(limit.current);
      timer.current = null;
      limit.current = null;
      wanted.current = false;
      releaseMic();
      source.current = null;
      sink.current = null;
      void context.current?.close().catch(() => undefined);
      context.current = null;
      const ws = socket.current;
      socket.current = null;
      if (keepSocket && ws && ws.readyState === 1) {
        late.current = ws;
        lateTimer.current = setTimeout(closeLate, LATE_RESULT_MS);
      } else if (ws && ws.readyState <= 1) ws.close();
      levelRef.current = 0;
      move("idle");
      setSeconds(0);
      setStopReason(reason);
    },
    [closeLate, move, releaseMic],
  );

  // Stopping is immediate: the microphone is released and the state is idle in this same call, and the words heard
  // so far are already in the field (every delta was emitted as it arrived). What the recognizer was still working on
  // is committed, and its final text — which can take seconds — is written into the same text when it lands, over
  // a socket kept just for that. Nothing waits for it and nothing about the layout depends on it.
  const finish = useCallback(
    (reason: string | null) => {
      const ws = socket.current;
      const open = !!ws && ws.readyState === 1 && wanted.current;
      if (open) ws.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
      teardown(open, reason);
    },
    [teardown],
  );

  const stop = useCallback(() => finish(null), [finish]);

  // The handlers a track and a socket call back into, always the current ones.
  const handlers = useRef<{ trackEnded: (mine: number) => void; socketClosed: (mine: number, ws: WebSocket) => void }>({
    trackEnded: () => undefined,
    socketClosed: () => undefined,
  });

  /** Plug a microphone stream into the running pipeline (the first one, or one asked for again). */
  const attach = useCallback((media: MediaStream, mine: number) => {
    const audio = context.current;
    const nodes = sink.current;
    stream.current = media;
    for (const track of media.getTracks()) {
      // Another app taking the device (a call), the device unplugged, the OS revoking it: the track ends, quietly.
      (track as MediaStreamTrack).onended = () => handlers.current.trackEnded(mine);
    }
    if (!audio || !nodes) return;
    source.current?.disconnect();
    const input = audio.createMediaStreamSource(media);
    input.connect(nodes.analyser);
    input.connect(nodes.node);
    source.current = input;
  }, []);

  /** Open the provider's socket for this session; every audio chunk goes to whichever socket is current. */
  const connect = useCallback(
    async (session: Session, mine: number) => {
      if (!api) throw new Error("Voice is not available right now.");
      const ws = new WebSocket(session.url ?? REALTIME_URL, [
        "realtime",
        `openai-insecure-api-key.${session.client_secret}`,
      ]);
      socket.current = ws;
      await new Promise<void>((resolve, reject) => {
        ws.onopen = () => resolve();
        ws.onerror = () => reject(new Error("Could not reach voice."));
      });
      // After it opened, an error is followed by a close, which is where it is handled.
      ws.onerror = () => undefined;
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
        } else if (event.type === "conversation.item.input_audio_transcription.partial") {
          // Everything heard so far, corrected as more is heard: it takes the place of the last one.
          partial.current = event.transcript ?? "";
          emit();
        } else if (event.type === "conversation.item.input_audio_transcription.completed") {
          const text = (event.transcript ?? partial.current).trim();
          if (text) finished.current = `${finished.current}${finished.current ? " " : ""}${text}`;
          partial.current = "";
          emit();
        }
      };
      ws.onclose = () => handlers.current.socketClosed(mine, ws);
    },
    [api, emit],
  );

  handlers.current.trackEnded = (mine: number) => {
    if (!wanted.current || run.current !== mine) return;
    void (async () => {
      for (const delay of REACQUIRE_DELAYS_MS) {
        await wait(delay);
        if (!wanted.current || run.current !== mine) return;
        try {
          const media = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
          if (!wanted.current || run.current !== mine) {
            for (const track of media.getTracks()) track.stop();
            return;
          }
          releaseMic();
          attach(media, mine);
          // A call can also suspend the audio pipeline; it is asked to run again.
          const audio = context.current;
          if (audio && audio.state !== "running" && typeof audio.resume === "function") void audio.resume().catch(() => undefined);
          return;
        } catch {
          // still held by the other app: wait and ask again
        }
      }
      if (wanted.current && run.current === mine) finish(MIC_LOST);
    })();
  };

  handlers.current.socketClosed = (mine: number, ws: WebSocket) => {
    if (socket.current !== ws) return;
    socket.current = null;
    if (!wanted.current || run.current !== mine) {
      teardown();
      return;
    }
    // Closed under us mid-dictation: keep every word so far and carry on over a fresh session.
    keepPartial();
    emit();
    void (async () => {
      for (let attempt = 0; attempt < RECONNECT_ATTEMPTS; attempt += 1) {
        if (!wanted.current || run.current !== mine || !api) return;
        try {
          const session = await api.transcribeSession();
          if (!wanted.current || run.current !== mine) return;
          await connect(session, mine);
          return;
        } catch {
          await wait(500 * (attempt + 1));
        }
      }
      if (wanted.current && run.current === mine) teardown(false, VOICE_DROPPED);
    })();
  };

  const start = useCallback(async () => {
    if (stateRef.current !== "idle" || !api) return;
    setError(null);
    setStopReason(null);
    closeLate();
    run.current += 1;
    const mine = run.current;
    move("connecting");
    finished.current = "";
    partial.current = "";
    wanted.current = true;
    try {
      const [session, media] = await Promise.all([api.transcribeSession(), navigator.mediaDevices.getUserMedia(CONSTRAINTS)]);
      stream.current = media;
      if (!wanted.current) throw new Error("cancelled");

      const audio = new AudioContext({ sampleRate: SAMPLE_RATE });
      context.current = audio;
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
      await audio.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      const node = new AudioWorkletNode(audio, "pcm-capture");
      sink.current = { analyser, node };
      attach(media, mine);
      node.port.onmessage = (chunk) => {
        const ws = socket.current;
        if (ws && ws.readyState === 1 && wanted.current) {
          ws.send(JSON.stringify({ type: "input_audio_buffer.append", audio: base64(chunk.data as ArrayBuffer) }));
        }
      };

      await connect(session, mine);
      if (!wanted.current) throw new Error("cancelled");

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
      // The provider's own session limit is honoured when it is shorter than ours.
      const cap = Math.min(MAX_DICTATION_SECONDS, Math.max(30, session.max_seconds || MAX_DICTATION_SECONDS));
      limit.current = setTimeout(() => finish(DICTATION_LIMIT), cap * 1000);
      move("listening");
    } catch (failure) {
      const denied = failure instanceof DOMException && failure.name === "NotAllowedError";
      const message =
        failure instanceof Error && failure.message === "cancelled"
          ? null
          : denied
            ? MIC_DENIED
            : failure instanceof Error && failure.message
              ? failure.message
              : "Voice is not available right now.";
      teardown();
      setError(message);
    }
  }, [api, attach, closeLate, connect, finish, move, teardown]);

  useEffect(
    () => () => {
      teardown();
      closeLate();
    },
    [closeLate, teardown],
  );

  return { supported, state, listening: state === "listening", error, stopReason, seconds, levelRef, start, stop };
}
