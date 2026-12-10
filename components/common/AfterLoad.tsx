"use client";

import { useSyncExternalStore, type ReactNode } from "react";

// Shared for the whole document: once the first load has finished, later mounts render at once.
let ready = false;

/** After `load`, wait one frame + one task so the first paint (the hero) goes out before these requests. */
function subscribe(notify: () => void) {
  if (ready) return () => {};
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const release = () => {
    frame = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        ready = true;
        notify();
      }, 0);
    });
  };
  if (document.readyState === "complete") release();
  else window.addEventListener("load", release, { once: true });
  return () => {
    window.removeEventListener("load", release);
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

/**
 * Renders its children only after the page has loaded. For below-the-fold or not-yet-visible
 * images whose box is already sized by CSS, so the first paint does not compete with them.
 */
export function AfterLoad({ children }: { children: ReactNode }) {
  const show = useSyncExternalStore(subscribe, () => ready, () => false);
  return show ? children : null;
}
