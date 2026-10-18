"use client";

import { appPath } from "../components/blocks/card-shell";
import { useOptionalAssistant } from "../context";

/**
 * Opens a page of this app from a card: through the host's router (`config.onNavigate`) when it gave one, so the
 * conversation stays where it is, else through the browser. Anything that is not a path of this app is never
 * followed, and the call answers false.
 */
export function useAppNavigate(): (href: string | undefined | null) => boolean {
  const onNavigate = useOptionalAssistant()?.config.onNavigate;
  return (href) => {
    const path = appPath(href);
    if (!path) return false;
    if (onNavigate) onNavigate(path);
    else window.location.assign(path);
    return true;
  };
}
