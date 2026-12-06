"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Lenis lives outside React: MotionProvider creates it, components subscribe.
let current: Lenis | null = null;
const listeners = new Set<() => void>();
function setLenisInstance(next: Lenis | null) {
  current = next;
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Smooth-scroll instance, or null before mount / when the user prefers reduced motion. */
export function useLenis(): Lenis | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}

/** Calls `onScroll(y)` on every scroll, via Lenis when present, else window. */
export function useScrollY(onScroll: (y: number) => void) {
  const lenis = useLenis();
  useEffect(() => {
    if (lenis) {
      const handler = ({ scroll }: { scroll: number }) => onScroll(scroll);
      lenis.on("scroll", handler);
      onScroll(lenis.scroll);
      return () => lenis.off("scroll", handler);
    }
    const handler = () => onScroll(window.scrollY);
    window.addEventListener("scroll", handler, { passive: true });
    handler();
    return () => window.removeEventListener("scroll", handler);
  }, [lenis, onScroll]);
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    if (prefersReducedMotion()) return;

    const instance = new Lenis({ duration: 1.1, smoothWheel: true });
    instance.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => instance.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    setLenisInstance(instance);
    return () => {
      gsap.ticker.remove(tick);
      instance.destroy();
      setLenisInstance(null);
    };
  }, []);

  // Tell the boot script's failsafe that the app took over reveal handling.
  useEffect(() => {
    document.documentElement.dataset.revealReady = "1";
  }, []);

  // Reveal [data-reveal] elements as they enter the viewport (re-scan per route).
  useEffect(() => {
    if (!document.documentElement.classList.contains("js-reveal")) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-show");
          io.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    document.querySelectorAll("[data-reveal]:not(.is-show)").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pathname]);

  return <>{children}</>;
}

/** How long the boot script waits for the app bundle before un-hiding content. */
export const REVEAL_FAILSAFE_MS = 2500;

/**
 * Runs before first paint: hide reveal targets only when JS runs and motion
 * is allowed. Without JS or with reduced motion, content is visible. If the
 * app bundle never hydrates (blocked/failed chunks), a failsafe removes the
 * hiding class so content can't stay invisible.
 */
export const REVEAL_BOOT_SCRIPT =
  "(function(){var d=document.documentElement;if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;" +
  "d.classList.add('js-reveal');" +
  `setTimeout(function(){if(!d.dataset.revealReady)d.classList.remove('js-reveal')},${REVEAL_FAILSAFE_MS})})()`;
