"use client";

import { useEffect, useState } from "react";

/** True while `active`, and for `ms` after it turns false — long enough for an exit animation to play out. */
export function useLingering(active: boolean, ms: number): boolean {
  const [linger, setLinger] = useState(active);
  useEffect(() => {
    if (active) {
      setLinger(true);
      return;
    }
    const timer = window.setTimeout(() => setLinger(false), ms);
    return () => window.clearTimeout(timer);
  }, [active, ms]);
  return active || linger;
}
