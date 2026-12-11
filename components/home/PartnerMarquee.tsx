"use client";

import { useState } from "react";

/**
 * The scrolling partner list with a pause button (WCAG 2.2.2: moving content needs a way to stop it,
 * for keyboard and touch users too). The second copy only makes the loop seamless, so it is aria-hidden.
 */
export function PartnerMarquee({ names }: { names: string[] }) {
  const [paused, setPaused] = useState(false);
  return (
    <>
      <div className="inner partner-strip__ctrl">
        <button type="button" className="partner-strip__toggle" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
          협력사 목록 흐름 멈춤
        </button>
      </div>
      <div className={`partner-strip__track${paused ? " is-paused" : ""}`}>
        {[0, 1].map((copy) => (
          <ul key={copy} className="partner-strip__list" aria-hidden={copy === 1 ? true : undefined}>
            {names.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        ))}
      </div>
    </>
  );
}
