"use client";

import { Fragment, useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { SiteStat } from "@/lib/data/types";

// Line-drawing icons from the original site, keyed by site_stats.key.
const ICONS: Record<string, ReactNode> = {
  career: (
    <>
      <path className="ln" pathLength={1} d="M26 70 V62 C26 41 41 27 60 27 C79 27 94 41 94 62 V70" />
      <path className="ln" pathLength={1} d="M14 70 H106 Q106 78 98 78 H22 Q14 78 14 70 Z" />
      <path className="ln" pathLength={1} d="M38 62 C38 50 44 42 52 38 M82 62 C82 50 76 42 68 38" />
      <path className="pt" d="M53 28 Q60 23 67 28 V50 H53 Z" />
    </>
  ),
  projects: (
    <>
      <path className="ln" pathLength={1} d="M40 92 V22 M50 92 V22 M30 92 H60" />
      <path className="ln" pathLength={1} d="M40 30 L50 38 L40 46 L50 54 L40 62 L50 70 L40 78 L50 86" />
      <path className="ln" pathLength={1} d="M16 22 H108 M45 22 V8 M45 8 L16 22 M45 8 L108 22" />
      <rect className="pt" x="16" y="23" width="14" height="9" />
      <g className="main-stats__hook">
        <path className="ln" pathLength={1} d="M90 22 V52" />
        <rect className="pt" x="85" y="52" width="10" height="9" />
        <path className="ln" pathLength={1} d="M90 61 V65 Q90 70 95 70" />
      </g>
    </>
  ),
  fields: (
    <>
      <path className="ln" pathLength={1} d="M20 46 H100 V88 H20 Z M20 62 H100" />
      <path className="ln" pathLength={1} d="M20 46 L28 36 H92 L100 46" />
      <path className="ln" pathLength={1} d="M48 36 V26 H72 V36" />
      <rect className="pt" x="53" y="56" width="14" height="12" />
    </>
  ),
  rehire: (
    <>
      <path className="ln" pathLength={1} d="M18 54 L58 22 L98 54" />
      <path className="ln" pathLength={1} d="M28 47 V88 H88 V47" />
      <path className="ln" pathLength={1} d="M50 88 V66 H66 V88" />
      <circle className="pt" cx="94" cy="28" r="13" />
      <path className="ck" pathLength={1} d="M88 28 L92.5 32.5 L100.5 24" />
    </>
  ),
};

/**
 * "숫자로 보는 자연건축" list. Counts up from 0 when scrolled into view;
 * shows final values immediately with reduced motion. Renders nothing for [].
 */
export function StatsCounter({ stats }: { stats: SiteStat[] }) {
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    gsap.registerPlugin(ScrollTrigger);
    const items = [...list.querySelectorAll<HTMLElement>(".main-stats__item")];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      items.forEach((item) => item.classList.add("is-play"));
      return;
    }
    const counters = items.map((item) => item.querySelector<HTMLElement>(".js-count")!);
    counters.forEach((el) => (el.textContent = "0"));
    const trigger = ScrollTrigger.create({
      trigger: list,
      start: "top 80%",
      once: true,
      onEnter: () =>
        items.forEach((item, i) => {
          item.classList.add("is-play");
          const el = counters[i];
          const end = Number(el.dataset.count);
          const num = { v: 0 };
          gsap.to(num, {
            v: end,
            duration: 2,
            delay: 0.3 + i * 0.15,
            ease: "power2.out",
            onUpdate: () => (el.textContent = Math.round(num.v).toLocaleString()),
          });
        }),
    });
    return () => trigger.kill();
  }, [stats]);

  if (stats.length === 0) return null;

  return (
    <ul className="main-stats__list" ref={listRef}>
      {stats.map((stat) => (
        <li className="main-stats__item" key={stat.key}>
          <p className="main-stats__label">
            {stat.label.split("\n").map((line, i) => (
              <Fragment key={i}>
                {i > 0 && <br />}
                {line}
              </Fragment>
            ))}
          </p>
          {ICONS[stat.key] && (
            <svg className="main-stats__ico" viewBox="0 0 120 100" aria-hidden="true">
              {ICONS[stat.key]}
            </svg>
          )}
          <p className="main-stats__num">
            <span className="js-count" data-count={stat.value}>
              {stat.value.toLocaleString()}
            </span>
            <small>{stat.suffix}</small>
          </p>
        </li>
      ))}
    </ul>
  );
}
