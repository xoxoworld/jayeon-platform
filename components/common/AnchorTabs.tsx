"use client";

import { useEffect } from "react";
import { useLenis } from "@/components/motion/MotionProvider";

const offset = () => (window.innerWidth > 1024 ? 160 : 120); // header + sticky tab height

/**
 * In-page section tabs (사업분야, 시공안내): click scrolls to the section,
 * the tab for the section in view is highlighted, and #hash on load scrolls.
 */
export function AnchorTabs({ tabSelector, sectionSelector }: { tabSelector: string; sectionSelector: string }) {
  const lenis = useLenis();

  useEffect(() => {
    const tabs = [...document.querySelectorAll<HTMLAnchorElement>(tabSelector)];
    const sections = document.querySelectorAll<HTMLElement>(sectionSelector);
    if (!tabs.length) return;

    const go = (hash: string) => {
      const el = hash ? document.querySelector<HTMLElement>(hash) : null;
      if (!el) return;
      if (lenis) lenis.scrollTo(el, { offset: -offset(), duration: 1.2 });
      else window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset() });
    };

    const onClick = (e: MouseEvent) => {
      const tab = e.currentTarget as HTMLAnchorElement;
      e.preventDefault();
      go(tab.hash);
      history.replaceState(null, "", tab.hash);
    };
    tabs.forEach((t) => t.addEventListener("click", onClick));

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          tabs.forEach((t) => t.classList.toggle("is-active", t.hash === `#${entry.target.id}`));
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((s) => io.observe(s));

    const onHash = () => go(location.hash);
    window.addEventListener("hashchange", onHash);
    if (location.hash) requestAnimationFrame(() => go(location.hash));

    return () => {
      tabs.forEach((t) => t.removeEventListener("click", onClick));
      io.disconnect();
      window.removeEventListener("hashchange", onHash);
    };
  }, [tabSelector, sectionSelector, lenis]);

  return null;
}
