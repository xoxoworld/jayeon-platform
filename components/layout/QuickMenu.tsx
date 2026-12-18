"use client";

import { useCallback, useState } from "react";
import { SITE } from "@/lib/site";
import { useLenis, useScrollY } from "@/components/motion/MotionProvider";
import { useLang } from "@/lib/i18n/lang";
import { UI } from "@/lib/i18n/ui";
import { telHref } from "./nav";

export function QuickMenu() {
  const lenis = useLenis();
  const t = UI[useLang()];
  const [showTop, setShowTop] = useState(false);
  useScrollY(useCallback((y: number) => setShowTop(y > 600), []));

  const toTop = () => {
    if (lenis) lenis.scrollTo(0, { duration: 1.4 });
    else window.scrollTo({ top: 0 });
  };

  return (
    <div className="quick">
      <a href={telHref(SITE.phone)} className="quick__btn quick__btn--tel" aria-label={t.callConsult}></a>
      <button
        type="button"
        className={`quick__btn quick__btn--top${showTop ? " is-show" : ""}`}
        aria-label={t.toTop}
        onClick={toTop}
      ></button>
    </div>
  );
}
