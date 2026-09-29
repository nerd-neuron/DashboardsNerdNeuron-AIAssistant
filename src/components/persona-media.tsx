"use client";

import { ThinkingOrb } from "@momentumworld/ui-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { AssistantPersona } from "../types";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.(REDUCED_MOTION).matches);
}

/**
 * The assistant's face inside the kit's `ChatPersona` frame: a short muted clip that plays
 * once on arrival (tap to play it again), its poster when motion is unwelcome or the clip
 * fails, and the kit's orb when there is no portrait at all.
 */
export function PersonaMedia({ persona, busy }: { persona?: AssistantPersona; busy?: boolean }) {
  const reduced = useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
  const [failed, setFailed] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const video = persona?.videoUrl && persona.videoUrl !== failed ? persona.videoUrl : null;

  useEffect(() => {
    if (reduced) videoRef.current?.pause();
  }, [reduced]);

  if (video && !reduced) {
    return (
      <button
        aria-label={`Play ${persona?.name ?? "the assistant"}'s greeting again`}
        className="block size-full cursor-pointer rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        onClick={() => {
          const element = videoRef.current;
          if (!element) return;
          element.currentTime = 0;
          void element.play().catch(() => {});
        }}
        type="button"
      >
        <video
          aria-hidden
          autoPlay
          muted
          onError={() => setFailed(video)}
          playsInline
          poster={persona?.posterUrl}
          ref={videoRef}
          src={video}
        />
      </button>
    );
  }
  if (persona?.posterUrl) {
    // biome-ignore lint/performance/noImgElement: a portrait inside the kit's frame, sized by it
    return <img alt="" src={persona.posterUrl} />;
  }
  return (
    <span aria-hidden className="flex size-full items-center justify-center bg-card">
      <ThinkingOrb paused={!busy} size={64} state={busy ? "working" : "composing"} />
    </span>
  );
}
