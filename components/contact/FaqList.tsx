"use client";

import { useState } from "react";
import type { Faq } from "@/lib/data/types";

/** Single-open accordion (the original used <details name="faq">). First item starts open. */
export function FaqList({ faqs }: { faqs: Faq[] }) {
  const [openId, setOpenId] = useState<number | null>(faqs[0]?.id ?? null);

  if (faqs.length === 0) return <p className="faq__empty">등록된 질문이 없습니다.</p>;

  return (
    <div className="faq__list" data-reveal>
      {faqs.map((faq) => {
        const open = openId === faq.id;
        return (
          <div key={faq.id} className={`faq__item${open ? " is-open" : ""}`}>
            <h4>
              <button
                type="button"
                className="faq__q"
                id={`faq-q-${faq.id}`}
                aria-expanded={open}
                aria-controls={`faq-a-${faq.id}`}
                onClick={() => setOpenId(open ? null : faq.id)}
              >
                {faq.question}
              </button>
            </h4>
            <div className="faq__answer" id={`faq-a-${faq.id}`} role="region" aria-labelledby={`faq-q-${faq.id}`} hidden={!open}>
              {faq.answer.split(/\n+/).map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
