"use client";

import { useEffect, useRef, useState } from "react";
import Swiper from "swiper";
import { Keyboard, Navigation } from "swiper/modules";
import "swiper/css";
import { useLenis } from "@/components/motion/MotionProvider";
import type { Work } from "@/lib/data/types";

/** Keep Tab / Shift+Tab inside an aria-modal dialog. */
function trapFocus(e: KeyboardEvent, root: HTMLElement) {
  const focusable = [...root.querySelectorAll<HTMLElement>("button:not([disabled])")];
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  const inside = root.contains(active);
  if (e.shiftKey && (!inside || active === first)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (!inside || active === last)) {
    e.preventDefault();
    first.focus();
  }
}

/** Full-screen photo viewer over the currently filtered works. */
export function WorkViewer({ works, index, onClose }: { works: Work[]; index: number; onClose(): void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(index);
  const [open, setOpen] = useState(false);
  const lenis = useLenis();

  useEffect(() => {
    const root = rootRef.current!;
    const swiper = new Swiper(root.querySelector<HTMLElement>(".viewer__slider")!, {
      modules: [Navigation, Keyboard],
      initialSlide: index,
      spaceBetween: 30,
      keyboard: { enabled: true },
      navigation: { prevEl: root.querySelector<HTMLElement>(".viewer__prev"), nextEl: root.querySelector<HTMLElement>(".viewer__next") },
      on: { slideChange: (sw) => setActive(sw.activeIndex) },
    });
    const raf = requestAnimationFrame(() => setOpen(true)); // let the fade-in transition run
    return () => {
      cancelAnimationFrame(raf);
      swiper.destroy(true, true);
    };
  }, [index]);

  // Focus can only land once the dialog is visible (it starts at visibility:hidden).
  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  useEffect(() => {
    lenis?.stop();
    document.body.classList.add("is-lock"); // also covers reduced motion, where there is no Lenis
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "Tab" && rootRef.current) trapFocus(e, rootRef.current);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      lenis?.start();
      document.body.classList.remove("is-lock");
      document.removeEventListener("keydown", onKey);
    };
  }, [lenis, onClose]);



  const current = works[active];

  return (
    <div
      ref={rootRef}
      className={`viewer${open ? " is-open" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="시공 사진 크게보기"
      onClick={(e) => {
        const t = e.target as HTMLElement;
        if (t === e.currentTarget || t.classList.contains("swiper-slide")) onClose();
      }}
    >
      <button ref={closeRef} type="button" className="viewer__close" aria-label="닫기" onClick={onClose}></button>
      <div className="swiper viewer__slider">
        <div className="swiper-wrapper">
          {works.map((work, i) => (
            <div className="swiper-slide" key={work.id}>
              {/* eslint-disable-next-line @next/next/no-img-element -- natural-size photo in a contain box; no stored dimensions */}
              <img src={work.coverUrl} alt={`${work.categoryLabel} 시공 사진`} loading={Math.abs(i - index) < 2 ? "eager" : "lazy"} />
            </div>
          ))}
        </div>
        <button type="button" className="viewer__prev" aria-label="이전 사진"></button>
        <button type="button" className="viewer__next" aria-label="다음 사진"></button>
      </div>
      <p className="viewer__info">
        {current && `${current.categoryLabel}  ·  ${active + 1} / ${works.length}`}
      </p>
    </div>
  );
}
