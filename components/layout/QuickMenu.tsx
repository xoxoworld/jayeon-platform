"use client";

import { useCallback, useState } from "react";
import { SITE } from "@/lib/site";
import { useLenis, useScrollY } from "@/components/motion/MotionProvider";
import { telHref } from "./nav";

export function QuickMenu() {
  const lenis = useLenis();
  const [showTop, setShowTop] = useState(false);
  useScrollY(useCallback((y: number) => setShowTop(y > 600), []));

  const toTop = () => {
    if (lenis) lenis.scrollTo(0, { duration: 1.4 });
    else window.scrollTo({ top: 0 });
  };

  return (
    <div className="quick">
      <a href={telHref(SITE.phone)} className="quick__btn quick__btn--tel" aria-label="전화상담"></a>
      <button
        type="button"
        className={`quick__btn quick__btn--top${showTop ? " is-show" : ""}`}
        aria-label="맨 위로"
        onClick={toTop}
      ></button>
    </div>
  );
}
