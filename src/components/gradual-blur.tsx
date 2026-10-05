"use client";

import { type CSSProperties, memo, useMemo } from "react";

/**
 * A blur that deepens toward an edge — the conversation softening as it passes under Ada's
 * portrait and under the composer, instead of being cut off by a hard line. Stacked
 * `backdrop-filter` layers, each masked to its own band of a linear gradient, each blurring a
 * little more than the last (React Bits' GradualBlur, kept to what the pane uses).
 */
export interface GradualBlurProps {
  position?: "top" | "bottom";
  /** Overall blur strength; the deepest band blurs `0.0625rem × (divCount + 1) × strength`. */
  strength?: number;
  height?: string;
  divCount?: number;
  exponential?: boolean;
  curve?: "linear" | "bezier" | "ease-in" | "ease-out" | "ease-in-out";
  opacity?: number;
  zIndex?: number;
  className?: string;
  style?: CSSProperties;
}

const CURVES: Record<NonNullable<GradualBlurProps["curve"]>, (p: number) => number> = {
  linear: (p) => p,
  bezier: (p) => p * p * (3 - 2 * p),
  "ease-in": (p) => p * p,
  "ease-out": (p) => 1 - (1 - p) ** 2,
  "ease-in-out": (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2),
};

function GradualBlurBase({
  position = "bottom",
  strength = 2,
  height = "6rem",
  divCount = 5,
  exponential = false,
  curve = "linear",
  opacity = 1,
  zIndex = 10,
  className,
  style,
}: GradualBlurProps) {
  const layers = useMemo(() => {
    const increment = 100 / divCount;
    const ease = CURVES[curve] ?? CURVES.linear;
    const direction = position === "top" ? "to top" : "to bottom";
    return Array.from({ length: divCount }, (_, index) => {
      const i = index + 1;
      const progress = ease(i / divCount);
      const blur = exponential
        ? 2 ** (progress * 4) * 0.0625 * strength
        : 0.0625 * (progress * divCount + 1) * strength;
      const p1 = Math.round((increment * i - increment) * 10) / 10;
      const p2 = Math.round(increment * i * 10) / 10;
      const p3 = Math.round((increment * i + increment) * 10) / 10;
      const p4 = Math.round((increment * i + increment * 2) * 10) / 10;
      let gradient = `transparent ${p1}%, black ${p2}%`;
      if (p3 <= 100) gradient += `, black ${p3}%`;
      if (p4 <= 100) gradient += `, transparent ${p4}%`;
      const mask = `linear-gradient(${direction}, ${gradient})`;
      return {
        key: i,
        style: {
          maskImage: mask,
          WebkitMaskImage: mask,
          backdropFilter: `blur(${blur.toFixed(3)}rem)`,
          WebkitBackdropFilter: `blur(${blur.toFixed(3)}rem)`,
          opacity,
        } satisfies CSSProperties,
      };
    });
  }, [curve, divCount, exponential, opacity, position, strength]);

  return (
    <div
      aria-hidden
      className={className}
      data-slot="assistant-edge-blur"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        [position]: 0,
        height,
        pointerEvents: "none",
        isolation: "isolate",
        zIndex,
        ...style,
      }}
    >
      {layers.map((layer) => (
        <div key={layer.key} style={{ position: "absolute", inset: 0, ...layer.style }} />
      ))}
    </div>
  );
}

export const GradualBlur = memo(GradualBlurBase);
