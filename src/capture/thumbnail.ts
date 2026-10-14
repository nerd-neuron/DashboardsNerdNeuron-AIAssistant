import type { CaptureRegion } from "../types";

/** The widest a thumbnail is kept — enough to recognise the place, small enough to keep with the message. */
const MAX_WIDTH = 480;
/** A thumbnail over this many characters is dropped rather than sent. */
export const MAX_THUMBNAIL_CHARS = 150_000;

/**
 * A small picture of what the person selected, for them to see in the composer and the transcript. It is
 * drawn from the page (`modern-screenshot`, loaded only when somebody first points at something), scrolled
 * content where it was, the assistant's pane left out. Never fatal: no picture is better than no capture.
 */
export async function thumbnailOf(root: HTMLElement, region: CaptureRegion): Promise<string | null> {
  try {
    const { domToCanvas } = await import("modern-screenshot");
    const box = root.getBoundingClientRect();
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const canvas = await domToCanvas(root, {
      scale,
      backgroundColor: getComputedStyle(document.body).backgroundColor || "#ffffff",
      features: { restoreScrollPosition: true },
      filter: (node) => !(node instanceof Element && node.matches("[data-slot=assistant-pane], [data-capture-ignore]")),
      timeout: 8000,
    });
    const sx = Math.max(0, (region.x - box.left) * scale);
    const sy = Math.max(0, (region.y - box.top) * scale);
    const sw = Math.min(canvas.width - sx, region.width * scale);
    const sh = Math.min(canvas.height - sy, region.height * scale);
    if (sw < 4 || sh < 4) return null;
    const ratio = Math.min(1, MAX_WIDTH / (sw / scale));
    const out = document.createElement("canvas");
    out.width = Math.round((sw / scale) * ratio * Math.min(scale, 1.5));
    out.height = Math.round((sh / scale) * ratio * Math.min(scale, 1.5));
    const context = out.getContext("2d");
    if (!context) return null;
    context.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
    const best = out.toDataURL("image/jpeg", 0.72);
    if (best.length <= MAX_THUMBNAIL_CHARS) return best;
    const smaller = out.toDataURL("image/jpeg", 0.5);
    return smaller.length <= MAX_THUMBNAIL_CHARS ? smaller : null;
  } catch {
    return null;
  }
}
